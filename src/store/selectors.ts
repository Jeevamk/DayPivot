import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { liveSessions, secondsOn } from '../domain/analytics'
import { isScheduled, tasksOn } from '../domain/scheduler'
import type { Category, DateKey } from '../domain/types'
import { useData } from './useData'

const UNKNOWN: Category = { id: '?', name: 'Uncategorised', color: 'gray' }

export function useCategories() {
  const list = useData((s) => s.categories)
  return useMemo(() => {
    const map = new Map(list.map((c) => [c.id, c]))
    return { list, get: (id: string) => map.get(id) ?? UNKNOWN }
  }, [list])
}
export function useDay(date: DateKey) {
  const tasks = useData((s) => s.tasks)
  return useMemo(() => tasksOn(tasks, date), [tasks, date])
}
export function useBacklog() {
  const tasks = useData((s) => s.tasks)
  return useMemo(() => {
    const w = { urgent: 0, high: 1, medium: 2, low: 3 }
    return Object.values(tasks).filter((t) => !isScheduled(t) && t.status !== 'rescheduled')
      .sort((a, b) => w[a.priority] - w[b.priority] || (a.deadline ?? '9').localeCompare(b.deadline ?? '9') || a.createdAt - b.createdAt)
  }, [tasks])
}
/** The slices the report functions read. */
export const useReportData = () =>
  useData(useShallow((s) => ({ tasks: s.tasks, sessions: s.sessions, timer: s.timer, categories: s.categories, settings: s.settings })))
export function useWorked(taskId: string | undefined, now: number) {
  const d = useReportData()
  return taskId ? secondsOn(liveSessions(d, now), taskId) : 0
}
