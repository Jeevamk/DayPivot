import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, PRIORITIES, PRIORITY_LABEL } from '../../components/ui'
import { newTask } from '../../domain/seed'
import { fmtDur, fromInput, toKey } from '../../domain/time'
import type { Priority } from '../../domain/types'
import { useCategories } from '../../store/selectors'
import { useData } from '../../store/useData'
import { useUI } from '../../store/useUI'

/** Title and Enter goes to the backlog. Add a time and it goes on the calendar. */
export function QuickAdd({ backlogOnly }: { backlogOnly?: boolean }) {
  const cats = useCategories()
  const date = useUI((s) => s.date)
  const [title, setTitle] = useState('')
  const [time, setTime] = useState('')
  const [duration, setDuration] = useState(60)
  const [priority, setPriority] = useState<Priority>('medium')
  const [category, setCategory] = useState('')
  const start = backlogOnly ? null : fromInput(time)
  const submit = () => {
    if (!title.trim()) return
    const { place, saveTask } = useData.getState()
    const t = newTask({ title: title.trim(), duration, estimate: duration, priority, categoryId: category || cats.list[0].id })
    const day = date < toKey(new Date()) ? toKey(new Date()) : date
    if (start !== null) place(t, { date: day, start, duration }, 'Task added')
    else saveTask(t, 'Added to backlog')
    setTitle(''); setTime('')
  }
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <input className="field" aria-label="New task title" placeholder="Add a task" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        {!backlogOnly && <input type="time" step={900} className="field" aria-label="Start time, optional" value={time} onChange={(e) => setTime(e.target.value)} />}
        <select className="field" aria-label="Length" value={duration} onChange={(e) => setDuration(+e.target.value)}>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{fmtDur(m)}</option>)}</select>
        <select className="field" aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select>
        <select className={backlogOnly ? 'field col-span-2' : 'field'} aria-label="Category" value={category || cats.list[0].id} onChange={(e) => setCategory(e.target.value)}>{cats.list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      <Button type="submit" className="w-full" disabled={!title.trim()}><Plus size={15} aria-hidden />{start === null ? 'Add to backlog' : 'Add to calendar'}</Button>
    </form>
  )
}
