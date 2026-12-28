import { newTask } from './seed'
import { isWeekend, uid, weekday } from './time'
import { hits, occupies, spanOf, tasksOn } from './scheduler'
import type { AppData, DateKey, DayRecord, Series, Task, Template } from './types'

export const templateFor = (d: AppData, date: DateKey): Template | undefined =>
  d.templates.find((t) => t.id === (isWeekend(date) ? d.assignment.weekend : d.assignment.weekday))

export const tasksFromTemplate = (t: Template, date: DateKey): Task[] =>
  t.blocks.map((b) => {
    const { id, ...rest } = b
    return newTask({ ...rest, estimate: b.duration, date, templateBlockId: id })
  })

const occurrence = (s: Series, date: DateKey): Task =>
  newTask({
    ...s.blueprint, checklist: s.blueprint.checklist.map((text) => ({ id: uid(), text, done: false })),
    date, seriesId: s.id, recurrence: s.recurrence,
  })

/**
 * Prepare a date the first time it is needed: template blocks plus repeating tasks.
 * Past dates are never generated, so history only holds what you actually planned.
 */
export function prepareDay(d: AppData, date: DateKey, today: DateKey): Pick<AppData, 'tasks' | 'days'> | null {
  if (date < today) return null
  const rec = d.days[date]
  const due = Object.values(d.series).filter(
    (s) => s.from <= date && s.recurrence.days.includes(weekday(date)) && !rec?.seriesIds.includes(s.id),
  )
  if (rec && !due.length) return null
  const existing = Object.values(d.tasks).filter((t) => t.date === date)
  const repeats = due.filter((s) => !existing.some((t) => t.seriesId === s.id)).map((s) => occurrence(s, date))
  const tpl = rec ? undefined : templateFor(d, date)
  // Never drop a template block on something you already scheduled here.
  const held = tasksOn(d.tasks, date).filter(occupies).map(spanOf)
  const made = [...(tpl ? tasksFromTemplate(tpl, date) : []).filter((t) => !held.some((h) => hits(h, spanOf({ start: t.start!, duration: t.duration })))), ...repeats]
  const record: DayRecord = {
    date, templateId: rec ? rec.templateId : (tpl?.id ?? null),
    seriesIds: [...(rec?.seriesIds ?? []), ...due.map((s) => s.id)],
    generated: [...(rec?.generated ?? []), ...made.map((t) => t.id)],
  }
  return {
    tasks: { ...d.tasks, ...Object.fromEntries(made.map((t) => [t.id, t])) },
    days: { ...d.days, [date]: record },
  }
}

/** Forget prepared future days you have not touched, so a changed template or series applies to them. */
export function releaseUntouchedDays(d: AppData, today: DateKey): Pick<AppData, 'tasks' | 'days'> {
  const tasks = { ...d.tasks }
  const days = { ...d.days }
  for (const rec of Object.values(d.days)) {
    if (rec.date <= today) continue
    const here = Object.values(d.tasks).filter((t) => t.date === rec.date)
    const untouched =
      here.length === rec.generated.length && here.every((t) => rec.generated.includes(t.id) && t.updatedAt === t.createdAt)
    if (!untouched) continue
    here.forEach((t) => delete tasks[t.id])
    delete days[rec.date]
  }
  return { tasks, days }
}
