import { useEffect, useMemo, useState } from 'react'
import { Button, Check, Dialog, Empty, Segmented } from '../../components/ui'
import { liveSessions, secondsOn } from '../../domain/analytics'
import { replan, type ReplanOptions } from '../../domain/replan'
import { overlapIds, tasksOn } from '../../domain/scheduler'
import { addDays, fmtTime, minutesOf, relDay, toKey } from '../../domain/time'
import type { DateKey, Overflow } from '../../domain/types'
import { useCategories, useReportData } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'
import { PlanPreview } from './PlanPreview'

export function ReplanDialog({ date }: { date: DateKey }) {
  const d = useReportData()
  const cats = useCategories()
  const { applyPlan, ensureDay } = useData.getState()
  const close = useUI((s) => s.close)
  const [now] = useState(Date.now)
  const [mode, setMode] = useState<ReplanOptions['mode']>('keep')
  const [includeBacklog, setIncludeBacklog] = useState(true)
  const [pinned, setPinned] = useState<Set<string>>(new Set())
  const [dest, setDest] = useState<Record<string, Overflow['dest']>>({})
  const today = toKey(new Date(now))
  useEffect(() => { ensureDay(date); ensureDay(addDays(date, 1)) }, [date, ensureDay])

  const plan = useMemo(() => {
    const live = liveSessions(d, now)
    const worked = Object.fromEntries(tasksOn(d.tasks, date).map((t) => [t.id, secondsOn(live, t.id) / 60]))
    return replan(d.tasks, date, worked, (t) => !!cats.get(t.categoryId).isBreak,
      { today, nowMin: minutesOf(now), dayStart: d.settings.dayStart, dayEnd: d.settings.dayEnd }, { mode, includeBacklog, pinned })
  }, [d, cats, date, now, today, mode, includeBacklog, pinned])
  const shown = { ...plan, overflow: plan.overflow.map((o) => ({ ...o, dest: o.nextDay ? (dest[o.taskId] ?? o.dest) : 'backlog' as const })) }
  const count = plan.changes.length + plan.overflow.length
  const stuck = overlapIds(tasksOn(d.tasks, date)).size > 0

  return (
    <Dialog
      wide title={`Replan ${relDay(date, today).toLowerCase()}`} onClose={close}
      footer={<>
        <Button variant="ghost" onClick={close}>{count ? 'Keep current plan' : 'Close'}</Button>
        {count > 0 && <Button variant="primary" onClick={() => { applyPlan(`Replanned: ${count} ${count === 1 ? 'task' : 'tasks'} moved`, shown); close() }}>Apply {count} {count === 1 ? 'change' : 'changes'}</Button>}
      </>}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Segmented label="Replan style" value={mode} onChange={setMode} options={[{ value: 'keep', label: 'Fewest changes' }, { value: 'priority', label: 'Priority first' }]} />
        <Check label="Use urgent backlog tasks" checked={includeBacklog} onChange={setIncludeBacklog} />
      </div>
      <p className="my-3 text-[13px] text-ink-2">
        {date === today ? `Plans the time from ${fmtTime(minutesOf(now))} on. ` : ''}Locked, completed and running blocks stay where they are, and recorded time is never changed.
      </p>
      {count ? (
        <PlanPreview plan={shown} home={date} onPin={(id) => setPinned(new Set([...pinned, id]))} onOverflow={(os) => setDest(Object.fromEntries(os.map((o) => [o.taskId, o.dest])))} />
      ) : (
        <Empty title={stuck ? 'Nothing here can be moved automatically' : 'Your plan already works'}>{stuck ? 'The overlapping blocks are locked, in progress or completed. Unlock one or move it yourself.' : 'Nothing is missed or overlapping, so there is nothing to change.'}</Empty>
      )}
      {pinned.size > 0 && <button type="button" className="mt-3 text-[13px] font-medium underline underline-offset-2" onClick={() => setPinned(new Set())}>Reconsider {pinned.size} left as is</button>}
    </Dialog>
  )
}
