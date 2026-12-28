import { addDays, ceilStep, diffDays, STEP } from './time'
import {
  earliestFit, fitByPriority, hits, isFlexible, isScheduled, occupies, placeOverflow, score, spanOf, tasksOn,
  type Env, type Need, type Scheduled,
} from './scheduler'
import type { Change, DateKey, Plan, Task } from './types'

export interface ReplanOptions {
  /** `keep`: change as little as possible. `priority`: most important first. */
  mode: 'keep' | 'priority'
  includeBacklog: boolean
  /** Tasks you asked to leave where they are. */
  pinned: Set<string>
}

/**
 * Suggest a new schedule for `date`. Only returns proposals: nothing is applied.
 * Locked, completed, skipped and currently running blocks are never touched.
 */
export function replan(
  tasks: Record<string, Task>, date: DateKey, worked: Record<string, number>,
  isBreak: (t: Task) => boolean, e: Env, o: ReplanOptions,
): Plan {
  const now = date === e.today ? e.nowMin : 0
  const from = Math.max(e.dayStart, ceilStep(now))
  const day = tasksOn(tasks, date).filter(occupies)
  const over = (t: Scheduled) => t.start + t.duration <= now
  const remaining = (t: Task) => Math.max(STEP, ceilStep(t.duration - (worked[t.id] ?? 0)))

  const movable = day.filter(
    (t) => !o.pinned.has(t.id) && (isFlexible(t) || (t.status === 'in_progress' && !t.locked && over(t))),
  )
  const ids = new Set(movable.map((t) => t.id))
  const fixed = day.filter((t) => !ids.has(t.id)).map(spanOf)
  const candidates = movable.filter((t) => !(isBreak(t) && t.start < now))

  const backlog: Need[] = !o.includeBacklog ? [] : Object.values(tasks)
    .filter((t) => !isScheduled(t) && t.status === 'pending' && !o.pinned.has(t.id))
    .filter((t) => t.priority === 'urgent' || t.priority === 'high' || (t.deadline && diffDays(t.deadline, date) <= 1))
    .map((task) => ({
      task, duration: Math.max(STEP, ceilStep(task.duration)),
      reason: task.deadline && diffDays(task.deadline, date) <= 1 ? 'In backlog, due soon' : `In backlog, ${task.priority} priority`,
    }))

  let changes: Change[]
  let failed: Need[]

  if (o.mode === 'priority') {
    const needs: Need[] = [
      ...candidates.map((task) => ({ task: task as Task, duration: over(task) ? remaining(task) : task.duration, reason: over(task) ? 'Missed earlier' : 'Ordered by priority' })),
      ...backlog,
    ].sort((a, b) => score(b.task, date) - score(a.task, date) || (a.task.start ?? 0) - (b.task.start ?? 0))
    const busy = [...fixed]
    changes = []
    failed = []
    for (const n of needs) {
      const s = earliestFit(busy, n.duration, from, e.dayEnd)
      if (s === null) { failed.push(n); continue }
      busy.push({ start: s, end: s + n.duration })
      if (n.task.date !== date || n.task.start !== s || n.task.duration !== n.duration)
        changes.push({ taskId: n.task.id, to: { date, start: s, duration: n.duration }, reason: n.reason })
    }
    changes.sort((a, b) => a.to!.start - b.to!.start)
  } else {
    const needs: Need[] = []
    const stay: Scheduled[] = []
    const ranked = [...candidates].sort((a, b) => score(b, date) - score(a, date) || a.start - b.start)
    for (const t of ranked) {
      if (over(t)) needs.push({ task: t, duration: remaining(t), reason: 'Missed earlier' })
      else if (fixed.some((f) => hits(f, spanOf(t))) || stay.some((s) => hits(spanOf(s), spanOf(t))))
        needs.push({ task: t, duration: t.duration, reason: 'Overlaps another task' })
      else stay.push(t)
    }
    ;({ changes, failed } = fitByPriority([...needs, ...backlog], stay, fixed, { date, from, to: e.dayEnd }))
  }

  // A backlog task that does not fit simply stays in the backlog.
  failed = failed.filter((n) => isScheduled(n.task))
  const next = addDays(date, 1)
  const nextBusy = tasksOn(tasks, next).filter(occupies).map(spanOf)
  return { changes, overflow: placeOverflow(failed, next, nextBusy, e.dayStart, e.dayEnd) }
}
