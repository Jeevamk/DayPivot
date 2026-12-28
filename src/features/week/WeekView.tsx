import { useEffect, useMemo } from 'react'
import { cx } from '../../components/ui'
import { dayStats } from '../../domain/analytics'
import { addDays, fmtDate, toKey, weekOf } from '../../domain/time'
import { useNow } from '../../hooks/useNow'
import { useReportData } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'
import { DayColumn, HourGutter, useRange } from '../planner/DayColumn'
import { DateNav, HistoryButtons, PanelButton } from '../planner/PlannerView'

const PX = 14 / 15

export function WeekView() {
  const now = useNow()
  const today = toKey(new Date(now))
  const date = useUI((s) => s.date)
  const { setDate, setView } = useUI.getState()
  const d = useReportData()
  const dates = useMemo(() => weekOf(date), [date])
  const range = useRange(dates)
  const days = useData((s) => s.days)
  useEffect(() => { dates.forEach((k) => useData.getState().ensureDay(k)) }, [dates, days])
  return (
    <div className="flex h-full min-w-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3 py-2 sm:px-4">
        <h1 className="mr-auto text-base font-semibold sm:text-lg">{fmtDate(dates[0], { day: 'numeric', month: 'short' })} – {fmtDate(dates[6], { day: 'numeric', month: 'short', year: 'numeric' })}</h1>
        <DateNav unit="week" onStep={(n) => setDate(addDays(date, n * 7))} onToday={() => setDate(today)} />
        <HistoryButtons /><PanelButton />
      </header>
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain pb-16 sm:pb-0" data-scroller>
        <div className="min-w-[860px]">
          <div className="sticky top-0 z-10 flex border-b border-line bg-surface">
            <div className="w-15 shrink-0" />
            {dates.map((k) => {
              const s = dayStats(d, k, now)
              return (
                <button key={k} type="button" onClick={() => { setDate(k); setView('planner') }} aria-label={`Open ${fmtDate(k)}`} className="num min-w-0 flex-1 border-l border-line px-2 py-1.5 text-left hover:bg-hover">
                  <span className={cx('font-semibold', k === today && 'text-now')}>{fmtDate(k, { weekday: 'short', day: 'numeric' })}</span>
                  <span className="block text-xs text-ink-2">{s.planned ? `${s.completed} of ${s.planned} done` : 'No plan'}</span>
                </button>
              )
            })}
          </div>
          <div className="flex bg-surface py-2">
            <HourGutter range={range} px={PX} now={dates.includes(today) ? now : undefined} />
            {dates.map((k) => <div key={k} className="min-w-0 flex-1 border-l border-line"><DayColumn date={k} range={range} px={PX} now={now} compact /></div>)}
          </div>
        </div>
      </div>
    </div>
  )
}
