import { useState } from 'react'
import { CalendarClock, Copy, Plus, Trash2, X } from 'lucide-react'
import { Button, Check, cx, Dialog, Field, IconButton, PRIORITIES, PRIORITY_LABEL, Segmented, STATUS_LABEL } from '../../components/ui'
import { liveSessions, secondsOn } from '../../domain/analytics'
import { canMove } from '../../domain/scheduler'
import { fmtDur, fromInput, relDay, toInput, toKey, uid, weekday } from '../../domain/time'
import type { Status, Task } from '../../domain/types'
import { useCategories, useReportData } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
type Repeat = 'none' | 'daily' | 'weekdays' | 'custom'
const repeatOf = (t: Task): Repeat => {
  const d = t.recurrence?.days
  if (!d) return 'none'
  if (d.length === 7) return 'daily'
  return d.length === 5 && !d.includes(0) && !d.includes(6) ? 'weekdays' : 'custom'
}

export function TaskDialog({ task, isNew }: { task: Task; isNew: boolean }) {
  const cats = useCategories()
  const data = useReportData()
  const { place, saveTask, deleteTask, duplicateTask, toBacklog, logTime } = useData.getState()
  const { close, open } = useUI.getState()
  const [now] = useState(Date.now)
  const today = toKey(new Date(now))
  const [t, setT] = useState(task)
  const [scheduled, setScheduled] = useState(task.date !== null)
  const [date, setDate] = useState(task.date ?? today)
  const [start, setStart] = useState(toInput(task.start ?? data.settings.dayStart))
  const [end, setEnd] = useState(toInput(Math.min(1439, (task.start ?? data.settings.dayStart) + task.duration)))
  const [repeat, setRepeat] = useState<Repeat>(repeatOf(task))
  const [item, setItem] = useState('')
  const [error, setError] = useState('')
  const set = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }))
  const past = !isNew && task.date !== null && task.date < today
  const fixed = past || (!isNew && !(task.status === 'pending' || task.status === 'in_progress'))
  const [s, e] = [fromInput(start), fromInput(end)]
  const length = s !== null && e !== null && e > s ? e - s : null
  const worked = secondsOn(liveSessions(data, now), task.id) / 60

  const addItem = () => {
    if (!item.trim()) return t.checklist
    const list = [...t.checklist, { id: uid(), text: item.trim(), done: false }]
    set({ checklist: list }); setItem('')
    return list
  }
  const save = () => {
    if (!t.title.trim()) return setError('Give the task a title.')
    if (scheduled && !fixed && length === null) return setError('The end time has to be after the start time.')
    if (scheduled && !fixed && !date) return setError('Pick a date.')
    if (scheduled && !fixed && date < today) return setError('Past days are kept as they were. Pick today or later.')
    if (repeat === 'custom' && !t.recurrence?.days.length) return setError('Pick at least one day to repeat on.')
    const checklist = addItem()
    const recurrence = !scheduled || repeat === 'none' ? null : repeat === 'daily' ? { days: [0, 1, 2, 3, 4, 5, 6] } : repeat === 'weekdays' ? { days: [1, 2, 3, 4, 5] } : t.recurrence
    let next: Task = { ...t, title: t.title.trim(), checklist, recurrence: fixed ? task.recurrence : recurrence }
    const store = useData.getState()
    close()
    // Status has side effects (timer, completion time), so it goes through its own action.
    if (!isNew && next.status !== task.status) {
      const status = next.status
      next = { ...next, status: task.status }
      if (status === 'completed' || status === 'skipped' || status === 'pending') {
        saveTask(next)
        store.setStatus(task.id, status)
        next = useData.getState().tasks[task.id]
      } else next = { ...next, status }
    }
    if (fixed) { if (next !== useData.getState().tasks[task.id]) saveTask(next); return }
    if (!scheduled) {
      if (task.date && !isNew) { saveTask({ ...next, recurrence: null }); toBacklog(task.id) }
      else saveTask({ ...next, date: null, start: null, duration: next.estimate })
      return
    }
    const slot = { date, start: s!, duration: length! }
    const moved = isNew || task.date !== date || task.start !== s || task.duration !== length
    if (!moved) saveTask(next)
    else if (next.status === 'completed' || next.status === 'skipped') saveTask({ ...next, ...slot })
    else place(next, slot, isNew ? 'Task added' : 'Task saved')
  }
  const remove = () => {
    if (!task.seriesId) { deleteTask(task.id); return close() }
    open({ kind: 'confirm', title: 'Delete repeating task', body: `“${task.title}” repeats. Delete only this one, or stop it repeating as well?`, actions: [
      { label: 'Only this one', run: () => deleteTask(task.id) }, { label: 'Delete and stop repeating', danger: true, run: () => deleteTask(task.id, true) },
    ] })
  }

  return (
    <Dialog wide title={isNew ? 'New task' : 'Edit task'} onClose={close} footer={<>
      {!isNew && <div className="mr-auto flex">
        <IconButton label="Delete task" className="hover:text-danger" onClick={remove}><Trash2 size={16} /></IconButton>
        <IconButton label="Duplicate task" onClick={() => { duplicateTask(task.id); close() }}><Copy size={16} /></IconButton>
        {canMove(task) && <IconButton label="Move to another time or day" onClick={() => open({ kind: 'move', taskId: task.id })}><CalendarClock size={16} /></IconButton>}
      </div>}
      <Button variant="ghost" onClick={close}>Cancel</Button>
      <Button variant="primary" type="submit" form="task-form">{isNew ? 'Add task' : 'Save'}</Button>
    </>}>
      <form id="task-form" className="space-y-4" onSubmit={(ev) => { ev.preventDefault(); save() }}>
        {error && <p role="alert" className="rounded-md bg-warn-bg px-3 py-2 text-warn-ink">{error}</p>}
        {past && canMove(task) && <p className="rounded-md bg-sunken px-3 py-2 text-ink-2">This is from {relDay(task.date!, today).toLowerCase()}. You can still record how it went, or move it to a new day.</p>}
        <Field label="Title"><input className="field" autoFocus={isNew} value={t.title} onChange={(ev) => set({ title: ev.target.value })} placeholder="What needs doing?" /></Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Category"><select className="field" value={t.categoryId} onChange={(ev) => set({ categoryId: ev.target.value })}>{cats.list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Priority"><select className="field" value={t.priority} onChange={(ev) => set({ priority: ev.target.value as Task['priority'] })}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select></Field>
          {!isNew && <Field label="Status"><select className="field" value={t.status} disabled={task.status === 'rescheduled'} onChange={(ev) => set({ status: ev.target.value as Status })}>
            {(Object.keys(STATUS_LABEL) as Status[]).filter((x) => x !== 'rescheduled' || task.status === 'rescheduled').map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}
          </select></Field>}
        </div>

        <fieldset disabled={fixed} className="space-y-3 rounded-lg border border-line p-3">
          <legend className="sr-only">Schedule</legend>
          <Segmented label="Where the task goes" value={scheduled ? 'day' : 'backlog'} onChange={(v) => !fixed && setScheduled(v === 'day')} options={[{ value: 'day', label: 'On the calendar' }, { value: 'backlog', label: 'In the backlog' }]} />
          {scheduled && <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Date" className="max-sm:col-span-2"><input type="date" className="field" value={date} onChange={(ev) => setDate(ev.target.value)} /></Field>
              <Field label="Start"><input type="time" step={900} className="field" value={start} onChange={(ev) => {
                const v = fromInput(ev.target.value)
                if (v !== null && length) setEnd(toInput(Math.min(1439, v + length)))
                setStart(ev.target.value)
              }} /></Field>
              <Field label={length ? `End (${fmtDur(length)})` : 'End'}><input type="time" step={900} className="field" value={end} onChange={(ev) => setEnd(ev.target.value)} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Repeat"><select className="field" value={repeat} onChange={(ev) => { const v = ev.target.value as Repeat; setRepeat(v); if (v === 'custom') set({ recurrence: { days: [weekday(date || today)] } }) }}>
                <option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekdays">Every weekday</option><option value="custom">On chosen days</option>
              </select></Field>
              <div className="self-end"><Check label="Lock this time" hint="Replanning works around it" checked={t.locked} onChange={(locked) => set({ locked })} /></div>
            </div>
            {repeat === 'custom' && <div role="group" aria-label="Repeat on" className="flex flex-wrap gap-1.5">{DAYS.map((d, i) => {
              const on = !!t.recurrence?.days.includes(i)
              return <button key={d} type="button" aria-pressed={on} onClick={() => set({ recurrence: { days: on ? t.recurrence!.days.filter((x) => x !== i) : [...(t.recurrence?.days ?? []), i] } })}
                className={cx('h-8 w-12 rounded-md border text-[13px] font-medium', on ? 'border-primary bg-primary text-on-primary' : 'border-line-strong hover:bg-hover')}>{d}</button>
            })}</div>}
          </>}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Estimated time (min)"><input type="number" min={5} max={720} step={5} className="field" value={t.estimate} onChange={(ev) => set({ estimate: Math.max(5, +ev.target.value || 5) })} /></Field>
          <Field label="Deadline (optional)"><input type="date" className="field" value={t.deadline ?? ''} onChange={(ev) => set({ deadline: ev.target.value || null })} /></Field>
        </div>
        <Field label="Description"><textarea className="field" rows={2} value={t.description} onChange={(ev) => set({ description: ev.target.value })} /></Field>

        <div>
          <h3 className="mb-1 text-[13px] font-medium text-ink-2">Checklist</h3>
          <ul>{t.checklist.map((c) => (
            <li key={c.id} className="flex items-center gap-2">
              <input type="checkbox" aria-label={`Done: ${c.text}`} className="size-4 accent-(--primary)" checked={c.done} onChange={() => set({ checklist: t.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)) })} />
              <input aria-label="Subtask" className={cx('h-8 min-w-0 flex-1 bg-transparent', c.done && 'text-ink-3 line-through')} value={c.text} onChange={(ev) => set({ checklist: t.checklist.map((x) => (x.id === c.id ? { ...x, text: ev.target.value } : x)) })} />
              <IconButton label={`Remove ${c.text}`} onClick={() => set({ checklist: t.checklist.filter((x) => x.id !== c.id) })}><X size={14} /></IconButton>
            </li>))}</ul>
          <div className="mt-1 flex gap-2">
            <input className="field" aria-label="New subtask" placeholder="Add a subtask" value={item} onChange={(ev) => setItem(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); addItem() } }} />
            <Button onClick={addItem} aria-label="Add subtask"><Plus size={15} /></Button>
          </div>
        </div>
        <Field label="Notes"><textarea className="field" rows={2} value={t.notes} onChange={(ev) => set({ notes: ev.target.value })} /></Field>
        {!isNew && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-ink-2">
            <span className="num mr-auto">Time recorded: <strong className="font-semibold text-ink">{fmtDur(worked)}</strong> of {fmtDur(task.duration)} planned</span>
            <span className="text-[13px]">Forgot the timer?</span>
            {[15, 30].map((m) => <Button key={m} size="sm" onClick={() => logTime(task.id, m)}>Add {m} min</Button>)}
          </div>
        )}
      </form>
    </Dialog>
  )
}
