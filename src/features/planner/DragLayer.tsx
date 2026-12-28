import { useRef, type ReactNode } from 'react'
import { DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors, type DragStartEvent } from '@dnd-kit/core'
import { colorVar } from '../../components/ui'
import { clamp, fmtTime, relDay, snap, toKey } from '../../domain/time'
import type { Task } from '../../domain/types'
import { useCategories } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI, type DragState } from '../../store/useUI'
import { BlockBody } from './TaskBlock'

const point = (e: Event | null) => {
  const t = e && 'touches' in e ? ((e as TouchEvent).touches[0] ?? (e as TouchEvent).changedTouches[0]) : (e as MouseEvent | null)
  return t ? { x: t.clientX, y: t.clientY } : null
}

/** The dragged block, showing the time it would land on. */
function OverlayBody({ task }: { task: Task }) {
  const start = useUI((s) => s.drag?.start ?? null)
  return <BlockBody task={{ ...task, start }} height={50} />
}

/**
 * dnd-kit supplies sensors, the overlay and auto-scroll. The target time is read
 * from the live position of the column under the pointer, so it stays right while
 * the calendar scrolls. Drop targets are marked with data attributes:
 * `data-drop-day` (calendar column), `data-drop-chip` (a date) and `data-drop-backlog`.
 */
export function DragLayer({ children }: { children: ReactNode }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )
  const pos = useRef({ x: 0, y: 0 })
  const grab = useRef({ y: 0, width: 240 })
  const activeId = useUI((s) => (s.drag && !s.drag.keyboard ? s.drag.taskId : null))
  const active = useData((s) => (activeId ? s.tasks[activeId] : undefined))
  const cats = useCategories()

  const track = useRef((e: Event) => { const p = point(e); if (p) pos.current = p; locate() })

  function locate() {
    const cur = useUI.getState().drag
    if (!cur || cur.keyboard) return
    const { x, y } = pos.current
    const next: DragState = { ...cur, date: null, start: null, over: null }
    for (const el of document.elementsFromPoint(x, y)) {
      const day = el.closest<HTMLElement>('[data-drop-day]')
      const chip = el.closest<HTMLElement>('[data-drop-chip]')
      if (chip) {
        const t = useData.getState().tasks[cur.taskId]
        Object.assign(next, { over: 'chip', date: chip.dataset.dropChip, start: t?.start ?? null })
        break
      }
      if (el.closest('[data-drop-backlog]')) { next.over = 'backlog'; break }
      if (day) {
        const top = day.getBoundingClientRect().top
        const raw = (y - grab.current.y - top) / Number(day.dataset.px) + Number(day.dataset.from)
        Object.assign(next, { over: 'day', date: day.dataset.dropDay, start: clamp(snap(raw), 0, 1440 - cur.duration) })
        break
      }
    }
    if (next.over !== cur.over || next.date !== cur.date || next.start !== cur.start) useUI.getState().setDrag(next)
  }

  const onStart = (e: DragStartEvent) => {
    const task = useData.getState().tasks[String(e.active.id)]
    if (!task) return
    const p = point(e.activatorEvent) ?? pos.current
    const el = document.elementsFromPoint(p.x, p.y).find((n) => n.closest('[data-task]'))?.closest('[data-task]')
    const r = el?.getBoundingClientRect()
    grab.current = { y: task.start !== null && r ? p.y - r.top : 12, width: Math.min(r?.width ?? 240, 420) }
    pos.current = p
    addEventListener('mousemove', track.current, true)
    addEventListener('touchmove', track.current, true)
    document.addEventListener('scroll', locate, true)
    useUI.getState().setDrag({ taskId: task.id, date: null, start: null, duration: task.start === null ? task.estimate : task.duration, over: null })
  }
  const finish = () => {
    removeEventListener('mousemove', track.current, true)
    removeEventListener('touchmove', track.current, true)
    document.removeEventListener('scroll', locate, true)
    useUI.getState().setDrag(null)
  }
  const onEnd = () => {
    locate()
    const d = useUI.getState().drag
    finish()
    const { tasks, place, toBacklog, settings } = useData.getState()
    const task = d && tasks[d.taskId]
    if (!d || !task) return
    if (d.over === 'backlog') { if (task.date) toBacklog(task.id); return }
    if (!d.date) return
    const start = d.start ?? settings.dayStart
    if (task.date === d.date && task.start === start) return
    place(task, { date: d.date, start, duration: d.duration }, `“${task.title}” moved to ${relDay(d.date, toKey(new Date()))}, ${fmtTime(start)}`)
  }

  return (
    <DndContext
      sensors={sensors} collisionDetection={pointerWithin} onDragStart={onStart} onDragMove={locate} onDragEnd={onEnd} onDragCancel={finish}
      autoScroll={{ threshold: { x: 0.08, y: 0.14 }, acceleration: 8 }}
      accessibility={{ screenReaderInstructions: { draggable: 'Press Space to pick up, arrow keys to move, Enter to drop.' }, announcements: { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined } }}
    >
      {children}
      <DragOverlay dropAnimation={null} zIndex={60}>
        {active && (
          <div className="block-tint flex items-start gap-2 rounded-md border px-2 py-1.5 shadow-md" style={{ ...colorVar(cats.get(active.categoryId).color), width: grab.current.width, height: 44 }}>
            <OverlayBody task={active} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
