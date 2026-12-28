import { expect, test } from '@playwright/test'
import { at, block, DATE, dragTo, expectNoOverlap, find, open, openNew, pointFor, saved, savedDay } from './helpers'
import { timetableData } from '../fixtures/timetable'

const dialog = (page: import('@playwright/test').Page) => page.locator('dialog[open]')
const errors: string[] = []
test.beforeEach(({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
})
test.afterEach(() => expect(errors).toEqual([]))

test('starts with the saved timetable and a live time line', async ({ page }) => {
  await open(page)
  await expect(page.locator('[data-drop-day] [data-task]')).toHaveCount(12)
  const y = async () => (await page.locator('[data-now]').boundingBox())!.y
  const before = await y()
  await page.clock.runFor(30 * 60_000)
  expect(Math.round((await y()) - before)).toBe(40) // 30 min at 20px per 15
})

test('drag to a free time, snap to 15 minutes, undo, and survive a reload', async ({ page }) => {
  await open(page)
  await block(page, 'SQL practice').click()
  await dialog(page).getByLabel('Status').selectOption('skipped')
  await dialog(page).getByRole('button', { name: 'Save' }).click()
  await dragTo(page, 'Job follow-ups', at(13, 50)) // 13:50 snaps to 13:45
  expect((await find(page, 'Job follow-ups'))!.start).toBe(at(13, 45))
  await page.reload()
  await expect(block(page, 'Job follow-ups')).toBeVisible()
  expect((await find(page, 'Job follow-ups'))!.start).toBe(at(13, 45))
  await dragTo(page, 'Job follow-ups', at(14, 15))
  expect((await find(page, 'Job follow-ups'))!.start).toBe(at(14, 15))
  await page.getByRole('button', { name: /^Undo:/ }).click()
  expect((await find(page, 'Job follow-ups'))!.start).toBe(at(13, 45))
  await page.getByRole('button', { name: /^Redo:/ }).click()
  expect((await find(page, 'Job follow-ups'))!.start).toBe(at(14, 15))
})

test('dropping on another task offers a swap and previews it', async ({ page }) => {
  await open(page)
  await dragTo(page, 'SQL practice', at(15))
  await expect(dialog(page)).toContainText('That time is taken')
  expect((await find(page, 'SQL practice'))!.start).toBe(at(13, 45)) // nothing moved yet
  await dialog(page).getByRole('radio', { name: /Swap/ }).click()
  await expect(dialog(page).locator('[data-preview]')).toContainText('MERN interview preparation')
  await dialog(page).getByRole('button', { name: 'Apply changes' }).click()
  expect((await find(page, 'MERN interview preparation'))!.start).toBe(at(13, 45))
  expect((await find(page, 'SQL practice'))!.start).toBe(at(15, 15))
  await expectNoOverlap(page)
  await page.keyboard.press('Control+z')
  expect((await find(page, 'SQL practice'))!.start).toBe(at(13, 45))
})

test('cancelling an overlap leaves everything alone', async ({ page }) => {
  await open(page)
  const before = await savedDay(page)
  await dragTo(page, 'Tournanode project', at(15))
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  expect(await savedDay(page)).toEqual(before)
})

test('interview at 3 PM: study tasks move, nothing is lost', async ({ page }) => {
  await open(page)
  const ids = Object.keys((await saved(page)).tasks)
  await page.getByRole('button', { name: 'Add task' }).first().click()
  await dialog(page).getByLabel('Title').fill('Interview with Acme')
  await dialog(page).getByLabel('Priority').selectOption('urgent')
  await dialog(page).getByLabel('Start').fill('15:00')
  await dialog(page).getByLabel(/^End/).fill('16:00')
  await dialog(page).getByLabel(/Lock this time/).check()
  await dialog(page).getByRole('button', { name: 'Add task' }).click()
  await expect(dialog(page)).toContainText('overlaps MERN interview preparation')
  await dialog(page).getByRole('button', { name: 'Apply changes' }).click()
  expect((await find(page, 'Interview with Acme'))!.start).toBe(at(15))
  const mern = (await find(page, 'MERN interview preparation'))!
  expect(mern.start).toBeGreaterThanOrEqual(at(11))
  expect(Object.keys((await saved(page)).tasks)).toEqual(expect.arrayContaining(ids))
  await expectNoOverlap(page)
  for (const t of ['Lunch and rest', 'Tea break', 'Dinner and rest']) expect((await find(page, t))!.locked).toBe(true)
})

test('locked blocks cannot be dragged or displaced', async ({ page }) => {
  await open(page)
  await dragTo(page, 'Lunch and rest', at(17))
  expect((await find(page, 'Lunch and rest'))!.start).toBe(at(12, 45))
  await page.keyboard.press('Escape')
  await dragTo(page, 'Exercise and personal time', at(13))
  await expect(dialog(page)).toContainText('“Lunch and rest” is locked')
  await expect(dialog(page).getByRole('radio', { name: /Shift later/ })).toBeDisabled()
  await dialog(page).getByRole('button', { name: 'Unlock it' }).click()
  await expect(dialog(page).getByRole('radio', { name: /Shift later/ })).toBeEnabled()
})

test('resize by the bottom edge, with overlap handling', async ({ page }) => {
  await open(page)
  const edge = async (title: string) => { const b = (await block(page, title).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height - 1 } }
  let p = await edge('Tournanode project')
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x, p.y - 41, { steps: 5 }); await page.mouse.up()
  expect((await find(page, 'Tournanode project'))!.duration).toBe(60)
  p = await edge('SQL practice')
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x, p.y + 41, { steps: 5 }); await page.mouse.up()
  await expect(dialog(page)).toContainText('That time is taken')
  await dialog(page).getByRole('radio', { name: /Shift later/ }).click()
  await dialog(page).getByRole('button', { name: 'Apply changes' }).click()
  expect((await find(page, 'SQL practice'))!.duration).toBe(90)
  await expectNoOverlap(page)
})

test('create, duplicate, edit, delete; backlog in and out by dragging', async ({ page }) => {
  await open(page)
  await page.getByLabel('New task title').fill('Read Redis docs')
  await page.getByLabel('New task title').press('Enter')
  expect((await find(page, 'Read Redis docs', null))!.start).toBeNull()
  // Off the calendar, into the backlog
  const f = (await block(page, 'Exercise and personal time').boundingBox())!
  await page.mouse.move(f.x + 200, f.y + 10); await page.mouse.down(); await page.mouse.move(f.x + 220, f.y + 20, { steps: 3 })
  const tray = (await page.locator('[data-drop-backlog]').boundingBox())!
  await page.mouse.move(tray.x + 40, tray.y + 20, { steps: 8 }); await page.mouse.up()
  expect(await find(page, 'Exercise and personal time', null)).toBeTruthy()
  // Out of the backlog, into the gap it left
  const item = (await page.locator('[data-drop-backlog] [data-task="Read Redis docs"]').boundingBox())!
  await page.mouse.move(item.x + 60, item.y + 12); await page.mouse.down(); await page.mouse.move(item.x + 40, item.y + 20, { steps: 3 })
  const to = await pointFor(page, at(17, 45))
  await page.mouse.move(to.x, to.y + 12, { steps: 8 }); await page.mouse.up()
  await expect(dialog(page)).toContainText('That time is taken') // 60 min into a 45 min gap
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  await page.locator('[data-drop-backlog] [data-task="Read Redis docs"] button').first().click()
  await dialog(page).getByLabel(/Estimated/).fill('45')
  await dialog(page).getByRole('button', { name: 'Save' }).click()
  await page.locator('[data-drop-backlog]').getByRole('button', { name: 'Schedule Read Redis docs' }).click()
  await dialog(page).getByRole('button', { name: /5:45/ }).click()
  expect(await find(page, 'Read Redis docs')).toMatchObject({ start: at(17, 45), duration: 45 })
  await block(page, 'Read Redis docs').click()
  await dialog(page).getByRole('button', { name: 'Duplicate task' }).click()
  expect(await find(page, 'Read Redis docs (copy)', null)).toBeTruthy()
  await block(page, 'Read Redis docs').click()
  await dialog(page).getByRole('button', { name: 'Delete task' }).click()
  await expect(block(page, 'Read Redis docs')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click()
  await expect(block(page, 'Read Redis docs')).toHaveCount(1)
})

test('drag to another date from the day strip', async ({ page }) => {
  await open(page)
  const b = (await block(page, 'PSC revision').boundingBox())!
  await page.mouse.move(b.x + 200, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y - 10, { steps: 3 })
  const chip = (await page.locator('[data-drop-chip="2026-12-30"]').boundingBox())!
  await page.mouse.move(chip.x + 20, chip.y + 10, { steps: 8 }); await page.mouse.up()
  await expect(dialog(page)).toContainText('Wed') // that evening is full too
  await dialog(page).getByRole('button', { name: 'Apply changes' }).click()
  expect((await saved(page)).tasks[(await find(page, 'PSC revision', '2026-12-30'))!.id]).toBeTruthy()
  await expectNoOverlap(page, '2026-12-30')
})

test('timer records actual time, survives reload, and time passing completes nothing', async ({ page }) => {
  await open(page)
  await block(page, 'PSC preparation').getByRole('button', { name: /^Start/ }).click()
  await page.clock.runFor(10 * 60_000)
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await page.clock.runFor(5 * 60_000)
  await page.locator('[data-current]').getByRole('button', { name: 'Resume' }).click()
  await page.clock.runFor(5 * 60_000)
  await page.reload()
  await expect(page.locator('[data-current]')).toContainText('Focusing on')
  await page.locator('[data-current]').getByRole('button', { name: 'Done' }).click()
  const s = await saved(page)
  const mins = s.sessions.reduce((n, x) => n + x.end - x.start, 0) / 60_000
  expect(mins).toBeGreaterThan(14.9); expect(mins).toBeLessThan(15.5)
  expect((await find(page, 'PSC preparation'))!).toMatchObject({ status: 'completed', duration: 120 })
  await expect(page.locator('[data-progress]')).toHaveText('11%')
  await page.clock.fastForward(8 * 3_600_000)
  expect(Object.values((await saved(page)).tasks).filter((t) => t.status === 'completed')).toHaveLength(1)
  await expect(page.getByLabel('Unfinished tasks')).toContainText('Job applications')
})

test('replan previews, respects history and locks, applies and undoes as one step', async ({ page }) => {
  await open(page, '16:20')
  await block(page, 'Job applications').getByRole('button', { name: /completed/ }).click()
  const before = await savedDay(page)
  await page.getByRole('button', { name: 'Replan my day' }).click()
  await expect(dialog(page).locator('[data-preview]')).toContainText('PSC preparation')
  expect(await savedDay(page)).toEqual(before)
  await dialog(page).getByRole('button', { name: /^Apply/ }).click()
  await expectNoOverlap(page)
  const after = await saved(page)
  for (const t of Object.values(before)) {
    expect(after.tasks[t.id]).toBeTruthy()
    if (t.locked || t.status === 'completed') expect(after.tasks[t.id]).toEqual(t)
  }
  expect((await find(page, 'PSC preparation'))!.start).toBeGreaterThanOrEqual(at(16, 30))
  await page.keyboard.press('Control+z')
  expect(await savedDay(page)).toEqual(before)
})

test('keyboard: pick up, move, drop', async ({ page }) => {
  await open(page)
  await block(page, 'Tournanode project').getByRole('button', { name: /completed/ }).focus()
  await block(page, 'Job follow-ups').focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Escape')
  expect((await find(page, 'Job follow-ups'))!.start).toBe(at(21))
  await page.keyboard.press('Space')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  expect((await find(page, 'Job follow-ups'))!.start).toBe(at(22)) // past the end of the planned day is allowed by hand
})

test('a new day comes from the template and yesterday keeps its record', async ({ page }) => {
  await open(page, '21:50')
  await block(page, 'Job applications').getByRole('button', { name: /completed/ }).click()
  await page.clock.fastForward(12 * 3_600_000)
  await expect(page.locator('[data-drop-day="2026-12-29"] [data-task]')).toHaveCount(12)
  await page.getByLabel('Unfinished tasks').getByRole('button', { name: 'Move', exact: true }).first().click()
  await dialog(page).getByRole('button', { name: 'Move to backlog' }).click()
  const all = Object.values((await saved(page)).tasks)
  const old = all.filter((t) => t.date === DATE)
  expect(old).toHaveLength(12)
  expect(old.filter((t) => t.status === 'completed')).toHaveLength(1)
  expect(old.filter((t) => t.status === 'rescheduled')).toHaveLength(1)
  expect(all.filter((t) => t.date === null)).toHaveLength(1)
})

test('repeating task appears on later days', async ({ page }) => {
  await open(page)
  await block(page, 'PSC revision').click()
  await dialog(page).getByLabel('Title').fill('PSC mock test')
  await dialog(page).getByLabel('Repeat').selectOption('weekdays')
  await dialog(page).getByRole('button', { name: 'Save' }).click()
  for (const k of ['2026-12-29', '2027-01-02']) {
    await page.evaluate(() => scrollTo(0, 0))
    if (k.startsWith('2027')) await page.locator(`[data-drop-chip="${k}"]`).click()
    else await page.getByRole('button', { name: 'Next day' }).click()
    await expect(page.locator(`[data-drop-day="${k}"] [data-task="PSC mock test"]`)).toHaveCount(k.startsWith('2027') ? 0 : 1)
  }
})

test('every view, both themes, export and import', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Add two weeks of sample history' }).click()
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON' }).click()
  const path = await (await dl).path()
  const count = Object.keys((await saved(page)).tasks).length
  await page.getByRole('button', { name: 'Remove sample history' }).click()
  await page.getByLabel('Import file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: (await import('node:fs')).readFileSync(path!) })
  await dialog(page).getByRole('button', { name: 'Replace everything' }).click()
  expect(Object.keys((await saved(page)).tasks)).toHaveLength(count)
  await page.getByLabel('Import file').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('title,date,start,end\nFrom CSV,,,\n') })
  expect(await find(page, 'From CSV', null)).toBeTruthy()
  await page.getByLabel('Import file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('nope') })
  await expect(page.getByText('That file is not valid JSON.')).toBeVisible()
  for (const v of ['Dashboard', 'Weekly planner', 'Backlog', 'Analytics', 'Daily planner']) await page.getByRole('button', { name: v, exact: true }).click()
  await page.getByRole('button', { name: 'Use dark theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark')
})

test('drag between days in the weekly planner', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Weekly planner' }).click()
  await page.locator(`[data-drop-day="2026-12-30"] [data-task="SQL practice"]`).click()
  await dialog(page).getByRole('button', { name: 'Delete task' }).click()
  const b = (await page.locator(`[data-drop-day="${DATE}"] [data-task="SQL practice"]`).boundingBox())!
  await page.mouse.move(b.x + 40, b.y + 8); await page.mouse.down(); await page.mouse.move(b.x + 50, b.y + 14, { steps: 3 })
  const to = await pointFor(page, at(13, 45), '2026-12-30')
  await page.mouse.move(to.x, to.y + 8, { steps: 8 }); await page.mouse.up()
  expect((await find(page, 'SQL practice', '2026-12-30'))!.start).toBe(at(13, 45))
})

test('start reminder fires in the app', async ({ page }) => {
  await open(page, '13:44')
  await page.clock.runFor(70_000)
  await expect(page.locator('[data-toast]', { hasText: 'Starting now: SQL practice' })).toBeVisible()
})

test('dragging near the edge scrolls the calendar and still lands correctly', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 620 })
  await open(page)
  await page.locator('[data-scroller]').first().evaluate((el) => el.scrollTo(0, 9999))
  const b = (await block(page, 'Job follow-ups').boundingBox())!
  await page.mouse.move(b.x + 200, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y - 10, { steps: 3 })
  const box = (await page.locator('[data-scroller]').first().boundingBox())!
  await page.mouse.move(b.x + 200, box.y + 20, { steps: 6 })
  for (let i = 0; i < 80; i++) { await page.clock.runFor(16); await page.waitForTimeout(5) }
  const ghost = (await page.locator('[data-ghost]').innerText()).trim()
  await page.mouse.up()
  expect(await page.locator('[data-scroller]').first().evaluate((el) => el.scrollTop)).toBeLessThan(400)
  await expect(dialog(page)).toContainText(ghost)
})

test('first visit: starting empty stores nothing until chosen, then stays chosen', async ({ page }) => {
  await openNew(page)
  await expect(page.getByRole('heading', { name: 'Welcome to DayPivot' })).toBeVisible()
  expect(await saved(page)).toBeNull()
  await page.getByRole('button', { name: /Start empty/ }).click()
  await expect(page.locator('[data-drop-day]').first()).toBeVisible()
  await expect(page.locator('[data-drop-day] [data-task]')).toHaveCount(0)
  await page.getByLabel('New task title').fill('My own task')
  await page.getByLabel('New task title').press('Enter')
  await page.reload()
  await expect(page.locator('[data-drop-backlog] [data-task="My own task"]')).toBeVisible()
})

test('first visit: the example timetable fills the day', async ({ page }) => {
  await openNew(page)
  await page.getByRole('button', { name: /Use an example timetable/ }).click()
  await expect(block(page, 'Focused work')).toBeVisible()
  await expectNoOverlap(page)
})

test('a plan saved under the old name still opens, without setup', async ({ page }) => {
  await page.addInitScript((json) => localStorage.setItem('dayflow:data:v1', json), JSON.stringify(timetableData()))
  await openNew(page)
  await expect(block(page, 'SQL practice')).toBeVisible()
  expect(await find(page, 'SQL practice')).toBeTruthy()
})
