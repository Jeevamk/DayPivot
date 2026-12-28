import { describe, expect, it } from 'vitest'
import { newTask, createInitialData } from '../../src/domain/seed'
import { prepareDay, releaseUntouchedDays } from '../../src/domain/recurrence'
import {
  freeSlots, hits, lanes, occupies, overlapIds, resolveByPriority, resolveByShift, resolveBySwap, spanOf, tasksOn, type Env,
} from '../../src/domain/scheduler'
import { replan } from '../../src/domain/replan'
import { dayStats, streak, unfinished } from '../../src/domain/analytics'
import { fromCSV, parseData, toCSV } from '../../src/domain/transfer'
import { sampleHistory } from '../../src/domain/sample'
import { timetableData } from '../fixtures/timetable'
import type { AppData, Plan, Slot, Task } from '../../src/domain/types'

const DAY = '2026-12-28' // a Monday
const at = (h: number, m = 0) => h * 60 + m
const env = (h: number, m = 0): Env => ({ today: DAY, nowMin: at(h, m), dayStart: at(9, 30), dayEnd: at(22) })
const setup = () => {
  const d = timetableData()
  return { ...d, ...prepareDay(d, DAY, DAY)! } as AppData
}
const by = (tasks: Record<string, Task>, title: string) => Object.values(tasks).find((t) => t.title === title && t.date === DAY)!

function apply(tasks: Record<string, Task>, p: Plan, moving?: Task, slot?: Slot) {
  const out = { ...tasks }
  if (moving && slot) out[moving.id] = { ...moving, ...slot }
  for (const c of p.changes) out[c.taskId] = { ...out[c.taskId], date: null, start: null, ...(c.to ?? {}) }
  for (const o of p.overflow) out[o.taskId] = { ...out[o.taskId], date: null, start: null }
  return out
}
const expectSound = (before: Record<string, Task>, after: Record<string, Task>) => {
  expect(overlapIds(tasksOn(after, DAY)).size).toBe(0)
  for (const t of Object.values(before)) {
    expect(after[t.id]).toBeDefined() // nothing lost
    if (t.locked || t.status === 'completed') expect(after[t.id]).toEqual(t)
  }
  for (const t of tasksOn(after, DAY)) expect(t.start % 15).toBe(0)
}

describe('starting data', () => {
  it('empty plans nothing', () => {
    const d = createInitialData('empty')
    expect(d.templates).toEqual([])
    expect(prepareDay(d, DAY, DAY)!.tasks).toEqual({})
  })
  it.each([['weekday', DAY], ['weekend', '2027-01-02']])('the example %s fits without overlaps and uses real categories', (_, date) => {
    const d = createInitialData('example')
    const day = tasksOn(prepareDay(d, date, DAY)!.tasks, date)
    expect(day.length).toBeGreaterThan(0)
    expect(overlapIds(day).size).toBe(0)
    for (const t of day) expect(d.categories.map((c) => c.id)).toContain(t.categoryId)
  })
  it('sample history works with no templates and other categories', () => {
    const d = { ...createInitialData('empty'), categories: [{ id: 'mine', name: 'Mine', color: 'red' as const }] }
    const s = sampleHistory(d, DAY)
    expect(s.sessions.length).toBeGreaterThan(0)
    expect(new Set(Object.values(s.tasks).map((t) => t.categoryId))).toEqual(new Set(['mine']))
  })
})

describe('fixture day', () => {
  it('is a full timetable', () => {
    const day = tasksOn(setup().tasks, DAY)
    expect(day).toHaveLength(12)
    expect([day[0].start, day.at(-1)!.start + day.at(-1)!.duration]).toEqual([at(9, 30), at(22)])
    expect(overlapIds(day).size).toBe(0)
  })
})

describe('3 PM interview', () => {
  const d = setup()
  const interview = newTask({ title: 'Interview', priority: 'urgent', locked: true, duration: 60 })
  const slot = { date: DAY, start: at(15), duration: 60 }
  it.each([['shift', resolveByShift], ['priority', resolveByPriority]] as const)('%s keeps every task and every lock', (_, fn) => {
    const r = fn(d.tasks, interview, slot, env(11))!
    expectSound(d.tasks, apply(d.tasks, r, interview, slot))
  })
  it('priority keeps MERN prep today and moves something less important', () => {
    const r = resolveByPriority(d.tasks, interview, slot, env(11))!
    const mern = by(d.tasks, 'MERN interview preparation')
    expect(r.changes.find((c) => c.taskId === mern.id)?.to?.date).toBe(DAY)
    for (const o of r.overflow) expect(['low', 'medium']).toContain(d.tasks[o.taskId].priority)
  })
  it('refuses to displace a locked block', () => {
    expect(resolveByShift(d.tasks, interview, { ...slot, start: at(13) }, env(11))).toBeNull()
    expect(resolveByPriority(d.tasks, interview, { ...slot, start: at(13) }, env(11))).toBeNull()
  })
  it('finds free slots only where there is room', () => {
    expect(freeSlots(d.tasks, interview, 60, [DAY], env(11))).toEqual([])
    const sql = by(d.tasks, 'SQL practice')
    const freed = { ...d.tasks, [sql.id]: { ...sql, status: 'skipped' as const } }
    expect(freeSlots(freed, interview, 60, [DAY], env(11))).toEqual([{ date: DAY, start: at(13, 45), duration: 60 }])
  })
})

describe('swap', () => {
  const d = setup()
  it('trades neighbours of different length without overlap', () => {
    const sql = by(d.tasks, 'SQL practice')
    const r = resolveBySwap(d.tasks, sql, { date: DAY, start: at(15), duration: 60 }, env(9))!
    expect(r.resized).toBe(false)
    expect(r.slot.start).toBe(at(15, 15))
    expect(r.changes[0].to!.start).toBe(at(13, 45))
    expectSound(d.tasks, apply(d.tasks, r, sql, r.slot))
  })
  it('trades slot lengths when a locked block sits between', () => {
    const psc = by(d.tasks, 'PSC preparation')
    const r = resolveBySwap(d.tasks, psc, { date: DAY, start: at(13, 45), duration: 120 }, env(9))!
    expect(r.resized).toBe(true)
    expectSound(d.tasks, apply(d.tasks, r, psc, r.slot))
  })
})

describe('replan', () => {
  const none = () => false
  const opts = { mode: 'keep' as const, includeBacklog: true, pinned: new Set<string>() }
  it('proposes nothing when the day already works', () => {
    expect(replan(setup().tasks, DAY, {}, none, env(9, 30), opts)).toEqual({ changes: [], overflow: [] })
  })
  for (const mode of ['keep', 'priority'] as const)
    for (const hour of [10, 13, 16, 19, 21])
      it(`${mode} at ${hour}:20 is sound, starts after now and keeps history`, () => {
        const d = setup()
        const first = by(d.tasks, 'Job applications')
        d.tasks[first.id] = { ...first, status: 'completed', outcome: 'full' }
        const b = newTask({ title: 'Due today', deadline: DAY, duration: 45 })
        d.tasks[b.id] = b
        const p = replan(d.tasks, DAY, {}, none, env(hour, 20), { ...opts, mode })
        for (const c of p.changes) expect(c.to!.start).toBeGreaterThanOrEqual(at(hour, 20))
        const after = apply(d.tasks, p)
        expect(after[first.id]).toEqual(d.tasks[first.id])
        expect(overlapIds(tasksOn(after, DAY)).size).toBe(0)
      })
  it('drops lower priorities first', () => {
    const d = setup()
    const p = replan(d.tasks, DAY, {}, (t) => t.categoryId === 'break', env(13), opts)
    const kept = p.changes.map((c) => d.tasks[c.taskId].title)
    expect(kept).toEqual(expect.arrayContaining(['Job applications', 'PSC preparation']))
    expect(p.overflow.map((o) => d.tasks[o.taskId].priority)).not.toContain('high')
  })
  it('leaves pinned tasks alone', () => {
    const d = setup()
    const t = by(d.tasks, 'Tournanode project')
    const p = replan(d.tasks, DAY, {}, none, env(13), { ...opts, pinned: new Set([t.id]) })
    expect([...p.changes, ...p.overflow].some((c) => c.taskId === t.id)).toBe(false)
  })
})

describe('days and templates', () => {
  it('never regenerates or invents past days', () => {
    const d = setup()
    expect(prepareDay(d, DAY, DAY)).toBeNull()
    expect(prepareDay(d, '2026-12-27', DAY)).toBeNull()
  })
  it('repeats a series only on its weekdays', () => {
    const d = createInitialData()
    d.assignment = { weekday: null, weekend: null }
    d.series.s = { id: 's', from: DAY, recurrence: { days: [1, 3] }, blueprint: { title: 'Gym', categoryId: 'personal', description: '', start: 600, duration: 30, estimate: 30, priority: 'low', locked: false, checklist: [] } }
    const n = (date: string) => Object.keys(prepareDay(d, date, DAY)!.tasks).length
    expect([n('2026-12-28'), n('2026-12-29'), n('2026-12-30')]).toEqual([1, 0, 1])
  })
  it('releases only untouched future days', () => {
    let d = setup()
    for (const k of ['2026-12-29', '2026-12-30']) d = { ...d, ...prepareDay(d, k, DAY)! }
    const t = tasksOn(d.tasks, '2026-12-30')[0]
    d.tasks[t.id] = { ...t, updatedAt: t.updatedAt + 1 }
    const r = releaseUntouchedDays(d, DAY)
    expect(Object.keys(r.days).sort()).toEqual([DAY, '2026-12-30'])
  })
})

describe('reports', () => {
  const now = new Date(2026, 11, 28, 14, 0).getTime()
  it('does not count passed time as completion', () => {
    const d = setup()
    expect(dayStats(d, DAY, now)).toMatchObject({ planned: 9, completed: 0, percent: 0 })
    expect(unfinished(d, now).map((t) => t.title)).toEqual(['Job applications', 'PSC preparation'])
  })
  it('counts partial work as half and tracks actual time separately', () => {
    const d = setup()
    const [a, b] = [by(d.tasks, 'Job applications'), by(d.tasks, 'SQL practice')]
    d.tasks[a.id] = { ...a, status: 'completed', outcome: 'full' }
    d.tasks[b.id] = { ...b, status: 'completed', outcome: 'partial' }
    d.sessions = [{ id: 'x', taskId: a.id, title: a.title, categoryId: a.categoryId, date: DAY, start: now - 50 * 60_000, end: now }]
    const s = dayStats(d, DAY, now)
    expect([s.percent, Math.round(s.actualMin)]).toEqual([17, 50])
    expect(streak(d, now)).toEqual({ current: 0, best: 0 })
  })
})

describe('import and export', () => {
  it('round-trips JSON and CSV', () => {
    const d = setup()
    expect(parseData(JSON.parse(JSON.stringify(d))).tasks).toEqual(d.tasks)
    const t = newTask({ title: 'Quotes, "commas"\nand lines', notes: 'n' })
    d.tasks[t.id] = t
    const back = fromCSV(toCSV(d), d.categories)
    expect(back.tasks).toHaveLength(13)
    expect(back.tasks.some((x) => x.title === t.title && x.date === null)).toBe(true)
  })
  it('rejects foreign files', () => expect(() => parseData({ hello: 1 })).toThrow())
})

it('lays overlapping blocks side by side', () => {
  const t = (start: number, duration: number) => newTask({ date: DAY, start, duration }) as never
  const l = [...lanes([t(600, 60), t(630, 60), t(700, 30)]).values()]
  expect(l).toEqual([{ lane: 0, of: 2 }, { lane: 1, of: 2 }, { lane: 0, of: 1 }])
  expect(hits(spanOf({ start: 0, duration: 15 }), spanOf({ start: 15, duration: 15 }))).toBe(false)
  expect(occupies(newTask({ status: 'skipped' }))).toBe(false)
})
