import type { ReactNode } from 'react'
import { Columns } from '../../components/charts'
import { cx } from '../../components/ui'
import { dayStats, type DayStats } from '../../domain/analytics'
import { addDays, fmtDate, fmtDur, weekStart } from '../../domain/time'
import type { DateKey } from '../../domain/types'
import { useReportData } from '../../store/selectors'

export const Panel = ({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cx('min-w-0 rounded-lg border border-line bg-surface p-4', className)}>
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">{title}</h2>{aside}</div>{children}
  </section>
)

export function Figures({ items }: { items: { label: string; value: string; note?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
      {items.map((i) => <div key={i.label} className="bg-surface px-4 py-3"><dt className="text-[13px] text-ink-2">{i.label}</dt><dd className="num text-xl font-semibold">{i.value}</dd>{i.note && <dd className="num text-[13px] text-ink-3">{i.note}</dd>}</div>)}
    </dl>
  )
}

export function HoursChart({ days, today, onPick }: { days: DayStats[]; today: DateKey; onPick?: (k: string) => void }) {
  const top = Math.max(120, ...days.map((d) => Math.max(d.plannedMin, d.actualMin)))
  const step = top > 480 ? 240 : 120
  const max = Math.ceil(top / step) * step
  return (
    <Columns max={max} ticks={Array.from({ length: max / step + 1 }, (_, i) => i * step)} fmt={(n) => `${n / 60}h`} colors={['var(--line-strong)', 'var(--c-blue)']} onPick={onPick}
      data={days.map((d) => ({
        key: d.date, label: fmtDate(d.date, { weekday: 'short' }), strong: d.date === today, values: [d.plannedMin, d.actualMin],
        aria: `${fmtDate(d.date)}: ${fmtDur(d.plannedMin)} planned, ${fmtDur(d.actualMin)} worked`,
        tip: <><strong className="font-semibold">{fmtDate(d.date)}</strong><br />Planned {fmtDur(d.plannedMin)}<br />Worked {fmtDur(d.actualMin)}</>,
      }))} />
  )
}
export function CompletionChart({ days, today, onPick }: { days: DayStats[]; today: DateKey; onPick?: (k: string) => void }) {
  return (
    <Columns max={100} ticks={[0, 50, 100]} fmt={(n) => `${n}%`} colors={['var(--c-blue)']} onPick={onPick}
      data={days.map((d) => ({
        key: d.date, label: fmtDate(d.date, { weekday: 'short' }), strong: d.date === today, values: [d.percent],
        aria: `${fmtDate(d.date)}: ${d.percent}% complete`,
        tip: <><strong className="font-semibold">{fmtDate(d.date)}</strong><br />{d.percent}% complete<br />{d.completed} of {d.planned} tasks</>,
      }))} />
  )
}

/** Twelve weeks at a glance, darker = more of the plan completed. */
export function Consistency({ now, today, weeks = 12, onPick }: { now: number; today: DateKey; weeks?: number; onPick: (k: string) => void }) {
  const d = useReportData()
  const first = addDays(weekStart(today), -7 * (weeks - 1))
  const mix = (p: number) => `color-mix(in oklab, var(--c-blue) ${Math.round(18 + p * 0.82)}%, var(--surface))`
  return (
    <div>
      <div className="grid grid-flow-col grid-rows-7 gap-1" style={{ gridTemplateColumns: `1.75rem repeat(${weeks}, minmax(0, 1fr))` }}>
        {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((l, i) => <span key={i} aria-hidden className="self-center text-[11px] leading-none text-ink-3">{l}</span>)}
        {Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i)).map((k) => {
          if (k > today) return <span key={k} />
          const s = dayStats(d, k, now)
          const text = `${fmtDate(k)}: ${s.tracked ? `${s.percent}% complete` : 'no plan'}`
          return <button key={k} type="button" title={text} aria-label={text} onClick={() => onPick(k)} className={cx('h-4 rounded-[3px] hover:ring-2 hover:ring-line-strong', !s.planned && 'bg-sunken')} style={s.planned ? { background: mix(s.percent) } : undefined} />
        })}
      </div>
      <p aria-hidden className="mt-2 flex items-center justify-end gap-1 text-xs text-ink-3">0%{[0, 33, 66, 100].map((p) => <span key={p} className="size-3 rounded-[3px]" style={{ background: mix(p) }} />)}100%</p>
    </div>
  )
}
