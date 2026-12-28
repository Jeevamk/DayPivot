import { addDays, ceilStep, diffDays, STEP } from './time'
import type { Change, DateKey, Minutes, Overflow, Plan, Priority, Slot, Task } from './types'

/** Pure scheduling rules. Nothing here reads the clock, the store or the DOM. */

export type Scheduled = Task & { date: DateKey; start: Minutes }
export interface Span { start: Minutes; end: Minutes }

export const isScheduled = (t: Task): t is Scheduled => t.date !== null && t.start !== null
/** Skipped and rescheduled records stay visible but no longer hold their time. */
export const occupies = (t: Task) => t.status !== 'skipped' && t.status !== 'rescheduled'
/** Only pending, unlocked blocks may be moved on your behalf. */
export const isFlexible = (t: Task) => !t.locked && t.status === 'pending'
export const isOpen = (t: Task) => t.status === 'pending' || t.status === 'in_progress'
/** Blocks you may pick up yourself. */
export const canMove = (t: Task) => !t.locked && isOpen(t)

export const spanOf = (t: { start: Minutes; duration: Minutes }): Span => ({ start: t.start, end: t.start + t.duration })
export const hits = (a: Span, b: Span) => a.start < b.end && b.start < a.end

export const tasksOn = (tasks: Record<string, Task>, date: DateKey): Scheduled[] =>
  Object.values(tasks)
    .filter((t): t is Scheduled => isScheduled(t) && t.date === date)
    .sort((a, b) => a.start - b.start || b.duration - a.duration)

export const conflictsFor = (tasks: Record<string, Task>, slot: Slot, ignoreId?: string) =>
  tasksOn(tasks, slot.date).filter((t) => t.id !== ignoreId && occupies(t) && hits(spanOf(t), spanOf(slot)))

export const overlapIds = (day: Scheduled[]) => {
  const out = new Set<string>()
  const live = day.filter(occupies)
  live.forEach((a, i) =>
    live.slice(i + 1).forEach((b) => {
      if (hits(spanOf(a), spanOf(b))) out.add(a.id).add(b.id)
    }),
  )
  return out
}

/** Free gaps between `from` and `to`. */
export function gaps(busy: Span[], from: Minutes, to: Minutes): Span[] {
  const out: Span[] = []
  let cur = from
  for (const b of [...busy].sort((a, z) => a.start - z.start)) {
    if (b.end <= cur) continue
    if (b.start >= to) break
    if (b.start > cur) out.push({ start: cur, end: b.start })
    cur = b.end
  }
  if (cur < to) out.push({ start: cur, end: to })
  return out
}

export function earliestFit(busy: Span[], duration: Minutes, from: Minutes, to: Minutes): Minutes | null {
  for (const g of gaps(busy, from, to)) {
    const s = ceilStep(g.start)
    if (s + duration <= g.end) return s
  }
  return null
}

const PRIORITY: Record<Priority, number> = { urgent: 100, high: 60, medium: 30, low: 10 }

/** Higher = should keep its place. Priority first, then deadline, then work already begun. */
export function score(t: Task, onDate: DateKey) {
  let s = PRIORITY[t.priority]
  if (t.deadline) {
    const d = diffDays(t.deadline, onDate)
    s += d < 0 ? 60 : d === 0 ? 50 : d === 1 ? 30 : d <= 3 ? 15 : 0
  }
  return t.status === 'in_progress' ? s + 15 : s
}

export interface Need { task: Task; duration: Minutes; reason: string }
export interface Window { date: DateKey; from: Minutes; to: Minutes }

/**
 * Find room for `needs`, changing as little as possible. A task goes to the free
 * gap nearest its original time; if there is none it may displace strictly
 * lower-scored flexible tasks, which then look for room themselves. Because each
 * displacement goes to a lower score, the loop always ends.
 */
export function fitByPriority(needs: Need[], flexible: Scheduled[], fixed: Span[], w: Window) {
  const placed = new Map<string, { need: Need; start: Minutes; original: boolean }>()
  for (const t of flexible)
    placed.set(t.id, { need: { task: t, duration: t.duration, reason: '' }, start: t.start, original: true })

  const rank = (n: Need) => score(n.task, w.date)
  const byRank = (a: Need, b: Need) => rank(b) - rank(a) || (a.task.start ?? 0) - (b.task.start ?? 0)
  const queue = [...needs].sort(byRank)
  const failed: Need[] = []

  while (queue.length) {
    const n = queue.shift()!
    let best: { start: Minutes; evict: string[]; cost: number; far: number } | null = null
    for (let s = ceilStep(w.from); s + n.duration <= w.to; s += STEP) {
      const span = { start: s, end: s + n.duration }
      if (fixed.some((f) => hits(f, span))) continue
      const evict: string[] = []
      let cost = 0
      let ok = true
      for (const [id, p] of placed) {
        if (!hits(span, { start: p.start, end: p.start + p.need.duration })) continue
        if (rank(p.need) >= rank(n)) { ok = false; break }
        evict.push(id)
        cost += rank(p.need) * p.need.duration
      }
      if (!ok) continue
      const far = Math.abs(s - (n.task.date === w.date ? (n.task.start ?? w.from) : w.from))
      if (!best || cost < best.cost || (cost === best.cost && far < best.far)) best = { start: s, evict, cost, far }
    }
    if (!best) { failed.push(n); continue }
    for (const id of best.evict) {
      queue.push({ ...placed.get(id)!.need, reason: `Makes room for ${n.task.title}` })
      placed.delete(id)
    }
    queue.sort(byRank)
    placed.set(n.task.id, { need: n, start: best.start, original: false })
  }

  const changes: Change[] = []
  for (const [taskId, p] of placed) {
    if (p.original) continue
    const t = p.need.task
    if (t.date === w.date && t.start === p.start && t.duration === p.need.duration) continue
    changes.push({ taskId, to: { date: w.date, start: p.start, duration: p.need.duration }, reason: p.need.reason })
  }
  changes.sort((a, b) => a.to!.start - b.to!.start)
  return { changes, failed }
}

/** Offer each leftover the next day's free time, most important first, else the backlog. */
export function placeOverflow(failed: Need[], nextDate: DateKey, nextBusy: Span[], from: Minutes, to: Minutes): Overflow[] {
  const busy = [...nextBusy]
  return [...failed]
    .sort((a, b) => score(b.task, nextDate) - score(a.task, nextDate))
    .map((n) => {
      const s = earliestFit(busy, n.duration, from, to)
      if (s !== null) busy.push({ start: s, end: s + n.duration })
      const nextDay = s === null ? null : { date: nextDate, start: s, duration: n.duration }
      return { taskId: n.task.id, duration: n.duration, reason: n.reason, nextDay, dest: nextDay ? 'nextDay' : 'backlog' }
    })
}

// ---------------------------------------------------------------- conflicts

export interface Env {
  today: DateKey
  nowMin: Minutes
  dayStart: Minutes
  dayEnd: Minutes
}
export interface Resolution extends Plan { slot: Slot }

const windowFor = (date: DateKey, e: Env): Window => ({
  date,
  from: date === e.today ? Math.max(e.dayStart, ceilStep(e.nowMin)) : e.dayStart,
  to: e.dayEnd,
})
const others = (tasks: Record<string, Task>, date: DateKey, id: string) =>
  tasksOn(tasks, date).filter((t) => t.id !== id && occupies(t))
const overflowFor = (failed: Need[], tasks: Record<string, Task>, date: DateKey, moving: string, e: Env) => {
  const next = addDays(date, 1)
  return placeOverflow(failed, next, others(tasks, next, moving).map(spanOf), e.dayStart, e.dayEnd)
}

/** Push overlapped and later flexible tasks down the day, stepping over fixed blocks. */
export function resolveByShift(tasks: Record<string, Task>, moving: Task, slot: Slot, e: Env): Resolution | null {
  const day = others(tasks, slot.date, moving.id)
  const clash = day.filter((t) => hits(spanOf(t), spanOf(slot)))
  if (!clash.length || clash.some((t) => !isFlexible(t))) return null
  const first = Math.min(...clash.map((t) => t.start))
  const movable = day.filter((t) => isFlexible(t) && t.start >= first)
  const ids = new Set(movable.map((t) => t.id))
  const busy = [spanOf(slot), ...day.filter((t) => !ids.has(t.id)).map(spanOf)]
  const w = windowFor(slot.date, e)
  const changes: Change[] = []
  const left: Need[] = []
  for (const t of movable) {
    const s = earliestFit(busy, t.duration, t.start, w.to)
    if (s === null) { left.push({ task: t, duration: t.duration, reason: 'No time left later in the day' }); continue }
    busy.push({ start: s, end: s + t.duration })
    if (s !== t.start) changes.push({ taskId: t.id, to: { date: slot.date, start: s, duration: t.duration }, reason: 'Shifted later' })
  }
  // The slot the moved task left behind may still take one of them.
  const failed = left.filter((n) => {
    const s = earliestFit(busy, n.duration, w.from, w.to)
    if (s === null) return true
    busy.push({ start: s, end: s + n.duration })
    changes.push({ taskId: n.task.id, to: { date: slot.date, start: s, duration: n.duration }, reason: 'Moved to a free slot' })
    return false
  })
  return { slot, changes, overflow: overflowFor(failed, tasks, slot.date, moving.id, e) }
}

/** Keep important tasks today and let the lowest-priority ones give way. */
export function resolveByPriority(tasks: Record<string, Task>, moving: Task, slot: Slot, e: Env): Resolution | null {
  const day = others(tasks, slot.date, moving.id)
  const clash = day.filter((t) => hits(spanOf(t), spanOf(slot)))
  if (!clash.length || clash.some((t) => !isFlexible(t))) return null
  const w = windowFor(slot.date, e)
  const out = new Set(clash.map((t) => t.id))
  const stay = (t: Scheduled) => isFlexible(t) && t.start >= w.from
  const { changes, failed } = fitByPriority(
    clash.map((task) => ({ task, duration: task.duration, reason: `Makes room for ${moving.title}` })),
    day.filter((t) => !out.has(t.id) && stay(t)),
    [spanOf(slot), ...day.filter((t) => !out.has(t.id) && !stay(t)).map(spanOf)],
    w,
  )
  return { slot, changes, overflow: overflowFor(failed, tasks, slot.date, moving.id, e) }
}

/**
 * Trade places with the one task in the way. On the same day everything between
 * the two slides by the difference in length. If a fixed block prevents that,
 * the two take over each other's slot lengths instead.
 */
export function resolveBySwap(tasks: Record<string, Task>, moving: Task, slot: Slot, e: Env): (Resolution & { resized: boolean }) | null {
  const origin = tasks[moving.id]
  if (!origin || !isScheduled(origin) || origin.date < e.today) return null
  const clash = conflictsFor(tasks, slot, moving.id)
  // Swap with the block under the middle of the dropped task.
  const mid = slot.start + slot.duration / 2
  const other = clash.length === 1 ? clash[0] : clash.find((t) => t.start <= mid && mid < t.start + t.duration)
  if (!other || !isFlexible(other)) return null

  const build = (a: Slot, b: Slot, extra: Change[], resized: boolean) => {
    const moved = new Map<string, Slot>([[moving.id, a], [other.id, b], ...extra.map((c) => [c.taskId, c.to!] as const)])
    const valid = [...moved].every(([id, s]) => {
      const after = (t: Scheduled) => moved.get(t.id) ?? { date: t.date, start: t.start, duration: t.duration }
      return s.start >= 0 && s.start + s.duration <= 1440 && Object.values(tasks).every((t) => {
        if (t.id === id || !isScheduled(t) || !occupies(t)) return true
        const o = after(t)
        return o.date !== s.date || !hits(spanOf(o), spanOf(s))
      })
    })
    return valid
      ? { slot: a, changes: [{ taskId: other.id, to: b, reason: `Swaps with ${moving.title}` }, ...extra], overflow: [], resized }
      : null
  }

  if (origin.date === other.date) {
    const fwd = origin.start < other.start
    const [x, y] = fwd ? [origin, other] : [other, origin]
    const delta = y.duration - x.duration
    const yNew = { date: x.date, start: x.start, duration: y.duration }
    const xNew = { date: x.date, start: y.start + y.duration - x.duration, duration: x.duration }
    const between = tasksOn(tasks, x.date).filter(
      (t) => occupies(t) && t.id !== x.id && t.id !== y.id && t.start >= x.start + x.duration && t.start < y.start,
    )
    if (!delta || between.every(isFlexible)) {
      const extra = delta
        ? between.map((t) => ({ taskId: t.id, to: { date: t.date, start: t.start + delta, duration: t.duration }, reason: 'Slides to fit the swap' }))
        : []
      const r = fwd ? build(xNew, yNew, extra, false) : build(yNew, xNew, extra, false)
      if (r) return r
    }
  } else {
    const r = build(
      { date: other.date, start: other.start, duration: moving.duration },
      { date: origin.date, start: origin.start, duration: other.duration }, [], false)
    if (r) return r
  }
  return build(
    { date: other.date, start: other.start, duration: other.duration },
    { date: origin.date, start: origin.start, duration: origin.duration }, [], origin.duration !== other.duration)
}

/** Every distinct opening long enough for the task on the given dates. */
export function freeSlots(tasks: Record<string, Task>, moving: Task, duration: Minutes, dates: DateKey[], e: Env): Slot[] {
  return dates.flatMap((date) => {
    const w = windowFor(date, e)
    return gaps(others(tasks, date, moving.id).map(spanOf), w.from, w.to).flatMap((g) => {
      const out: Slot[] = []
      for (let s = ceilStep(g.start); s + duration <= g.end; s += Math.max(duration, 30)) out.push({ date, start: s, duration })
      return out
    })
  })
}

/** Side-by-side lanes for blocks that overlap. */
export function lanes(day: Scheduled[]) {
  const out = new Map<string, { lane: number; of: number }>()
  let group: Scheduled[] = []
  let ends: number[] = []
  let edge = -1
  const flush = () => {
    group.forEach((t) => (out.get(t.id)!.of = ends.length))
    group = []
    ends = []
  }
  for (const t of day) {
    if (t.start >= edge) flush()
    let lane = ends.findIndex((end) => end <= t.start)
    if (lane < 0) lane = ends.push(0) - 1
    ends[lane] = t.start + t.duration
    edge = Math.max(edge, ends[lane])
    out.set(t.id, { lane, of: 1 })
    group.push(t)
  }
  flush()
  return out
}
