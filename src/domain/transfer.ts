import { createInitialData, DEFAULT_SETTINGS, newTask } from './seed'
import { fromInput, STEP, toInput, uid } from './time'
import type { AppData, Category, Priority, Status, Task } from './types'

const PRIORITIES: Priority[] = ['urgent', 'high', 'medium', 'low']
const STATUSES: Status[] = ['pending', 'in_progress', 'completed', 'skipped', 'rescheduled']
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const num = (v: unknown, lo: number, hi: number, or: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or

function cleanTask(raw: unknown, categories: Category[]): Task | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || typeof raw.title !== 'string') return null
  const t = { ...newTask(), ...raw } as Task
  const placed = isDate(raw.date) && typeof raw.start === 'number'
  return {
    ...t,
    date: placed ? (raw.date as string) : null,
    start: placed ? num(raw.start, 0, 1440 - STEP, 540) : null,
    duration: num(raw.duration, 5, 1440, 60),
    estimate: num(raw.estimate, 5, 1440, 60),
    categoryId: categories.some((c) => c.id === t.categoryId) ? t.categoryId : categories[0].id,
    priority: PRIORITIES.includes(t.priority) ? t.priority : 'medium',
    status: STATUSES.includes(t.status) ? t.status : 'pending',
    deadline: isDate(raw.deadline) ? raw.deadline : null,
    checklist: Array.isArray(raw.checklist) ? t.checklist.filter((c) => isObj(c) && typeof c.text === 'string') : [],
  }
}

/** Validate anything loaded from storage or a file. Throws with a readable message. */
export function parseData(raw: unknown): AppData {
  if (!isObj(raw) || !isObj(raw.tasks)) throw new Error('This file is not a DayPivot export.')
  if (raw.version !== 1) throw new Error('This file was made by a different version of DayPivot.')
  const base = createInitialData()
  const r = raw as Partial<AppData>
  const categories = Array.isArray(r.categories) && r.categories.length ? r.categories : base.categories
  const tasks: AppData['tasks'] = {}
  for (const v of Object.values(raw.tasks)) {
    const t = cleanTask(v, categories)
    if (t) tasks[t.id] = t
  }
  const sessions = (Array.isArray(r.sessions) ? r.sessions : []).filter(
    (s) => isObj(s) && isDate(s.date) && typeof s.start === 'number' && typeof s.end === 'number' && s.end >= s.start,
  )
  return {
    version: 1, tasks, categories, sessions,
    timer: r.timer && tasks[r.timer.taskId] ? r.timer : null,
    series: isObj(r.series) ? r.series : {},
    days: isObj(r.days) ? r.days : {},
    templates: Array.isArray(r.templates) ? r.templates : base.templates,
    assignment: isObj(r.assignment) ? { ...base.assignment, ...r.assignment } : base.assignment,
    settings: {
      ...DEFAULT_SETTINGS, ...r.settings,
      reminders: { ...DEFAULT_SETTINGS.reminders, ...r.settings?.reminders },
    },
  }
}

// ---------------------------------------------------------------------- CSV

const COLUMNS = ['title', 'category', 'date', 'start', 'end', 'estimate_min', 'priority', 'status', 'outcome', 'locked', 'deadline', 'actual_min', 'description', 'notes'] as const
const quote = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

export function toCSV(d: AppData): string {
  const cat = new Map(d.categories.map((c) => [c.id, c.name]))
  const rows = Object.values(d.tasks)
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.start ?? 0) - (b.start ?? 0))
    .map((t) => {
      const worked = d.sessions.reduce((n, s) => (s.taskId === t.id ? n + s.end - s.start : n), 0)
      return [
        t.title, cat.get(t.categoryId) ?? '', t.date ?? '', t.start === null ? '' : toInput(t.start),
        t.start === null ? '' : toInput(t.start + t.duration), String(t.estimate), t.priority, t.status, t.outcome ?? '',
        t.locked ? 'yes' : 'no', t.deadline ?? '', String(Math.round(worked / 60_000)), t.description, t.notes,
      ].map(quote).join(',')
    })
  return [COLUMNS.join(','), ...rows].join('\r\n')
}

export function splitCSV(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (src[i + 1] === '"') { cell += '"'; i++ } else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (c !== '\r') cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim()))
}

/** New tasks from a CSV. Only `title` is required; rows without a date go to the backlog. */
export function fromCSV(text: string, categories: Category[]): { tasks: Task[]; skipped: number } {
  const [head, ...rows] = splitCSV(text)
  const col = new Map((head ?? []).map((h, i) => [h.trim().toLowerCase(), i]))
  if (!col.has('title')) throw new Error('The CSV needs a header row with a “title” column.')
  let skipped = 0
  const tasks = rows.flatMap((r) => {
    const get = (k: string) => (r[col.get(k) ?? -1] ?? '').trim()
    const title = get('title')
    if (!title) { skipped++; return [] }
    const start = fromInput(get('start'))
    const end = fromInput(get('end'))
    const placed = isDate(get('date')) && start !== null
    const duration = start !== null && end !== null && end > start ? end - start : num(Number(get('estimate_min')) || NaN, 5, 1440, 60)
    const status = get('status') as Status
    const priority = get('priority').toLowerCase() as Priority
    return [newTask({
      id: uid(), title, duration,
      estimate: num(Number(get('estimate_min')) || NaN, 5, 1440, duration),
      categoryId: categories.find((c) => c.name.toLowerCase() === get('category').toLowerCase())?.id ?? categories[0].id,
      date: placed ? get('date') : null, start: placed ? start : null,
      priority: PRIORITIES.includes(priority) ? priority : 'medium',
      status: STATUSES.includes(status) ? status : 'pending',
      outcome: status === 'completed' ? (get('outcome') === 'partial' ? 'partial' : 'full') : null,
      locked: /^(yes|true|1)$/i.test(get('locked')), deadline: isDate(get('deadline')) ? get('deadline') : null,
      description: get('description'), notes: get('notes'),
    })]
  })
  return { tasks, skipped }
}
