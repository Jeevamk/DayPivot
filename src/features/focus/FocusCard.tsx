import { Check, CircleSlash, Maximize2, Pause, Play } from 'lucide-react'
import { Button, Dialog, Dot, IconButton, Meter } from '../../components/ui'
import { isOpen } from '../../domain/scheduler'
import { fmtClock, fmtDur, fmtRange, minutesOf, toKey } from '../../domain/time'
import type { Task } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { useCategories, useDay, useWorked } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'

/** The running task, else the one scheduled now; and what follows it. */
export function useCurrent(now: number) {
  const day = useDay(toKey(new Date(now)))
  const timer = useData((s) => s.timer)
  const m = minutesOf(now)
  const current = day.find((t) => t.id === timer?.taskId) ?? day.find((t) => isOpen(t) && t.start <= m && m < t.start + t.duration)
  const upcoming = day.filter((t) => isOpen(t) && t.start > m && t.id !== current?.id)
  return { current, upcoming, running: !!current && timer?.taskId === current.id }
}

export function TimerControls({ task, running, big }: { task: Task; running: boolean; big?: boolean }) {
  const { startTimer, pauseTimer, setStatus } = useData.getState()
  const size = big ? 'md' : 'sm'
  return (
    <div className="flex flex-wrap gap-1.5">
      {running ? <Button size={size} variant="primary" onClick={pauseTimer}><Pause size={13} aria-hidden />Pause</Button>
        : <Button size={size} variant="primary" onClick={() => startTimer(task.id)}><Play size={13} aria-hidden />{task.status === 'in_progress' ? 'Resume' : 'Start'}</Button>}
      <Button size={size} onClick={() => setStatus(task.id, 'completed')}><Check size={13} aria-hidden />Done</Button>
      <Button size={size} onClick={() => setStatus(task.id, 'completed', 'partial')}>Partly</Button>
      <Button size={size} variant="ghost" onClick={() => setStatus(task.id, 'skipped')}>Skip</Button>
    </div>
  )
}

export function FocusCard() {
  const now = useNow(1000)
  const { current, upcoming, running } = useCurrent(now)
  const cats = useCategories()
  const worked = useWorked(current?.id, now)
  if (!current) {
    const next = upcoming[0]
    return (
      <section aria-label="Current task">
        <h2 className="text-[13px] font-medium text-ink-2">Now</h2>
        <p className="mt-1 flex items-center gap-2 text-ink-2"><CircleSlash size={14} aria-hidden />Nothing scheduled right now</p>
        {next && <Button size="sm" className="mt-2 max-w-full" onClick={() => useData.getState().startTimer(next.id)}><Play size={13} aria-hidden /><span className="truncate">Start {next.title} early</span></Button>}
      </section>
    )
  }
  const cat = cats.get(current.categoryId)
  return (
    <section aria-label="Current task" data-current>
      <div className="flex items-center justify-between">
        <h2 className="text-[13px] font-medium text-ink-2">{running ? 'Focusing on' : 'Now'}</h2>
        <IconButton label="Open focus mode" onClick={() => useUI.getState().open({ kind: 'focus' })}><Maximize2 size={14} /></IconButton>
      </div>
      <p className="text-base leading-snug font-semibold">{current.title}</p>
      <p className="num mt-0.5 flex items-center gap-1.5 text-[13px] text-ink-2"><Dot color={cat.color} />{cat.name}, {fmtRange(current.start, current.duration)}</p>
      <div className="num mt-3 mb-1.5 flex items-baseline justify-between">
        <span role="timer" className="text-2xl font-semibold tracking-tight">{fmtClock(worked)}</span>
        <span className="text-[13px] text-ink-2">of {fmtDur(current.duration)} planned</span>
      </div>
      <Meter value={worked / 60} max={current.duration} color={`var(--c-${cat.color})`} label={`${fmtDur(worked / 60)} worked of ${fmtDur(current.duration)}`} />
      <div className="mt-3"><TimerControls task={current} running={running} /></div>
    </section>
  )
}

/** One task, one clock, its checklist. */
export function FocusDialog() {
  const now = useNow(1000)
  const { current, upcoming, running } = useCurrent(now)
  const worked = useWorked(current?.id, now)
  const cats = useCategories()
  const close = useUI((s) => s.close)
  const toggle = useData((s) => s.toggleCheck)
  return (
    <Dialog title="Focus" onClose={close}>
      {!current ? <p className="py-8 text-center text-ink-2">Nothing scheduled right now.</p> : (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <p className="flex items-center gap-2 text-ink-2"><Dot color={cats.get(current.categoryId).color} />{cats.get(current.categoryId).name}</p>
          <p className="text-xl font-semibold text-balance">{current.title}</p>
          <p role="timer" className="num text-6xl font-semibold tracking-tight">{fmtClock(worked)}</p>
          <div className="w-full max-w-xs"><Meter value={worked / 60} max={current.duration} label="Progress" color={`var(--c-${cats.get(current.categoryId).color})`} />
            <p className="num mt-1.5 text-[13px] text-ink-2">{worked / 60 > current.duration ? `${fmtDur(worked / 60 - current.duration)} over plan` : `${fmtDur(current.duration - worked / 60)} left of ${fmtDur(current.duration)}`}</p></div>
          <TimerControls task={current} running={running} big />
          {current.checklist.length > 0 && <ul className="w-full max-w-sm space-y-1 border-t border-line pt-3 text-left">{current.checklist.map((c) => (
            <li key={c.id}><label className="flex items-center gap-2.5 py-1"><input type="checkbox" className="size-4 accent-(--primary)" checked={c.done} onChange={() => toggle(current.id, c.id)} /><span className={c.done ? 'text-ink-3 line-through' : ''}>{c.text}</span></label></li>
          ))}</ul>}
          {current.notes && <p className="w-full max-w-sm text-left whitespace-pre-wrap text-ink-2">{current.notes}</p>}
          {upcoming[0] && <p className="num text-[13px] text-ink-2">Next: {upcoming[0].title}, {fmtRange(upcoming[0].start, upcoming[0].duration)}</p>}
        </div>
      )}
    </Dialog>
  )
}
