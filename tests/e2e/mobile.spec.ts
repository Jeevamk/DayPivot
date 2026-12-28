import { expect, test } from '@playwright/test'
import { at, block, find, open } from './helpers'

test('fits a phone, and tasks can be rescheduled without dragging', async ({ page }) => {
  await open(page)
  for (const v of ['Dashboard', 'Weekly planner', 'Backlog', 'Analytics', 'Settings', 'Daily planner']) {
    await page.getByRole('button', { name: v }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), v).toBeLessThanOrEqual(0)
  }
  await block(page, 'Tournanode project').tap()
  await page.locator('dialog[open]').getByRole('button', { name: 'Move to another time or day' }).tap()
  await page.locator('dialog[open]').getByLabel('Start').fill('22:00')
  await page.locator('dialog[open]').getByRole('button', { name: 'Move task' }).tap()
  expect((await find(page, 'Tournanode project'))!.start).toBe(at(22))
})

test('long-press drags on touch', async ({ page }) => {
  await open(page)
  await block(page, 'PSC revision').scrollIntoViewIfNeeded()
  const b = (await block(page, 'PSC revision').boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const [x, y] = [b.x + b.width / 2, b.y + 10]
  await send('touchStart', x, y)
  await page.clock.runFor(300)
  for (let i = 1; i <= 8; i++) await send('touchMove', x, y - i * 5)
  await send('touchEnd', x, y)
  await expect(page.locator('dialog[open]')).toContainText('PSC revision')
  await expect(page.locator('dialog[open]')).toContainText('That time is taken')
})
