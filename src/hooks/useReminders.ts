import { useEffect, useRef } from 'react'
import { tasksOn } from '../domain/scheduler'
import { fmtTime, minutesOf, toKey } from '../domain/time'
import { useData } from '../store/useData'
import { useUI } from '../store/useUI'

const GRACE = 2 // minutes: still remind if the tab was asleep for a moment

/** In-app reminders, plus desktop notifications when you allow them. */
export function useReminders(now: number) {
  const fired = useRef(new Set<string>())
  useEffect(() => {
    const d = useData.getState()
    const r = d.settings.reminders
    const m = minutesOf(now)
    const today = toKey(new Date(now))
    const send = (key: string, text: string, startId?: string) => {
      if (fired.current.has(key)) return
      fired.current.add(key)
      useUI.getState().toast(text, {
        tone: 'reminder',
        action: startId ? { label: 'Start', run: () => useData.getState().startTimer(startId) } : undefined,
      })
      if (r.desktop && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification('DayPivot', { body: text, tag: key }) } catch { /* unsupported here */ }
      }
    }
    const breaks = new Set(d.categories.filter((c) => c.isBreak).map((c) => c.id))
    for (const t of tasksOn(d.tasks, today)) {
      if (t.status !== 'pending') continue
      const isBreak = breaks.has(t.categoryId)
      const key = `${t.id}:${t.start}`
      if (m >= t.start && m < t.start + GRACE) {
        if (isBreak && r.breaks) send(`${key}:start`, `Time for a break: ${t.title}`)
        if (!isBreak && r.taskStart) send(`${key}:start`, `Starting now: ${t.title}`, t.id)
      }
      const lead = t.start - r.upcomingLead
      if (!isBreak && r.upcoming && m >= lead && m < Math.min(lead + GRACE, t.start))
        send(`${key}:soon`, `${t.title} starts at ${fmtTime(t.start)}`)
    }
    if (r.focusBreak && d.timer) {
      const n = Math.floor((now - d.timer.startedAt) / 60_000 / r.focusBreakEvery)
      if (n > 0) send(`${d.timer.startedAt}:${n}`, `You have been focused for ${n * r.focusBreakEvery} minutes. Take a short break.`)
    }
  }, [now])
}
