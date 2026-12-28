import { useMemo, type MouseEvent } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { colorVar, cx } from '../../components/ui'
import { isOpen, lanes, overlapIds } from '../../domain/scheduler'
import { newTask } from '../../domain/seed'
import { clamp, fmtRange, minutesOf, STEP, toKey } from '../../domain/time'
import type { DateKey, Minutes } from '../../domain/types'
import { useCategories, useDay } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'
import { TaskBlock } from './TaskBlock'

export interface Range { from: Minutes; to: Minutes }

/** Hours shown: your day, stretched to include anything scheduled outside it. */
export function useRange(dates: DateKey[]): Range {
  const tasks = useData((s) => s.tasks)
  const { dayStart, dayEnd } = useData((s) => s.settings)
  return useMemo(() => {
    let from = dayStart
    let to = dayEnd
    for (const t of Object.values(tasks))
      if (t.date && t.start !== null && dates.includes(t.date)) {
        from = Math.min(from, Math.floor(t.start / 30) * 30)
        to = Math.max(to, Math.ceil((t.start + t.duration) / 30) * 30)
      }
    return { from, to }
  }, [tasks, dayStart, dayEnd, dates])
}

export function DayColumn({ date, range, px, now, compact }: { date: DateKey; range: Range; px: number; now: number; compact?: boolean }) {
  const day = useDay(date)
  const cats = useCategories()
  const timerId = useData((s) => s.timer?.taskId)
  const ghost = useUI((s) => (s.drag?.date === date && s.drag.start !== null && s.drag.over === 'day' ? s.drag : null))
  const ghostTask = useData((s) => (ghost ? s.tasks[ghost.taskId] : undefined))
  const { setNodeRef } = useDroppable({ id: `day:${date}` })
  const layout = useMemo(() => lanes(day), [day])
  const clash = useMemo(() => overlapIds(day), [day])
  const today = toKey(new Date(now))
  const m = minutesOf(now)
  const y = (t: Minutes) => (t - range.from) * px

  const create = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || date < today) return
    const top = e.currentTarget.getBoundingClientRect().top
    const start = clamp(Math.floor(((e.clientY - top) / px + range.from) / STEP) * STEP, range.from, range.to - STEP)
    const next = day.find((t) => t.start > start)
    const duration = clamp((next?.start ?? range.to) - start, STEP, 60)
    useUI.getState().open({ kind: 'task', isNew: true, task: newTask({ date, start, duration, categoryId: useData.getState().categories[0].id }) })
  }
  const hours = Array.from({ length: Math.floor((range.to - range.from) / 30) + 1 }, (_, i) => range.from + i * 30)

  return (
    <div
      ref={setNodeRef} data-drop-day={date} data-px={px} data-from={range.from} onClick={create}
      className={cx('relative min-w-0', date < today ? 'bg-bg' : 'bg-surface')} style={{ height: (range.to - range.from) * px }}
    >
      {hours.map((t) => (
        <div key={t} aria-hidden className={cx('pointer-events-none absolute inset-x-0 border-t', t % 60 === 0 ? 'border-line' : 'border-line/45')} style={{ top: y(t) }} />
      ))}
      <div className={cx('pointer-events-none absolute inset-y-0 *:pointer-events-auto', compact ? 'inset-x-0.5' : 'right-2 left-1.5')}>
        {day.map((t) => (
          <TaskBlock
            key={t.id} task={t} category={cats.get(t.categoryId)} px={px} compact={compact}
            top={y(t.start) + 1} height={t.duration * px} lane={layout.get(t.id)!}
            running={timerId === t.id} overlap={clash.has(t.id)}
            current={date === today && isOpen(t) && (timerId ? timerId === t.id : t.start <= m && m < t.start + t.duration)}
            late={isOpen(t) && timerId !== t.id && !cats.get(t.categoryId).isBreak && (date < today || (date === today && t.start + t.duration <= m))}
          />
        ))}
        {ghost && ghostTask && (
          <div data-ghost className="absolute inset-x-0 z-10 rounded-md border-2 border-dashed border-(--c) bg-surface/70 px-2 text-right text-xs font-medium"
            style={{ ...colorVar(cats.get(ghostTask.categoryId).color), top: y(ghost.start!) + 1, height: ghost.duration * px - 2 }}>
            <span className="num">{fmtRange(ghost.start!, ghost.duration)}</span>
          </div>
        )}
      </div>
      {date === today && m >= range.from && m <= range.to && (
        <div data-now aria-hidden className="pointer-events-none absolute inset-x-0 z-[5]" style={{ top: y(m) }}>
          <div className="h-[1.5px] bg-now" /><div className="absolute -top-[3px] -left-[3px] size-[7px] rounded-full bg-now" />
        </div>
      )}
    </div>
  )
}

export function HourGutter({ range, px, now }: { range: Range; px: number; now?: number }) {
  const first = Math.ceil(range.from / 60) * 60
  const marks = Array.from({ length: Math.floor((range.to - first) / 60) + 1 }, (_, i) => first + i * 60)
  const m = now === undefined ? null : minutesOf(now)
  const all = range.from % 60 ? [range.from, ...marks] : marks
  const show = m !== null && m >= range.from && m <= range.to
  const label = (t: number) => {
    const h = Math.floor(t / 60) % 24
    return `${h % 12 || 12}${t % 60 ? `:${String(Math.floor(t % 60)).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
  }
  return (
    <div aria-hidden className="num relative w-15 shrink-0 text-right text-[11px] whitespace-nowrap text-ink-3" style={{ height: (range.to - range.from) * px }}>
      {all.map((t) => !(show && Math.abs(t - m!) < 14 / px) && (
        <span key={t} className="absolute right-2 -translate-y-1/2" style={{ top: (t - range.from) * px + (t === range.from ? 7 : t === range.to ? -7 : 0) }}>{label(t)}</span>
      ))}
      {show && <span className="absolute right-1.5 -translate-y-1/2 font-semibold text-now" style={{ top: (m! - range.from) * px }}>{label(m!)}</span>}
    </div>
  )
}
