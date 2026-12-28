import { ArrowRight } from 'lucide-react'
import { Dot, PriorityTag, Segmented } from '../../components/ui'
import { fmtDur, fmtRange, relDay, toKey } from '../../domain/time'
import type { Overflow, Plan, Slot, Task } from '../../domain/types'
import { useCategories } from '../../store/selectors'
import { useData } from '../../store/useData'

const where = (s: { date: string | null; start: number | null; duration: number } | null, home: string) => {
  if (!s || s.date === null || s.start === null) return 'Backlog'
  const range = fmtRange(s.start, s.duration)
  return s.date === home ? range : `${relDay(s.date, toKey(new Date()))}, ${range}`
}

function Row({ task, to, reason, home, children }: { task: Task; to: Slot | null; reason: string; home: string; children?: React.ReactNode }) {
  const cats = useCategories()
  const shorter = to && to.duration !== task.duration
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex items-center gap-2 font-medium"><Dot color={cats.get(task.categoryId).color} /><span className="min-w-0 truncate">{task.title}</span></p>
        <p className="num mt-0.5 flex flex-wrap items-center gap-x-1.5 pl-4.5 text-[13px] text-ink-2">
          <span className="line-through decoration-ink-3">{where(task, home)}</span><ArrowRight size={12} aria-label="to" />
          <span className="font-medium text-ink">{where(to, home)}</span>
        </p>
        <p className="flex flex-wrap items-center gap-x-2 pl-4.5 text-[13px] text-ink-3">
          <PriorityTag p={task.priority} />{reason && <span>{reason}</span>}{shorter && <span>{fmtDur(task.duration)} becomes {fmtDur(to.duration)}</span>}
        </p>
      </div>
      {children}
    </li>
  )
}

/** The before-and-after list shown ahead of every multi-task change. */
export function PlanPreview({ plan, home, onOverflow, onPin }: { plan: Plan; home: string; onOverflow: (o: Overflow[]) => void; onPin?: (taskId: string) => void }) {
  const tasks = useData((s) => s.tasks)
  const pin = (id: string) => onPin && (
    <button type="button" onClick={() => onPin(id)} className="h-7 shrink-0 rounded-md px-2 text-[13px] font-medium text-ink-2 hover:bg-hover hover:text-ink">Leave as is</button>
  )
  const set = (id: string, dest: Overflow['dest']) => onOverflow(plan.overflow.map((o) => (o.taskId === id ? { ...o, dest } : o)))
  return (
    <div className="space-y-4" data-preview>
      {plan.changes.length > 0 && (
        <section>
          <h3 className="mb-1.5 text-[13px] font-medium text-ink-2">{plan.changes.length} {plan.changes.length === 1 ? 'task moves' : 'tasks move'}</h3>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {plan.changes.map((c) => tasks[c.taskId] && <Row key={c.taskId} task={tasks[c.taskId]} to={c.to} reason={c.reason} home={home}>{pin(c.taskId)}</Row>)}
          </ul>
        </section>
      )}
      {plan.overflow.length > 0 && (
        <section>
          <h3 className="mb-1.5 text-[13px] font-medium text-ink-2">Not enough time for {plan.overflow.length}. Choose where {plan.overflow.length === 1 ? 'it goes' : 'they go'}.</h3>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {plan.overflow.map((o) => tasks[o.taskId] && (
              <Row key={o.taskId} task={tasks[o.taskId]} to={o.dest === 'nextDay' ? o.nextDay : null} reason={o.nextDay ? '' : 'No free time the next day'} home={home}>
                {o.nextDay && <Segmented label={`Where ${tasks[o.taskId].title} goes`} value={o.dest} onChange={(v) => set(o.taskId, v)} options={[{ value: 'nextDay', label: relDay(o.nextDay.date, toKey(new Date())) }, { value: 'backlog', label: 'Backlog' }]} />}
                {pin(o.taskId)}
              </Row>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
