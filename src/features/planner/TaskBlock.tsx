import { memo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { Check, Lock, Pause, Play, Repeat } from 'lucide-react'
import { colorVar, cx, PriorityTag, statusText } from '../../components/ui'
import { canMove, type Scheduled } from '../../domain/scheduler'
import { addDays, clamp, fmtDur, fmtRange, fmtTime, relDay, snap, STEP, toKey } from '../../domain/time'
import type { Category, Task } from '../../domain/types'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'

interface Props {
  task: Scheduled
  category: Category
  top: number
  height: number
  px: number
  lane: { lane: number; of: number }
  compact?: boolean
  running: boolean
  current: boolean
  late: boolean
  overlap: boolean
}

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()

/** The look of a block, shared by the calendar and the drag overlay. */
export function BlockBody({ task: t, height, compact, running, late }: { task: Task; height: number; compact?: boolean; running?: boolean; late?: boolean }) {
  const line = height < 46
  const muted = t.status === 'skipped' || t.status === 'rescheduled'
  const status = late && t.status === 'pending' ? 'Not done yet' : statusText(t, running)
  const time = t.start === null ? fmtDur(t.duration) : fmtRange(t.start, t.duration)
  return (
    <div className={cx('flex min-w-0 flex-1 overflow-hidden', line ? 'items-center gap-2' : 'flex-col', compact && 'text-xs')}>
      <span className={cx('flex min-w-0 items-center gap-1 leading-tight font-medium', line && !compact && 'max-w-[62%] shrink-0', muted && 'line-through decoration-1 opacity-70', t.status === 'completed' && 'text-ink-2')}>
        <span className={compact && !line && height > 60 ? 'line-clamp-2' : 'truncate'}>{t.title}</span>
        {t.locked && <Lock size={11} aria-label="Locked" className="shrink-0 text-ink-2" />}
        {t.recurrence && <Repeat size={11} aria-label="Repeats" className="shrink-0 text-ink-2" />}
      </span>
      {!(compact && line) && (
        <span className={cx('num flex min-w-0 items-center gap-x-2 overflow-hidden whitespace-nowrap text-ink-2', compact ? 'text-[11px]' : 'mt-px text-xs', line && 'mt-0 flex-1')}>
          <span className="truncate">{compact ? fmtTime(t.start ?? 0) : time}</span>
          {!compact && <><span className="max-sm:hidden">{fmtDur(t.duration)}</span><PriorityTag p={t.priority} />
            <span className={cx('truncate', late && 'font-medium text-danger')}>{status}</span></>}
        </span>
      )}
      {!compact && height >= 88 && t.checklist.length > 0 && (
        <span className="mt-1 text-xs text-ink-2">{t.checklist.filter((c) => c.done).length} of {t.checklist.length} subtasks</span>
      )}
    </div>
  )
}

export const TaskBlock = memo(function TaskBlock({ task, category, top, height, px, lane, compact, running, current, late, overlap }: Props) {
  const movable = canMove(task)
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: task.id, disabled: !movable })
  const carrying = useUI((s) => !!s.drag?.keyboard && s.drag.taskId === task.id)
  const [resize, setResize] = useState<number | null>(null)
  const origin = useRef(0)
  const { setStatus, startTimer, pauseTimer, place } = useData.getState()
  const isToday = task.date === toKey(new Date())
  const open = () => useUI.getState().open({ kind: 'task', task, isNew: false })
  const duration = resize ?? task.duration

  const onResizeMove = (e: PointerEvent) => {
    if (resize === null) return
    setResize(clamp(snap(task.duration + (e.clientY - origin.current) / px), STEP, 1440 - task.start))
  }
  const endResize = (apply: boolean) => {
    if (resize !== null && apply && resize !== task.duration)
      place(task, { date: task.date, start: task.start, duration: resize }, `“${task.title}” is now ${fmtDur(resize)}`)
    setResize(null)
  }

  // Keyboard scheduling: Space picks up, arrows move, Enter drops, Escape cancels.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return
    const ui = useUI.getState()
    if (!carrying) {
      if (e.key === 'Enter') { e.preventDefault(); open() }
      if (e.key === ' ') {
        e.preventDefault()
        if (!movable) return ui.announce(`${task.title} cannot be moved.`)
        ui.setDrag({ taskId: task.id, date: task.date, start: task.start, duration: task.duration, over: 'day', keyboard: true })
        ui.announce(`Picked up ${task.title}. Up and down arrows change the time, left and right change the day, Enter drops, Escape cancels.`)
      }
      return
    }
    const d = ui.drag!
    if (e.key === 'Escape' || e.key === 'Tab') { ui.setDrag(null); return ui.announce('Move cancelled.') }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      ui.setDrag(null)
      if (d.date !== task.date || d.start !== task.start)
        place(task, { date: d.date!, start: d.start!, duration: d.duration }, `“${task.title}” moved to ${relDay(d.date!, toKey(new Date()))}, ${fmtTime(d.start!)}`)
      return
    }
    const dy = { ArrowUp: -STEP, ArrowDown: STEP }[e.key]
    const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!dy && !dx) return
    e.preventDefault()
    const start = clamp(d.start! + (dy ?? 0), 0, 1440 - d.duration)
    let date = dx ? addDays(d.date!, dx) : d.date!
    if (date < toKey(new Date())) date = d.date!
    ui.setDrag({ ...d, start, date })
    if (dx) { useData.getState().ensureDay(date) }
    ui.announce(`${relDay(date, toKey(new Date()))}, ${fmtTime(start)}`)
  }

  const h = Math.max(height + (duration - task.duration) * px, 16)
  const style: CSSProperties = {
    ...colorVar(category.color), top, height: h - 2,
    left: `${(lane.lane / lane.of) * 100}%`, width: `calc(${100 / lane.of}% - 3px)`,
    zIndex: resize !== null ? 20 : current ? 3 : 2,
  }
  const done = task.status === 'completed'
  const closed = task.status === 'skipped' || task.status === 'rescheduled'
  const tight = h < 30

  return (
    <div
      ref={setNodeRef} {...listeners} data-task={task.title} data-status={task.status}
      role="group" tabIndex={0}
      aria-label={`${task.title}, ${fmtRange(task.start, task.duration)}, ${category.name}, ${task.priority} priority, ${statusText(task, running)}${task.locked ? ', locked' : ''}`}
      onKeyDown={onKeyDown} onClick={open}
      style={style}
      className={cx(
        'block-tint group absolute flex cursor-pointer gap-2 rounded-md border px-2 select-none',
        compact ? 'gap-1 px-1.5' : '', tight ? 'items-center py-0' : h < 46 ? 'items-center' : 'py-1.5',
        movable && 'active:cursor-grabbing', isDragging && 'opacity-35', closed && 'hatch opacity-65', done && 'opacity-75',
        current && !closed && 'ring-2 ring-(--c)', overlap && 'border-dashed !border-danger', carrying && 'opacity-40',
      )}
    >
      {!compact && !closed && (
        <button
          type="button" aria-label={done ? `Reopen ${task.title}` : `Mark ${task.title} completed`} title={done ? 'Reopen' : 'Mark completed'}
          onMouseDown={stop} onTouchStart={stop} onKeyDown={stop}
          onClick={(e) => { stop(e); setStatus(task.id, done ? 'pending' : 'completed') }}
          className={cx('relative mt-px flex size-4 shrink-0 items-center justify-center rounded-full border-[1.5px] after:absolute after:-inset-2',
            done ? 'border-transparent bg-(--c) text-surface' : 'border-(--c) bg-surface text-transparent hover:text-ink-2')}
        >
          <Check size={11} strokeWidth={3} aria-hidden />
        </button>
      )}
      <BlockBody task={resize === null ? task : { ...task, duration }} height={h} compact={compact} running={running} late={late} />
      {!compact && isToday && !done && !closed && (
        <button
          type="button" aria-label={running ? `Pause ${task.title}` : `Start ${task.title}`} title={running ? 'Pause timer' : 'Start timer'}
          onMouseDown={stop} onTouchStart={stop} onKeyDown={stop}
          onClick={(e) => { stop(e); if (running) pauseTimer(); else startTimer(task.id) }}
          className={cx('flex size-6 shrink-0 items-center justify-center self-center rounded text-ink-2 hover:bg-surface hover:text-ink', !running && !current && 'sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100')}
        >
          {running ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
        </button>
      )}
      {movable && (
        <div
          data-resize aria-hidden title="Drag to change duration"
          onMouseDown={stop} onTouchStart={stop} onClick={stop}
          onPointerDown={(e) => { stop(e); e.currentTarget.setPointerCapture(e.pointerId); origin.current = e.clientY; setResize(task.duration) }}
          onPointerMove={onResizeMove} onPointerUp={() => endResize(true)} onPointerCancel={() => endResize(false)}
          className="absolute inset-x-0 -bottom-0.5 z-10 flex h-2 cursor-ns-resize touch-none items-center justify-center"
        >
          <span className="h-[3px] w-6 rounded-full bg-(--c) opacity-0 group-hover:opacity-100" />
        </div>
      )}
      {resize !== null && <span className="num absolute right-1 bottom-1 rounded bg-primary px-1.5 py-0.5 text-xs text-on-primary">{fmtDur(duration)}, ends {fmtTime(task.start + duration)}</span>}
    </div>
  )
})
