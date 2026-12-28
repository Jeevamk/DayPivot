import { useEffect, useMemo, useRef } from 'react'
import { ChevronLeft, ChevronRight, PanelRight, Pause, Play, Plus, Redo2, RefreshCw, Undo2 } from 'lucide-react'
import { Button, cx, Dot, IconButton } from '../../components/ui'
import { dayStats } from '../../domain/analytics'
import { overlapIds } from '../../domain/scheduler'
import { newTask } from '../../domain/seed'
import { addDays, clamp, fmtClock, fmtDate, fmtDur, minutesOf, relDay, toKey, weekOf } from '../../domain/time'
import type { DateKey } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { useCategories, useDay, useReportData, useWorked } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'
import { useCurrent } from '../focus/FocusCard'
import { DayColumn, HourGutter, useRange } from './DayColumn'

export function HistoryButtons() {
  const undoLabel = useData((s) => s.undoStack.at(-1)?.label)
  const redoLabel = useData((s) => s.redoStack.at(-1)?.label)
  const { undo, redo } = useData.getState()
  return <div className="flex">
    <IconButton label={undoLabel ? `Undo: ${undoLabel}` : 'Undo'} disabled={!undoLabel} onClick={undo}><Undo2 size={16} /></IconButton>
    <IconButton label={redoLabel ? `Redo: ${redoLabel}` : 'Redo'} disabled={!redoLabel} onClick={redo}><Redo2 size={16} /></IconButton>
  </div>
}
export const PanelButton = () => <IconButton label="Open side panel" className="xl:hidden" onClick={() => useUI.setState({ panelOpen: true })}><PanelRight size={17} /></IconButton>
export const DateNav = ({ onStep, onToday, unit }: { onStep: (n: number) => void; onToday: () => void; unit: string }) => (
  <div className="flex items-center"><IconButton label={`Previous ${unit}`} onClick={() => onStep(-1)}><ChevronLeft size={17} /></IconButton>
    <Button size="sm" onClick={onToday}>Today</Button><IconButton label={`Next ${unit}`} onClick={() => onStep(1)}><ChevronRight size={17} /></IconButton></div>
)

/** The week above the calendar. Click to open a day, or drop a task on it. */
function DayStrip({ date, now }: { date: DateKey; now: number }) {
  const d = useReportData()
  const over = useUI((s) => (s.drag?.over === 'chip' ? s.drag.date : null))
  const today = toKey(new Date(now))
  return (
    <div className="grid shrink-0 grid-cols-7 gap-1 border-b border-line px-2 py-1.5 sm:px-3">
      {weekOf(date).map((k) => {
        const s = dayStats(d, k, now)
        return (
          <button key={k} type="button" data-drop-chip={k} aria-current={k === date ? 'date' : undefined} onClick={() => useUI.getState().setDate(k)}
            aria-label={`${fmtDate(k, { weekday: 'long', day: 'numeric', month: 'long' })}${s.tracked ? `, ${s.percent}% complete` : ''}`}
            className={cx('num rounded-md py-1 text-center text-[13px]', over === k ? 'bg-hover ring-2 ring-ink' : k === date ? 'bg-hover font-semibold' : 'text-ink-2 hover:bg-hover')}>
            <span className="max-sm:hidden">{fmtDate(k, { weekday: 'short' })} </span><span className="sm:hidden">{fmtDate(k, { weekday: 'narrow' })}<br /></span>
            <span className={cx(k === today && 'text-now')}>{fmtDate(k, { day: 'numeric' })}</span>
            <span aria-hidden className="mx-auto mt-0.5 block h-[3px] w-8 max-w-[70%] overflow-hidden rounded-full bg-line"><span className="block h-full bg-good" style={{ width: `${s.percent}%` }} /></span>
          </button>
        )
      })}
    </div>
  )
}

/** On small screens the side panel is tucked away, so the timer gets its own bar. */
function MobileNow() {
  const now = useNow(1000)
  const { current, running } = useCurrent(now)
  const worked = useWorked(current?.id, now)
  const cats = useCategories()
  if (!current) return null
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-line bg-bg px-3 py-1.5 xl:hidden">
      <Dot color={cats.get(current.categoryId).color} />
      <button type="button" className="min-w-0 flex-1 truncate text-left font-medium" onClick={() => useUI.getState().open({ kind: 'focus' })}>{current.title}</button>
      <span className="num text-[13px] text-ink-2">{fmtClock(worked)} / {fmtDur(current.duration)}</span>
      <Button size="sm" variant="primary" onClick={() => (running ? useData.getState().pauseTimer() : useData.getState().startTimer(current.id))}>
        {running ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}{running ? 'Pause' : current.status === 'in_progress' ? 'Resume' : 'Start'}
      </Button>
    </div>
  )
}

const PX = 20 / 15

export function PlannerView() {
  const now = useNow()
  const today = toKey(new Date(now))
  const date = useUI((s) => s.date)
  const setDate = useUI((s) => s.setDate)
  const open = useUI((s) => s.open)
  const dates = useMemo(() => [date], [date])
  const range = useRange(dates)
  const day = useDay(date)
  const clash = overlapIds(day).size
  const scroller = useRef<HTMLDivElement>(null)
  const prepared = useData((s) => !!s.days[date])
  useEffect(() => { useData.getState().ensureDay(date) }, [date, prepared])
  useEffect(() => {
    // Open on the current hour; leave the scroll position alone after that.
    if (date === toKey(new Date())) scroller.current?.scrollTo({ top: Math.max(0, (minutesOf(Date.now()) - range.from) * PX - 160) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date])

  const add = () => {
    const base = date < today ? today : date
    const start = base === today ? clamp(Math.ceil(minutesOf(now) / 15) * 15, range.from, 1425) : range.from
    open({ kind: 'task', isNew: true, task: newTask({ date: base, start, duration: Math.min(60, 1440 - start), categoryId: useData.getState().categories[0].id }) })
  }
  return (
    <div className="flex h-full min-w-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3 py-2 sm:px-4">
        <h1 className="mr-auto text-base font-semibold sm:text-lg">{relDay(date, today)}{[-1, 0, 1].some((n) => addDays(today, n) === date) && <span className="ml-2 font-normal text-ink-2">{fmtDate(date)}</span>}</h1>
        <DateNav unit="day" onStep={(n) => setDate(addDays(date, n))} onToday={() => setDate(today)} />
        <HistoryButtons />
        <Button disabled={date < today} onClick={() => open({ kind: 'replan', date })}><RefreshCw size={14} aria-hidden />Replan my day</Button>
        <Button variant="primary" onClick={add} className="max-sm:hidden"><Plus size={15} aria-hidden />Add task</Button>
        <PanelButton />
      </header>
      <MobileNow />
      <DayStrip date={date} now={now} />
      {clash > 0 && date >= today && (
        <div className="flex shrink-0 items-center justify-between gap-3 bg-warn-bg px-4 py-1.5 text-warn-ink"><span>{clash} tasks overlap on this day.</span><button type="button" className="font-medium underline underline-offset-2" onClick={() => open({ kind: 'replan', date })}>Resolve</button></div>
      )}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-scroller>
        <div className="flex bg-surface pt-2 pb-20 sm:pb-6">
          <HourGutter range={range} px={PX} now={date === today ? now : undefined} />
          <div className="min-w-0 flex-1 border-l border-line"><DayColumn date={date} range={range} px={PX} now={now} /></div>
        </div>
        {day.length === 0 && <p className="px-4 pb-8 text-center text-ink-3">{date < today ? 'Nothing was recorded on this day.' : 'An empty day. Click the calendar to add a task.'}</p>}
      </div>
      <button type="button" aria-label="Add task" onClick={add} className="fixed right-4 bottom-18 z-20 flex size-13 items-center justify-center rounded-full bg-primary text-on-primary shadow-md sm:hidden"><Plus size={22} /></button>
    </div>
  )
}
