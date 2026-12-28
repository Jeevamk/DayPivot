import { useDraggable } from '@dnd-kit/core'
import { CalendarClock, CalendarPlus } from 'lucide-react'
import { cx, Dot, IconButton, PriorityTag } from '../../components/ui'
import { fmtDur, relDay, toKey } from '../../domain/time'
import type { Task } from '../../domain/types'
import { useCategories } from '../../store/selectors'
import { useUI } from '../../store/useUI'

export function BacklogItem({ task }: { task: Task }) {
  const cats = useCategories()
  const open = useUI((s) => s.open)
  const movable = task.status === 'pending' || task.status === 'in_progress'
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: task.id, disabled: !movable })
  const today = toKey(new Date())
  return (
    <li ref={setNodeRef} {...listeners} data-task={task.title} className={cx('flex items-center gap-2 rounded-md border border-line bg-surface py-1.5 pr-1 pl-2.5 select-none', movable && 'cursor-grab', isDragging && 'opacity-40')}>
      <Dot color={cats.get(task.categoryId).color} />
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => open({ kind: 'task', task, isNew: false })}>
        <span className={cx('block truncate font-medium', !movable && 'text-ink-3 line-through')}>{task.title}</span>
        <span className="num flex flex-wrap items-center gap-x-2 text-[13px] text-ink-2">
          {fmtDur(task.estimate)}<PriorityTag p={task.priority} />
          {task.deadline && <span className={cx('flex items-center gap-1', task.deadline <= today && 'font-medium text-danger')}><CalendarClock size={12} aria-hidden />Due {relDay(task.deadline, today).toLowerCase()}</span>}
        </span>
      </button>
      {movable && <IconButton label={`Schedule ${task.title}`} onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onClick={() => open({ kind: 'move', taskId: task.id })}><CalendarPlus size={16} /></IconButton>}
    </li>
  )
}
