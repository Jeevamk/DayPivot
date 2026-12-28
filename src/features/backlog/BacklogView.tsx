import { useState } from 'react'
import { Empty } from '../../components/ui'
import { useNow } from '../../hooks/useNow'
import { useBacklog, useCategories } from '../../store/selectors'
import { Unfinished } from '../planner/Unfinished'
import { QuickAdd } from '../tasks/QuickAdd'
import { BacklogItem } from './BacklogItem'

export function BacklogView() {
  const backlog = useBacklog()
  const cats = useCategories()
  const now = useNow()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const shown = backlog.filter((t) => (!cat || t.categoryId === cat) && t.title.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div className="h-full overflow-y-auto p-4 pb-24 sm:p-6">
      <h1 className="text-lg font-semibold">Backlog</h1>
      <p className="mb-4 text-ink-2">Tasks without a time yet. Schedule one here, or drag it onto the calendar from the planner’s side panel.</p>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_minmax(0,11rem)] gap-2">
            <input type="search" className="field" aria-label="Search backlog" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="field" aria-label="Filter by category" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{cats.list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </div>
          {shown.length ? <ul className="space-y-1.5">{shown.map((t) => <BacklogItem key={t.id} task={t} />)}</ul>
            : <Empty title={backlog.length ? 'No matches' : 'Backlog is empty'}>{backlog.length ? 'Try another search or category.' : 'Tasks you add without a time, or move off the calendar, wait here.'}</Empty>}
        </div>
        <div className="space-y-6"><section><h2 className="mb-2 font-semibold">Add a task</h2><QuickAdd backlogOnly /></section><Unfinished now={now} limit={12} /></div>
      </div>
    </div>
  )
}
