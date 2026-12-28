import { useMemo } from 'react'
import { Check } from 'lucide-react'
import { Button, Dot, IconButton } from '../../components/ui'
import { unfinished } from '../../domain/analytics'
import { fmtRange, relDay, toKey } from '../../domain/time'
import { useCategories, useReportData } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'

export function Unfinished({ now, limit = 5 }: { now: number; limit?: number }) {
  const d = useReportData()
  const cats = useCategories()
  const open = useUI((s) => s.open)
  const list = useMemo(() => unfinished(d, now), [d, now])
  if (!list.length) return null
  const today = toKey(new Date(now))
  const allToBacklog = () => useData.getState().applyPlan(`${list.length} unfinished tasks moved to backlog`, { changes: list.map((t) => ({ taskId: t.id, to: null, reason: '' })), overflow: [] })
  return (
    <section aria-label="Unfinished tasks">
      <div className="mb-1 flex items-center justify-between"><h2 className="text-[13px] font-medium text-ink-2">Unfinished <span className="num text-danger">{list.length}</span></h2>
        {list.length > 1 && <button type="button" className="text-[13px] text-ink-2 underline underline-offset-2 hover:text-ink" onClick={allToBacklog}>All to backlog</button>}</div>
      <ul className="divide-y divide-line">
        {list.slice(0, limit).map((t) => (
          <li key={t.id} className="flex items-center gap-2 py-1.5">
            <Dot color={cats.get(t.categoryId).color} />
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => open({ kind: 'task', task: t, isNew: false })}>
              <span className="block truncate">{t.title}</span><span className="num block text-[13px] text-ink-3">{t.date === today ? '' : `${relDay(t.date, today)}, `}{fmtRange(t.start, t.duration)}</span>
            </button>
            <IconButton label={`Mark ${t.title} completed`} onClick={() => useData.getState().setStatus(t.id, 'completed')}><Check size={15} /></IconButton>
            {!t.locked && <Button size="sm" onClick={() => open({ kind: 'move', taskId: t.id })}>Move</Button>}
          </li>
        ))}
      </ul>
      {list.length > limit && <p className="text-[13px] text-ink-3">and {list.length - limit} more</p>}
    </section>
  )
}
