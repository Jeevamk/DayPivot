import { useState, type ReactNode } from 'react'
import { fmtDur } from '../domain/time'
import type { Category } from '../domain/types'
import { cx, Dot } from './ui'

export interface Column { key: string; label: string; values: number[]; tip: ReactNode; aria: string; strong?: boolean }

/** Grouped columns on one axis. Hover or focus a column for its numbers. */
export function Columns({ data, colors, max, ticks, fmt, cap, height = 150, onPick }: {
  data: Column[]; colors: string[]; max: number; ticks: number[]; fmt: (n: number) => string; cap?: (c: Column) => string | null; height?: number; onPick?: (key: string) => void
}) {
  const [on, setOn] = useState<string | null>(null)
  return (
    <div className="num flex text-xs text-ink-3">
      <div className="relative w-9 shrink-0" style={{ height }} aria-hidden>
        {ticks.map((t) => <span key={t} className="absolute right-2 -translate-y-1/2" style={{ top: height - (t / max) * height }}>{fmt(t)}</span>)}
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="absolute inset-x-0 top-0" style={{ height }} aria-hidden>
          {ticks.map((t) => <div key={t} className="absolute inset-x-0 border-t border-line" style={{ top: height - (t / max) * height }} />)}
        </div>
        <div className="relative flex">
          {data.map((c, i) => (
            <button
              key={c.key} type="button" aria-label={c.aria} onClick={() => onPick?.(c.key)}
              onMouseEnter={() => setOn(c.key)} onMouseLeave={() => setOn(null)} onFocus={() => setOn(c.key)} onBlur={() => setOn(null)}
              className="relative flex min-w-0 flex-1 flex-col items-center rounded hover:bg-hover/60"
            >
              <span className="flex w-full items-end justify-center gap-0.5" style={{ height }}>
                {c.values.map((v, j) => <span key={j} className="w-full max-w-4 rounded-t-[4px]" style={{ height: v > 0 ? Math.max(2, (v / max) * height) : 0, background: colors[j] }} />)}
              </span>
              {cap?.(c) && <span className="absolute text-ink-2" style={{ bottom: `calc(${(Math.max(...c.values) / max) * height}px + 24px)` }}>{cap(c)}</span>}
              <span className={cx('py-1', c.strong && 'font-semibold text-ink')}>{c.label}</span>
              {on === c.key && (
                <span role="tooltip" className={cx('pointer-events-none absolute top-1 z-20 rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-left whitespace-nowrap text-ink shadow-sm', i < data.length / 2 ? 'left-full' : 'right-full')}>{c.tip}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export const Legend = ({ items }: { items: { color: string; label: string }[] }) => (
  <ul className="flex flex-wrap gap-x-4 text-[13px] text-ink-2">{items.map((i) => <li key={i.label} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />{i.label}</li>)}</ul>
)

/** Actual time per category as a bar inside its planned length. */
export function CategoryBars({ rows, categories }: { rows: { id: string; planned: number; actual: number }[]; categories: Category[] }) {
  const shown = rows.filter((r) => r.planned > 0 || r.actual > 0)
  const max = Math.max(1, ...shown.map((r) => Math.max(r.planned, r.actual)))
  if (!shown.length) return <p className="text-ink-3">Nothing planned or recorded.</p>
  return (
    <ul className="space-y-2.5">
      {shown.map((r) => {
        const c = categories.find((x) => x.id === r.id)
        return (
          <li key={r.id}>
            <div className="num flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2"><Dot color={c?.color ?? 'gray'} /><span className="truncate">{c?.name}</span></span>
              <span className="shrink-0 text-[13px] text-ink-2"><strong className="font-semibold text-ink">{fmtDur(r.actual)}</strong> of {fmtDur(r.planned)}</span>
            </div>
            <div className="relative mt-1 h-2">
              <div className="absolute inset-y-0 left-0 rounded-r-[4px] bg-hover" style={{ width: `${(r.planned / max) * 100}%` }} />
              <div className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${(r.actual / max) * 100}%`, background: `var(--c-${c?.color ?? 'gray'})` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
