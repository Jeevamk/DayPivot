import { create } from 'zustand'
import { repository } from '../data'
import { createInitialData, newTask, type Starter } from '../domain/seed'
import { prepareDay, releaseUntouchedDays, tasksFromTemplate } from '../domain/recurrence'
import { secondsOn } from '../domain/analytics'
import { conflictsFor, hits, isScheduled, occupies, spanOf, tasksOn } from '../domain/scheduler'
import { sampleHistory } from '../domain/sample'
import { fmtTime, relDay, toKey, uid } from '../domain/time'
import type { AppData, Category, Change, DateKey, Minutes, Plan, Session, Settings, Slot, Status, Task, Template } from '../domain/types'
import { diff, replay, type HistoryEntry } from './history'
import { useUI } from './useUI'

interface DataState extends AppData {
  undoStack: HistoryEntry[]
  redoStack: HistoryEntry[]

  ensureDay: (date: DateKey) => void
  saveTask: (task: Task, label?: string) => void
  deleteTask: (id: string, stopSeries?: boolean) => void
  duplicateTask: (id: string) => void
  /** Move, resize or create. Opens the overlap dialog when the time is taken. */
  place: (task: Task, slot: Slot, label: string) => void
  toBacklog: (id: string) => void
  applyPlan: (label: string, plan: Plan, moving?: { task: Task; slot: Slot }) => void
  setStatus: (id: string, status: Status, outcome?: Task['outcome']) => void
  toggleCheck: (id: string, itemId: string) => void
  startTimer: (id: string) => void
  pauseTimer: () => void
  logTime: (id: string, minutes: Minutes) => void
  undo: () => void
  redo: () => void

  saveTemplate: (t: Template) => void
  deleteTemplate: (id: string) => void
  assign: (a: Partial<AppData['assignment']>) => void
  applyTemplate: (date: DateKey, id: string) => void
  setCategories: (c: Category[]) => void
  setSettings: (s: Partial<Settings>) => void
  importAll: (d: AppData, mode: 'replace' | 'merge') => void
  importTasks: (tasks: Task[]) => void
  loadSample: () => void
  removeSample: () => void
}

const today = () => toKey(new Date())
const ui = () => useUI.getState()
export const pickData = (s: AppData): AppData => ({
  version: 1, tasks: s.tasks, sessions: s.sessions, timer: s.timer, series: s.series, days: s.days,
  templates: s.templates, assignment: s.assignment, categories: s.categories, settings: s.settings,
})

/** Close the running timer into a session. */
function stopped(d: AppData): Pick<AppData, 'sessions' | 'timer'> {
  const t = d.timer && d.tasks[d.timer.taskId]
  if (!d.timer || !t) return { sessions: d.sessions, timer: null }
  const { startedAt } = d.timer
  const end = Date.now()
  if (end - startedAt < 1000) return { sessions: d.sessions, timer: null }
  const s: Session = { id: uid(), taskId: t.id, title: t.title, categoryId: t.categoryId, date: toKey(new Date(startedAt)), start: startedAt, end }
  return { sessions: [...d.sessions, s], timer: null }
}

/**
 * Put a task somewhere new. A task from a past day, or one with time recorded on
 * its current day, leaves a "rescheduled" record behind and continues as a copy,
 * so the history of that day stays as it was.
 */
function relocate(d: AppData, task: Task, to: Slot | null, duration = to?.duration ?? task.duration): AppData['tasks'] {
  const now = Date.now()
  const prev = d.tasks[task.id]
  const place = to ? { date: to.date, start: to.start } : { date: null, start: null }
  const leavesRecord = prev && prev.date !== null && prev.date !== place.date &&
    (prev.date < today() || secondsOn(d.sessions, prev.id) > 0 || d.timer?.taskId === prev.id)
  if (!leavesRecord) return { ...d.tasks, [task.id]: { ...task, ...place, duration, updatedAt: now } }
  const copy: Task = { ...task, ...place, duration, id: uid(), status: 'pending', outcome: null, completedAt: null, templateBlockId: null, createdAt: now, updatedAt: now + 1 }
  return {
    ...d.tasks,
    [prev.id]: { ...prev, status: 'rescheduled', rescheduledTo: place.date, updatedAt: now },
    [copy.id]: copy,
  }
}

export const useData = create<DataState>()((set, get) => {
  /** Every undoable change goes through here. */
  const commit = (label: string, change: (d: AppData) => Partial<AppData>, notify = true) => {
    const before = get()
    const patch = change(before)
    const h = diff(label, before, { ...before, ...patch })
    set({ ...patch, undoStack: [...before.undoStack.slice(-49), h], redoStack: [] })
    if (notify) ui().toast(label, { action: { label: 'Undo', run: () => get().undo() } })
  }

  const step = (dir: 'undo' | 'redo') => {
    const s = get()
    const from = dir === 'undo' ? s.undoStack : s.redoStack
    const h = from.at(-1)
    if (!h) return
    const maps = replay(s, h, dir)
    const other = dir === 'undo' ? s.redoStack : s.undoStack
    const orphan = s.timer && !maps.tasks[s.timer.taskId]
    set({
      ...(orphan ? stopped(s) : {}), ...maps,
      undoStack: dir === 'undo' ? from.slice(0, -1) : [...other, h],
      redoStack: dir === 'undo' ? [...other, h] : from.slice(0, -1),
    })
    ui().toast(`${dir === 'undo' ? 'Undone' : 'Redone'}: ${h.label}`)
  }

  /** Keep the repeat rule in step with the task it was edited from. */
  const syncSeries = (d: AppData, t: Task): { task: Task } & Pick<AppData, 'series' | 'tasks' | 'days'> => {
    const series = { ...d.series }
    const tasks = { ...d.tasks }
    const days = { ...d.days }
    const id = t.seriesId ?? (t.recurrence ? uid() : null)
    if (!id) return { task: t, series, tasks, days }
    // Drop later copies you have not edited; they are made again from the new rule.
    for (const o of Object.values(d.tasks))
      if (o.seriesId === id && o.id !== t.id && o.date && o.date > (t.date ?? today()) && o.updatedAt === o.createdAt) {
        delete tasks[o.id]
        if (days[o.date]) days[o.date] = { ...days[o.date], generated: days[o.date].generated.filter((x) => x !== o.id) }
      }
    for (const k of Object.keys(days))
      if (k > (t.date ?? today()) && !Object.values(tasks).some((o) => o.date === k && o.seriesId === id))
        days[k] = { ...days[k], seriesIds: days[k].seriesIds.filter((x) => x !== id) }
    if (t.recurrence && t.start !== null) {
      series[id] = {
        id, recurrence: t.recurrence, from: d.series[id]?.from ?? t.date ?? today(),
        blueprint: {
          title: t.title, categoryId: t.categoryId, description: t.description, start: t.start, duration: t.duration,
          estimate: t.estimate, priority: t.priority, locked: t.locked, checklist: t.checklist.map((c) => c.text),
        },
      }
      const day = t.date && days[t.date]
      if (day && !day.seriesIds.includes(id)) days[t.date!] = { ...day, seriesIds: [...day.seriesIds, id] }
      return { task: { ...t, seriesId: id }, series, tasks, days }
    }
    delete series[id]
    return { task: { ...t, seriesId: null, recurrence: null }, series, tasks, days }
  }
  const repeatChanged = (t: Task) => {
    const prev = get().tasks[t.id]
    return !!t.recurrence !== !!prev?.recurrence || JSON.stringify(t.recurrence) !== JSON.stringify(prev?.recurrence ?? null)
  }
  const withSeries = (d: AppData, t: Task, slot: Slot | null) => {
    if (!repeatChanged(t)) return { base: d, task: t }
    const r = syncSeries(d, { ...t, ...(slot ?? {}) })
    return { base: { ...d, series: r.series, tasks: r.tasks, days: r.days }, task: { ...t, seriesId: r.task.seriesId, recurrence: r.task.recurrence } }
  }

  return {
    ...createInitialData(), undoStack: [], redoStack: [],

    ensureDay: (date) => {
      const patch = prepareDay(get(), date, today())
      if (patch) set(patch)
    },

    saveTask: (t, label) => commit(label ?? (get().tasks[t.id] ? 'Task saved' : 'Task added'), (d) => {
      const { base, task } = withSeries(d, t, null)
      return { tasks: { ...base.tasks, [task.id]: { ...task, updatedAt: Date.now() + 1 } }, series: base.series, days: base.days }
    }),

    deleteTask: (id, stopSeries) => {
      const t = get().tasks[id]
      if (!t) return
      if (get().timer?.taskId === id) set(stopped(get()))
      commit(`Deleted “${t.title}”`, (d) => {
        const base = stopSeries && t.seriesId ? syncSeries(d, { ...t, recurrence: null }) : d
        const { [id]: _, ...tasks } = base.tasks
        return { tasks, series: base.series, days: base.days }
      })
    },

    duplicateTask: (id) => {
      const t = get().tasks[id]
      if (!t) return
      const copy = newTask({
        ...t, id: uid(), title: `${t.title} (copy)`, status: 'pending', outcome: null, completedAt: null, seriesId: null, recurrence: null,
        templateBlockId: null, rescheduledTo: null, sample: undefined, date: null, start: null, createdAt: Date.now(), updatedAt: Date.now() + 1,
        checklist: t.checklist.map((c) => ({ ...c, id: uid(), done: false })),
      })
      commit('Copy added to backlog', (d) => ({ tasks: { ...d.tasks, [copy.id]: copy } }))
    },

    place: (task, slot, label) => {
      const d = get()
      if (slot.date < today() && d.tasks[task.id]?.date !== slot.date) return ui().toast('Past days are kept as they were. Pick today or later.', { tone: 'error' })
      get().ensureDay(slot.date)
      if (conflictsFor(get().tasks, slot, task.id).length) return ui().open({ kind: 'conflict', task, slot, label })
      get().applyPlan(label, { changes: [], overflow: [] }, { task, slot })
    },

    toBacklog: (id) => {
      const t = get().tasks[id]
      if (t) get().applyPlan(`“${t.title}” moved to backlog`, { changes: [{ taskId: id, to: null, reason: '' }], overflow: [] })
    },

    applyPlan: (label, plan, moving) => {
      const moves: Change[] = [
        ...plan.changes,
        ...plan.overflow.map((o) => ({ taskId: o.taskId, to: o.dest === 'nextDay' ? o.nextDay : null, duration: o.duration, reason: o.reason })),
      ]
      const timerId = get().timer?.taskId
      const leaving = timerId && (moves.some((m) => m.taskId === timerId && m.to?.date !== today()) || (moving?.task.id === timerId && moving?.slot.date !== today()))
      if (leaving) set(stopped(get()))
      commit(label, (d) => {
        let next: AppData = d
        if (moving) {
          const { base, task } = withSeries(d, moving.task, moving.slot)
          next = { ...base, tasks: relocate(base, task, moving.slot) }
        }
        for (const m of moves) {
          const t = next.tasks[m.taskId]
          if (t) next = { ...next, tasks: relocate(next, t, m.to, m.to?.duration ?? m.duration) }
        }
        return { tasks: next.tasks, series: next.series, days: next.days }
      })
    },

    setStatus: (id, status, outcome = null) => {
      const t = get().tasks[id]
      if (!t) return
      if (get().timer?.taskId === id && status !== 'in_progress') set(stopped(get()))
      const reopened = status === 'pending' && secondsOn(get().sessions, id) > 0 ? 'in_progress' : status
      const text = { completed: outcome === 'partial' ? 'Partly completed' : 'Completed', skipped: 'Skipped', pending: 'Reopened', in_progress: 'In progress', rescheduled: 'Rescheduled' }[status]
      commit(`${text}: ${t.title}`, (d) => ({
        tasks: { ...d.tasks, [id]: {
          ...t, status: reopened, outcome: status === 'completed' ? (outcome ?? 'full') : null,
          completedAt: status === 'completed' ? Date.now() : null, updatedAt: Date.now() + 1,
        } },
      }))
      if (status === 'completed' && outcome === 'partial') {
        const left = Math.max(15, Math.ceil((t.duration - secondsOn(get().sessions, id) / 60) / 15) * 15)
        ui().toast(`Add the remaining ${left} min to the backlog?`, { action: { label: 'Add', run: () => {
          const rest = newTask({ title: `${t.title} (rest)`, categoryId: t.categoryId, description: t.description, notes: t.notes, priority: t.priority, deadline: t.deadline, duration: left, estimate: left, checklist: t.checklist.filter((c) => !c.done) })
          get().saveTask(rest)
        } } })
      }
    },

    toggleCheck: (id, itemId) => set((d) => {
      const t = d.tasks[id]
      if (!t) return d
      return { tasks: { ...d.tasks, [id]: { ...t, updatedAt: Date.now() + 1, checklist: t.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)) } } }
    }),

    startTimer: (id) => set((d) => {
      const t = d.tasks[id]
      if (!t || t.date !== today() || d.timer?.taskId === id) return d
      return {
        ...stopped(d), timer: { taskId: id, startedAt: Date.now() },
        tasks: { ...d.tasks, [id]: { ...t, status: 'in_progress', outcome: null, completedAt: null, updatedAt: Date.now() + 1 } },
      }
    }),
    pauseTimer: () => set((d) => stopped(d)),
    logTime: (id, minutes) => set((d) => {
      const t = d.tasks[id]
      if (!t) return d
      const date = t.date ?? today()
      const end = Date.now()
      return { sessions: [...d.sessions, { id: uid(), taskId: id, title: t.title, categoryId: t.categoryId, date, start: end - minutes * 60_000, end }] }
    }),

    undo: () => step('undo'),
    redo: () => step('redo'),

    saveTemplate: (t) => set((d) => {
      const templates = d.templates.some((x) => x.id === t.id) ? d.templates.map((x) => (x.id === t.id ? t : x)) : [...d.templates, t]
      return { templates, ...releaseUntouchedDays(d, today()) }
    }),
    deleteTemplate: (id) => set((d) => ({
      templates: d.templates.filter((t) => t.id !== id),
      assignment: {
        weekday: d.assignment.weekday === id ? null : d.assignment.weekday,
        weekend: d.assignment.weekend === id ? null : d.assignment.weekend,
      },
      ...releaseUntouchedDays(d, today()),
    })),
    assign: (a) => set((d) => ({ assignment: { ...d.assignment, ...a }, ...releaseUntouchedDays(d, today()) })),
    applyTemplate: (date, id) => {
      const tpl = get().templates.find((t) => t.id === id)
      if (!tpl) return
      let left = 0
      commit(`Applied “${tpl.name}” to ${relDay(date, today())}`, (d) => {
        const drop = tasksOn(d.tasks, date).filter((t) => t.templateBlockId && t.status === 'pending')
        const tasks = { ...d.tasks }
        drop.forEach((t) => delete tasks[t.id])
        const held = tasksOn(tasks, date).filter(occupies).map(spanOf)
        const add = tasksFromTemplate(tpl, date).filter((t) => isScheduled(t) && !held.some((h) => hits(h, spanOf(t))))
        left = tpl.blocks.length - add.length
        add.forEach((t) => (tasks[t.id] = t))
        return { tasks, days: { ...d.days, [date]: { date, templateId: id, seriesIds: d.days[date]?.seriesIds ?? [], generated: add.map((t) => t.id) } } }
      })
      if (left) ui().toast(`${left} template ${left === 1 ? 'block was' : 'blocks were'} left out because that time is already taken.`)
    },
    setCategories: (categories) => set({ categories }),
    setSettings: (s) => set((d) => ({ settings: { ...d.settings, ...s } })),

    importAll: (n, mode) => set((d) => mode === 'replace'
      ? { ...n, undoStack: [], redoStack: [] }
      : {
          tasks: { ...d.tasks, ...n.tasks },
          sessions: [...d.sessions, ...n.sessions.filter((s) => !d.sessions.some((x) => x.id === s.id))],
          days: { ...n.days, ...d.days }, series: { ...n.series, ...d.series },
          templates: [...d.templates, ...n.templates.filter((t) => !d.templates.some((x) => x.id === t.id))],
          categories: [...d.categories, ...n.categories.filter((c) => !d.categories.some((x) => x.id === c.id))],
          undoStack: [], redoStack: [],
        }),
    importTasks: (tasks) => commit(`Imported ${tasks.length} tasks`, (d) => ({ tasks: { ...d.tasks, ...Object.fromEntries(tasks.map((t) => [t.id, t])) } })),
    loadSample: () => { set((d) => sampleHistory(d, today())); ui().toast('Sample history added') },
    removeSample: () => {
      set((d) => ({
        tasks: Object.fromEntries(Object.entries(d.tasks).filter(([, t]) => !t.sample)),
        sessions: d.sessions.filter((s) => !s.sample), undoStack: [], redoStack: [],
      }))
      ui().toast('Sample history removed')
    },
  }
})

export const describeSlot = (s: Slot) => `${relDay(s.date, today())}, ${fmtTime(s.start)}`

/** Finish first-run setup. Nothing is stored until this runs. */
export function startWith(starter: Starter) {
  const d = createInitialData(starter)
  useData.setState({ ...d, ...prepareDay(d, today(), today()), undoStack: [], redoStack: [] })
  useUI.setState({ setup: false })
}

/** Load saved data, then save after every change. */
export async function connectStore() {
  const saved = await repository.load()
  if (saved) {
    useData.setState(saved)
    useData.getState().ensureDay(today())
  } else useUI.setState({ setup: true })
  let last = JSON.stringify(pickData(useData.getState()))
  let remote = false
  const save = (s: DataState) => {
    if (remote) return
    const data = pickData(s)
    const json = JSON.stringify(data)
    if (json === last) return
    last = json
    repository.save(data).then(
      () => useUI.getState().saveError && useUI.setState({ saveError: false }),
      () => useUI.setState({ saveError: true }),
    )
  }
  useData.subscribe(save)
  if (saved) repository.save(pickData(useData.getState())).catch(() => useUI.setState({ saveError: true }))
  repository.subscribe((data) => {
    remote = true
    last = JSON.stringify(data)
    useData.setState({ ...data, undoStack: [], redoStack: [] })
    useUI.setState({ setup: false }) // set up in another tab
    remote = false
  })
}
