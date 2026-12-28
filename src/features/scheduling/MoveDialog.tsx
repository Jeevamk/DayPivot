import { useEffect, useMemo, useState } from 'react'
import { Button, cx, Dialog, Field } from '../../components/ui'
import { freeSlots } from '../../domain/scheduler'
import { addDays, clamp, fmtDur, fmtRange, fmtTime, fromInput, minutesOf, relDay, toInput, toKey } from '../../domain/time'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'

const LENGTHS = [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240]

/** Scheduling without dragging: works the same on touch, mouse and keyboard. */
export function MoveDialog({ taskId }: { taskId: string }) {
  const { tasks, settings, place, toBacklog, ensureDay } = useData()
  const close = useUI((s) => s.close)
  const task = tasks[taskId]
  const [now] = useState(Date.now)
  const today = toKey(new Date(now))
  const [date, setDate] = useState(task?.date && task.date >= today ? task.date : today)
  const [time, setTime] = useState(toInput(task?.start ?? clamp(Math.ceil(minutesOf(now) / 15) * 15, settings.dayStart, settings.dayEnd - 15)))
  const [duration, setDuration] = useState(task ? (task.start === null ? task.estimate : task.duration) : 60)
  useEffect(() => { if (date) ensureDay(date) }, [date, ensureDay])
  const slots = useMemo(() => (task && date ? freeSlots(tasks, task, duration, [date], { today, nowMin: minutesOf(now), dayStart: settings.dayStart, dayEnd: settings.dayEnd }).slice(0, 6) : []), [tasks, task, date, duration, now, today, settings])
  if (!task) return null
  const start = fromInput(time)
  const ok = !!date && date >= today && start !== null && start + duration <= 1440
  const go = (s: number) => { close(); place(task, { date, start: s, duration }, `“${task.title}” moved to ${relDay(date, today)}, ${fmtTime(s)}`) }
  const lengths = [...new Set([...LENGTHS, duration])].sort((a, b) => a - b)

  return (
    <Dialog title={`Schedule “${task.title}”`} onClose={close} footer={<>
      {task.date && <Button variant="ghost" className="mr-auto" onClick={() => { toBacklog(taskId); close() }}>Move to backlog</Button>}
      <Button variant="primary" disabled={!ok} onClick={() => ok && go(start!)}>Move task</Button>
    </>}>
      <div className="mb-3 flex flex-wrap gap-2">
        {[0, 1, 2, 3].map((n) => addDays(today, n)).map((k) => (
          <button key={k} type="button" aria-pressed={k === date} onClick={() => setDate(k)} className={cx('h-9 rounded-md border px-3', k === date ? 'border-ink ring-1 ring-ink' : 'border-line-strong hover:bg-hover')}>{relDay(k, today)}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Date" className="max-sm:col-span-2"><input type="date" className="field" min={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Start"><input type="time" step={900} className="field" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Field label="Length"><select className="field" value={duration} onChange={(e) => setDuration(+e.target.value)}>{lengths.map((l) => <option key={l} value={l}>{fmtDur(l)}</option>)}</select></Field>
      </div>
      <h3 className="mt-4 mb-1.5 text-[13px] font-medium text-ink-2">Free slots on this day</h3>
      {slots.length ? <div className="flex flex-wrap gap-2">{slots.map((s) => <Button key={s.start} size="sm" className="num" onClick={() => go(s.start)}>{fmtRange(s.start, s.duration)}</Button>)}</div>
        : <p className="text-[13px] text-ink-3">None long enough. If you pick a taken time, you choose what gives way before anything moves.</p>}
    </Dialog>
  )
}
