import { useMemo, useState } from 'react'
import { CategoryBars, Legend } from '../../components/charts'
import { Button, Empty, Segmented, statusText } from '../../components/ui'
import { dayStats, liveSessions, secondsOn, streak, type DayStats } from '../../domain/analytics'
import { tasksOn } from '../../domain/scheduler'
import { addDays, fmtDate, fmtDur, fmtRange, relDay, toKey, weekOf } from '../../domain/time'
import { useNow } from '../../hooks/useNow'
import { useCategories, useReportData } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'
import { DateNav } from '../planner/PlannerView'
import { CompletionChart, Consistency, Figures, HoursChart, Panel } from './parts'

const th = 'py-1.5 pr-3 text-left text-[13px] font-medium text-ink-2'
const td = 'num border-t border-line py-1.5 pr-3 align-top'

function DayTable({ days }: { days: DayStats[] }) {
  return <div className="overflow-x-auto"><table className="w-full"><thead><tr>{['Day', 'Completed', 'Planned', 'Worked'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
    <tbody>{days.map((d) => <tr key={d.date}><td className={td}>{fmtDate(d.date)}</td><td className={td}>{d.completed} of {d.planned} ({d.percent}%)</td><td className={td}>{fmtDur(d.plannedMin)}</td><td className={td}>{fmtDur(d.actualMin)}</td></tr>)}</tbody></table></div>
}

export function AnalyticsView() {
  const now = useNow()
  const d = useReportData()
  const cats = useCategories()
  const [mode, setMode] = useState<'day' | 'week'>('week')
  const [table, setTable] = useState(false)
  const date = useUI((s) => s.date)
  const setDate = useUI((s) => s.setDate)
  const today = toKey(new Date(now))
  const week = useMemo(() => weekOf(date).map((k) => dayStats(d, k, now)), [d, date, now])
  const day = useMemo(() => dayStats(d, date, now), [d, date, now])
  const run = useMemo(() => streak(d, now), [d, now])
  // Days still to come would drag the week's totals down, so they are left out.
  const past = week.filter((x) => x.date <= today)
  const sum = (f: (x: DayStats) => number) => past.reduce((n, x) => n + f(x), 0)
  const live = liveSessions(d, now)
  const pick = (k: string) => { setDate(k); setMode('day') }
  const byCat = mode === 'day' ? day.byCategory : cats.list.filter((c) => !c.isBreak).map((c) => ({
    id: c.id, planned: sum((x) => x.byCategory.find((b) => b.id === c.id)?.planned ?? 0), actual: sum((x) => x.byCategory.find((b) => b.id === c.id)?.actual ?? 0),
  }))
  const s = mode === 'day' ? { done: day.completed, planned: day.planned, p: day.plannedMin, a: day.actualMin, pct: day.percent, moved: day.moved }
    : { done: sum((x) => x.completed), planned: sum((x) => x.planned), p: sum((x) => x.plannedMin), a: sum((x) => x.actualMin), pct: Math.round((sum((x) => x.completed - x.partial / 2) / Math.max(1, sum((x) => x.planned))) * 100), moved: sum((x) => x.moved) }
  const noHistory = !Object.values(d.tasks).some((t) => t.date && t.date < today)

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4 pb-24 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-lg font-semibold">{mode === 'day' ? relDay(date, today) : `Week of ${fmtDate(week[0].date, { day: 'numeric', month: 'long' })}`}</h1>
        <Segmented label="Report period" value={mode} onChange={setMode} options={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }]} />
        <DateNav unit={mode} onStep={(n) => setDate(addDays(date, n * (mode === 'day' ? 1 : 7)))} onToday={() => setDate(today)} />
      </header>
      {noHistory && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-line-strong px-4 py-3"><p className="text-ink-2">Reports fill in as you use DayPivot. To see how they look, add two weeks of sample history. You can remove it in Settings.</p><Button size="sm" onClick={() => useData.getState().loadSample()}>Add sample history</Button></div>}
      <Figures items={[
        { label: 'Completion', value: `${s.pct}%`, note: 'partly completed counts half' },
        { label: 'Completed', value: `${s.done} of ${s.planned}`, note: s.moved ? `${s.moved} moved to another day` : 'tasks, breaks left out' },
        { label: 'Worked', value: fmtDur(s.a), note: `of ${fmtDur(s.p)} planned` },
        { label: 'Streak', value: `${run.current} ${run.current === 1 ? 'day' : 'days'}`, note: `best ${run.best}, target ${d.settings.streakTarget}% a day` },
      ]} />
      <div className="grid gap-4 lg:grid-cols-2">
        {mode === 'week' && <>
          <Panel title="Planned and worked hours" aside={<Legend items={[{ color: 'var(--line-strong)', label: 'Planned' }, { color: 'var(--c-blue)', label: 'Worked' }]} />}><HoursChart days={week} today={today} onPick={pick} /></Panel>
          <Panel title="Completion by day"><CompletionChart days={week} today={today} onPick={pick} /></Panel>
        </>}
        <Panel title="Time by category" aside={<span className="text-[13px] text-ink-2">worked of planned</span>}><CategoryBars rows={byCat} categories={cats.list} /></Panel>
        <Panel title="Consistency"><Consistency now={now} today={today} onPick={pick} /></Panel>
      </div>
      {mode === 'week' ? (
        <div><Button size="sm" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'Hide table' : 'Show as table'}</Button>{table && <Panel title="Day by day" className="mt-3"><DayTable days={week} /></Panel>}</div>
      ) : (
        <Panel title="Tasks">
          {tasksOn(d.tasks, date).length ? <div className="overflow-x-auto"><table className="w-full min-w-[520px]"><thead><tr>{['Task', 'Time', 'Planned', 'Worked', 'Status'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>{tasksOn(d.tasks, date).map((t) => <tr key={t.id}>
              <td className={td}><button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => useUI.getState().open({ kind: 'task', task: t, isNew: false })}>{t.title}</button></td>
              <td className={td}>{fmtRange(t.start, t.duration)}</td><td className={td}>{fmtDur(t.duration)}</td><td className={td}>{fmtDur(secondsOn(live, t.id) / 60)}</td>
              <td className={td}>{statusText(t, d.timer?.taskId === t.id)}{t.status === 'rescheduled' && ` to ${t.rescheduledTo ? relDay(t.rescheduledTo, today).toLowerCase() : 'backlog'}`}</td>
            </tr>)}</tbody></table></div> : <Empty title="Nothing on this day" />}
        </Panel>
      )}
    </div>
  )
}
