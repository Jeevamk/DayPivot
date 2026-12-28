import { tasksFromTemplate, templateFor } from './recurrence'
import { createInitialData, newTask } from './seed'
import { addDays, fromKey, uid } from './time'
import type { AppData, DateKey, Session } from './types'

/** Two weeks of made-up history so the reports have something to draw. All flagged `sample`. */
export function sampleHistory(d: AppData, today: DateKey): Pick<AppData, 'tasks' | 'sessions'> {
  const tasks = { ...d.tasks }
  const sessions = [...d.sessions]
  const breaks = new Set(d.categories.filter((c) => c.isBreak).map((c) => c.id))
  // Categories can be deleted, so fall back to one that exists.
  const cat = (id: string) => (d.categories.some((c) => c.id === id) ? id : d.categories[0].id)
  // Without any templates there is nothing to draw on, so borrow the example timetable.
  const source = d.templates.length ? d : createInitialData('example')
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 14; i >= 1; i--) {
    const date = addDays(today, -i)
    const tpl = templateFor(source, date)
    if (!tpl || Object.values(tasks).some((t) => t.date === date)) continue
    const strength = i === 9 ? 0.3 : 0.62 + rnd() * 0.33
    for (const made of tasksFromTemplate(tpl, date)) {
      const t = { ...made, categoryId: cat(made.categoryId) }
      const done = breaks.has(t.categoryId) || rnd() < strength
      const partial = done && !breaks.has(t.categoryId) && rnd() < 0.12
      tasks[t.id] = { ...t, sample: true, status: done ? 'completed' : 'skipped', outcome: done ? (partial ? 'partial' : 'full') : null }
      if (!done || breaks.has(t.categoryId)) continue
      const start = fromKey(date).getTime() + t.start! * 60_000 + Math.floor(rnd() * 8) * 60_000
      const mins = Math.round(t.duration * (partial ? 0.5 : 0.75 + rnd() * 0.35))
      const s: Session = { id: uid(), taskId: t.id, title: t.title, categoryId: t.categoryId, date, start, end: start + mins * 60_000, sample: true }
      sessions.push(s)
    }
  }
  const backlog = [
    newTask({ title: 'Reply to pending emails', categoryId: cat('work'), priority: 'high', duration: 45, estimate: 45, deadline: addDays(today, 1) }),
    newTask({ title: 'Read a saved article', categoryId: cat('study'), priority: 'low', duration: 30, estimate: 30 }),
    newTask({ title: 'Plan next week’s study topics', categoryId: cat('study'), priority: 'medium', duration: 30, estimate: 30 }),
  ]
  for (const t of backlog) tasks[t.id] = { ...t, sample: true }
  return { tasks, sessions }
}
