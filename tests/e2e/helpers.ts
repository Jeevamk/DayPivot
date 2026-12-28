import { expect, type Page } from '@playwright/test'
import { timetableData } from '../fixtures/timetable'

export const DATE = '2026-12-28' // Monday
type T = { id: string; title: string; date: string | null; start: number | null; duration: number; status: string; outcome: string | null; locked: boolean; rescheduledTo: string | null }
export interface Saved { tasks: Record<string, T>; sessions: { taskId: string; start: number; end: number }[] }

export async function openNew(page: Page, time = '11:00') {
  await page.clock.install({ time: new Date(`${DATE}T${time}:00+05:30`) })
  await page.goto('/')
}
/** Open as someone who already has a timetable. Reloads keep whatever was saved since. */
export async function open(page: Page, time?: string) {
  await page.addInitScript((json) => {
    if (!localStorage.getItem('daypivot:data:v1')) localStorage.setItem('daypivot:data:v1', json)
  }, JSON.stringify(timetableData()))
  await openNew(page, time)
  await expect(page.locator('[data-drop-day]').first()).toBeVisible()
}
export const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daypivot:data:v1')!)) as Promise<Saved>
export const find = async (page: Page, title: string, date: string | null = DATE) =>
  Object.values((await saved(page)).tasks).find((t) => t.title === title && t.date === date)
export const block = (page: Page, title: string) => page.locator(`[data-drop-day] [data-task="${title}"]`)
export const at = (h: number, m = 0) => h * 60 + m

/** Viewport point for a time on a day column. */
export async function pointFor(page: Page, minutes: number, date = DATE) {
  const col = page.locator(`[data-drop-day="${date}"]`)
  return col.evaluate((el: HTMLElement, m) => {
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + (m - Number(el.dataset.from)) * Number(el.dataset.px) }
  }, minutes)
}
/** Drag with the real mouse, holding the block near its top edge. */
export async function dragTo(page: Page, title: string, minutes: number, date = DATE) {
  const box = (await block(page, title).boundingBox())!
  const from = { x: box.x + box.width / 2, y: box.y + 8 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, from.y + 12, { steps: 3 })
  const to = await pointFor(page, minutes, date)
  await page.mouse.move(to.x, to.y + 8, { steps: 8 })
  await page.mouse.up()
}
/** No two live tasks share time on the day. */
export async function expectNoOverlap(page: Page, date = DATE) {
  const day = Object.values((await saved(page)).tasks).filter((t) => t.date === date && !['skipped', 'rescheduled'].includes(t.status)).sort((a, b) => a.start! - b.start!)
  day.forEach((t, i) => i && expect(day[i - 1].start! + day[i - 1].duration, `${day[i - 1].title} / ${t.title}`).toBeLessThanOrEqual(t.start!))
}
/** Today's tasks. Opening a preview may prepare tomorrow from its template, which is expected. */
export const savedDay = async (page: Page) => Object.fromEntries(Object.entries((await saved(page)).tasks).filter(([, t]) => t.date === DATE))
