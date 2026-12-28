import { ArrowRight } from 'lucide-react'
import { CategoryBars, Legend } from '../../components/charts'
import { Button, Dot, Meter } from '../../components/ui'
import { availableToday, dayStats, streak } from '../../domain/analytics'
import { fmtDate, fmtDur, fmtTime, toKey, weekOf } from '../../domain/time'
import { useNow } from '../../hooks/useNow'
import { useCategories, useReportData } from '../../store/selectors'
import { useUI } from '../../store/useUI'
import { Consistency, HoursChart, Panel } from '../analytics/parts'
import { FocusCard } from '../focus/FocusCard'
import { Unfinished } from '../planner/Unfinished'

export function DashboardView() {
  const now = useNow()
  const d = useReportData()
  const cats = useCategories()
  const { setView, setDate, open } = useUI.getState()
  const today = toKey(new Date(now))
  const s = dayStats(d, today, now)
  const run = streak(d, now)
  const left = s.leftMin
  const free = availableToday(d, now)
  const short = left - free
  const goto = (k: string) => { setDate(k); setView('planner') }
  return (
    <div className="h-full overflow-y-auto p-4 pb-24 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        <Button onClick={() => goto(today)}>Open planner<ArrowRight size={14} aria-hidden /></Button>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <section className="rounded-lg border border-line bg-surface p-4" aria-label="Today so far">
            <div className="num flex flex-wrap items-end justify-between gap-3">
              <p><span className="text-4xl font-semibold tracking-tight">{s.percent}%</span><span className="ml-2 text-ink-2">of today done, {s.completed} of {s.planned} tasks</span></p>
              <p className="text-ink-2">{run.current ? `${run.current}-day streak` : 'No streak yet'}, best {run.best}</p>
            </div>
            <div className="mt-3"><Meter value={s.percent} max={100} color="var(--good)" label={`${s.percent}% complete`} /></div>
            <dl className="num mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[['Planned', fmtDur(s.plannedMin)], ['Worked', fmtDur(s.actualMin)], ['Tasks left', `${s.remaining.length}, ${fmtDur(left)}`], ['Time available', fmtDur(free)]].map(([k, v]) => <div key={k}><dt className="text-[13px] text-ink-2">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
            </dl>
            {short > 0 && s.remaining.length > 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-warn-bg px-3 py-2 text-warn-ink"><span className="num">You have {fmtDur(short)} more planned than time left.</span><Button size="sm" onClick={() => { goto(today); open({ kind: 'replan', date: today }) }}>Replan my day</Button></div>}
          </section>
          <Panel title="This week" aside={<Legend items={[{ color: 'var(--line-strong)', label: 'Planned' }, { color: 'var(--c-blue)', label: 'Worked' }]} />}><HoursChart days={weekOf(today).map((k) => dayStats(d, k, now))} today={today} onPick={goto} /></Panel>
          <Panel title="Consistency"><Consistency now={now} today={today} onPick={goto} /></Panel>
        </div>
        <div className="space-y-4">
          <div className="rounded-lg border border-line bg-surface p-4"><FocusCard /></div>
          <div className="rounded-lg border border-line bg-surface p-4 empty:hidden"><Unfinished now={now} /><h2 className="mt-3 mb-1 text-[13px] font-medium text-ink-2 first:mt-0">Still to do</h2>
            <ul>{s.remaining.length ? s.remaining.slice(0, 7).map((t) => <li key={t.id}><button type="button" className="flex w-full items-center gap-2 rounded py-1 text-left hover:bg-hover" onClick={() => open({ kind: 'task', task: t, isNew: false })}><span className="num w-16 shrink-0 text-[13px] text-ink-2">{fmtTime(t.start ?? 0)}</span><Dot color={cats.get(t.categoryId).color} /><span className="truncate">{t.title}</span></button></li>) : <li className="text-ink-3">Everything is done.</li>}</ul></div>
          <Panel title="Today by category" aside={<span className="text-[13px] text-ink-2">worked of planned</span>}><CategoryBars rows={s.byCategory} categories={cats.list} /></Panel>
        </div>
      </div>
    </div>
  )
}
