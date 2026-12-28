import { useEffect, useMemo, useState } from 'react'
import { LockOpen } from 'lucide-react'
import { Button, cx, Dialog } from '../../components/ui'
import { conflictsFor, freeSlots, isFlexible, resolveByPriority, resolveByShift, resolveBySwap, type Env, type Resolution } from '../../domain/scheduler'
import { addDays, fmtDur, fmtRange, fmtTime, minutesOf, relDay, toKey } from '../../domain/time'
import type { Overflow, Slot, Task } from '../../domain/types'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'
import { PlanPreview } from './PlanPreview'

type Choice = 'priority' | 'shift' | 'swap' | 'free'

export function ConflictDialog({ task, slot, label }: { task: Task; slot: Slot; label: string }) {
  const { tasks, settings, applyPlan, saveTask, ensureDay } = useData()
  const close = useUI((s) => s.close)
  /** Backing out keeps what you typed: a new task reopens, edits to an existing one are saved. */
  const cancel = () => {
    const stored = tasks[task.id]
    close()
    if (!stored) useUI.getState().open({ kind: 'task', isNew: true, task: { ...task, ...slot } })
    else if (stored !== task && JSON.stringify(stored) !== JSON.stringify(task)) saveTask(task, 'Details saved, time unchanged')
  }
  const [now] = useState(Date.now)
  const today = toKey(new Date(now))
  const nextDate = addDays(slot.date, 1)
  useEffect(() => { ensureDay(slot.date); ensureDay(nextDate) }, [slot.date, nextDate, ensureDay])

  const env: Env = useMemo(() => ({ today, nowMin: minutesOf(now), dayStart: settings.dayStart, dayEnd: settings.dayEnd }), [today, now, settings])
  const clash = useMemo(() => conflictsFor(tasks, slot, task.id), [tasks, slot, task.id])
  const resizeOnly = tasks[task.id]?.date === slot.date && tasks[task.id]?.start === slot.start
  const results = useMemo(() => ({
    priority: resolveByPriority(tasks, task, slot, env),
    shift: resolveByShift(tasks, task, slot, env),
    swap: resizeOnly ? null : resolveBySwap(tasks, task, slot, env),
    free: freeSlots(tasks, task, slot.duration, [slot.date, nextDate], env).slice(0, 8),
  }), [tasks, task, slot, env, nextDate, resizeOnly])

  const blocked = clash.filter((t) => !isFlexible(t))
  const why = blocked.length ? `${blocked.map((t) => `“${t.title}”`).join(' and ')} cannot be moved automatically.` : ''
  const options: { id: Choice; title: string; text: string; off: string }[] = [
    { id: 'priority', title: 'Make room by priority', text: 'Important tasks stay on this day. The least important give way.', off: results.priority ? '' : why },
    { id: 'shift', title: 'Shift later tasks down', text: 'Keeps your order and pushes the rest of the day later, around fixed blocks.', off: results.shift ? '' : why },
    {
      id: 'swap', title: 'Swap the two tasks',
      text: results.swap?.resized ? 'They trade places and take each other’s length, because a fixed block sits between them.' : 'They trade places.',
      off: results.swap ? '' : why || (resizeOnly ? 'Only applies when moving a task.' : tasks[task.id]?.date ? 'There is no single task to swap with here.' : 'This task has no slot of its own to trade yet.'),
    },
    { id: 'free', title: 'Choose a free slot', text: results.free.length ? 'Nothing else moves.' : '', off: results.free.length ? '' : `No ${fmtDur(slot.duration)} opening on this day or the next.` },
  ]
  const [picked, setPicked] = useState<Choice | null>(null)
  const choice = picked && !options.find((o) => o.id === picked)!.off ? picked : (options.find((o) => !o.off)?.id ?? null)
  const [free, setFree] = useState(0)
  const [overflow, setOverflow] = useState<Record<string, Overflow['dest']>>({})

  const base: Resolution | null = !choice ? null
    : choice === 'free' ? { slot: results.free[Math.min(free, results.free.length - 1)], changes: [], overflow: [] } : results[choice]
  const plan = base && { ...base, overflow: base.overflow.map((o) => ({ ...o, dest: o.nextDay ? (overflow[o.taskId] ?? o.dest) : 'backlog' as const })) }

  const apply = () => {
    if (!plan) return
    const moved = plan.changes.length + plan.overflow.length
    applyPlan(moved ? `“${task.title}” placed, ${moved} other ${moved === 1 ? 'task' : 'tasks'} moved` : choice === 'free' ? `“${task.title}” moved to ${relDay(plan.slot.date, today)}, ${fmtTime(plan.slot.start)}` : label, plan, { task, slot: plan.slot })
    close()
  }

  return (
    <Dialog
      wide title="That time is taken" onClose={cancel}
      footer={<><Button variant="ghost" onClick={cancel}>Cancel</Button><Button variant="primary" disabled={!plan} onClick={apply}>Apply changes</Button></>}
    >
      <p className="text-ink-2">
        <strong className="font-semibold text-ink">{task.title}</strong> at <span className="num">{fmtRange(slot.start, slot.duration)}</span>, {relDay(slot.date, today)}, overlaps {clash.map((t) => t.title).join(', ')}.
      </p>
      {blocked.filter((t) => t.locked && t.status === 'pending').map((t) => (
        <div key={t.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-warn-bg px-3 py-2 text-warn-ink">
          <span>“{t.title}” is locked.</span>
          <Button size="sm" onClick={() => saveTask({ ...t, locked: false })}><LockOpen size={13} aria-hidden />Unlock it</Button>
        </div>
      ))}
      <div role="radiogroup" aria-label="How to resolve the overlap" className="mt-4 grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <button
            key={o.id} type="button" role="radio" aria-checked={choice === o.id} disabled={!!o.off} onClick={() => setPicked(o.id)}
            className={cx('rounded-lg border px-3 py-2 text-left disabled:cursor-not-allowed disabled:bg-sunken', choice === o.id ? 'border-ink ring-1 ring-ink' : 'border-line-strong hover:bg-hover')}
          >
            <span className={cx('block font-medium', o.off && 'text-ink-3')}>{o.title}</span>
            <span className="block text-[13px] text-ink-2">{o.off || o.text}</span>
          </button>
        ))}
      </div>
      <div className="mt-4">
        {choice === 'free' && (
          <div className="flex flex-wrap gap-2">
            {results.free.map((s, i) => (
              <button key={`${s.date}${s.start}`} type="button" aria-pressed={i === free} onClick={() => setFree(i)}
                className={cx('num rounded-md border px-3 py-1.5', i === free ? 'border-ink ring-1 ring-ink' : 'border-line-strong hover:bg-hover')}>
                {relDay(s.date, today)}, {fmtRange(s.start, s.duration)}
              </button>
            ))}
          </div>
        )}
        {plan && choice !== 'free' && (
          <>
            {plan.slot.start !== slot.start && <p className="num mb-3 text-[13px] text-ink-2">{task.title} lands at {fmtRange(plan.slot.start, plan.slot.duration)}.</p>}
            <PlanPreview plan={plan} home={slot.date} onOverflow={(os) => setOverflow(Object.fromEntries(os.map((o) => [o.taskId, o.dest])))} />
          </>
        )}
      </div>
    </Dialog>
  )
}
