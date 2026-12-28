import { addDays, diffDays, minutesOf, toKey } from './time'
import { gaps, isOpen, isScheduled, occupies, spanOf, tasksOn, type Scheduled } from './scheduler'
import type { AppData, DateKey, Minutes, Session, Task } from './types'

type Src = Pick<AppData, 'tasks' | 'sessions' | 'timer' | 'categories' | 'settings'>

const isBreakId = (d: Src) => {
  const s = new Set(d.categories.filter((c) => c.isBreak).map((c) => c.id))
  return (id: string) => s.has(id)
}

/** Recorded sessions plus the one still running. */
export function liveSessions(d: Src, now: number): Session[] {
  const t = d.timer && d.tasks[d.timer.taskId]
  if (!d.timer || !t) return d.sessions
  const { startedAt } = d.timer
  return [...d.sessions, {
    id: 'live', taskId: t.id, title: t.title, categoryId: t.categoryId,
    date: toKey(new Date(startedAt)), start: startedAt, end: Math.max(now, startedAt),
  }]
}
export const secondsOn = (sessions: Session[], taskId: string) =>
  sessions.reduce((n, s) => (s.taskId === taskId ? n + (s.end - s.start) / 1000 : n), 0)

export interface DayStats {
  date: DateKey
  tracked: boolean
  planned: number
  completed: number
  partial: number
  skipped: number
  moved: number
  remaining: Task[]
  /** Planned time still to do, less what is already recorded on those tasks. */
  leftMin: Minutes
  /** 0–100; a partly completed task counts half. */
  percent: number
  plannedMin: Minutes
  actualMin: Minutes
  byCategory: { id: string; planned: Minutes; actual: Minutes }[]
}

export function dayStats(d: Src, date: DateKey, now: number): DayStats {
  const isBreak = isBreakId(d)
  const all = tasksOn(d.tasks, date).filter((t) => !isBreak(t.categoryId))
  const work = all.filter((t) => t.status !== 'rescheduled')
  const done = work.filter((t) => t.status === 'completed')
  const partial = done.filter((t) => t.outcome === 'partial').length
  const sessions = liveSessions(d, now).filter((s) => s.date === date && !isBreak(s.categoryId))
  const byCategory = d.categories.filter((c) => !c.isBreak).map((c) => ({
    id: c.id,
    planned: work.filter((t) => t.categoryId === c.id).reduce((n, t) => n + t.duration, 0),
    actual: sessions.filter((s) => s.categoryId === c.id).reduce((n, s) => n + (s.end - s.start) / 60_000, 0),
  }))
  return {
    date, tracked: all.length > 0, planned: work.length, completed: done.length, partial,
    skipped: work.filter((t) => t.status === 'skipped').length,
    moved: all.length - work.length,
    remaining: work.filter(isOpen),
    leftMin: work.filter(isOpen).reduce((n, t) => n + Math.max(0, t.duration - secondsOn(sessions, t.id) / 60), 0),
    percent: work.length ? Math.round(((done.length - partial / 2) / work.length) * 100) : 0,
    plannedMin: byCategory.reduce((n, c) => n + c.planned, 0),
    actualMin: byCategory.reduce((n, c) => n + c.actual, 0),
    byCategory,
  }
}

/** Working time left today once breaks and other fixed blocks are taken out. */
export function availableToday(d: Src, now: number): Minutes {
  const isBreak = isBreakId(d)
  const held = tasksOn(d.tasks, toKey(new Date(now))).filter((t) => occupies(t) && (isBreak(t.categoryId) || t.status === 'completed'))
  return gaps(held.map(spanOf), Math.max(d.settings.dayStart, minutesOf(now)), d.settings.dayEnd)
    .reduce((n, g) => n + g.end - g.start, 0)
}

/** Open tasks whose time has passed, today or in the last week. Never auto-completed. */
export function unfinished(d: Src, now: number): Scheduled[] {
  const today = toKey(new Date(now))
  const isBreak = isBreakId(d)
  return Object.values(d.tasks)
    .filter((t): t is Scheduled => isScheduled(t) && isOpen(t) && !isBreak(t.categoryId) && d.timer?.taskId !== t.id)
    .filter((t) => t.date < today ? diffDays(today, t.date) <= 7 : t.date === today && t.start + t.duration <= minutesOf(now))
    .sort((a, b) => b.date.localeCompare(a.date) || a.start - b.start)
}

export interface Streak { current: number; best: number }

/** A day counts when it reaches the target. Today only helps; it cannot break the streak yet. */
export function streak(d: Src, now: number): Streak {
  const today = toKey(new Date(now))
  const dates = Object.values(d.tasks).flatMap((t) => (t.date && t.date <= today ? [t.date] : []))
  if (!dates.length) return { current: 0, best: 0 }
  let best = 0
  let run = 0
  const first = dates.reduce((a, b) => (a < b ? a : b))
  for (let k = first; k <= today; k = addDays(k, 1)) {
    const s = dayStats(d, k, now)
    if (s.planned > 0 && s.percent >= d.settings.streakTarget) best = Math.max(best, ++run)
    else if (k !== today) run = 0
  }
  return { current: run, best }
}
