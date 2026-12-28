import { X } from 'lucide-react'
import { cx, Dot, IconButton, Meter } from '../../components/ui'
import { availableToday, dayStats } from '../../domain/analytics'
import { fmtDur, fmtTime, toKey } from '../../domain/time'
import { useNow } from '../../hooks/useNow'
import { useBacklog, useCategories, useReportData } from '../../store/selectors'
import { useUI } from '../../store/useUI'
import { BacklogItem } from '../backlog/BacklogItem'
import { FocusCard, useCurrent } from '../focus/FocusCard'
import { QuickAdd } from '../tasks/QuickAdd'
import { Unfinished } from './Unfinished'

export function BacklogTray() {
  const backlog = useBacklog()
  const over = useUI((s) => s.drag?.over === 'backlog')
  const dragging = useUI((s) => !!s.drag && !s.drag.keyboard)
  return (
    <section data-drop-backlog aria-label="Backlog" className={cx('-m-2 rounded-lg border p-2', over ? 'border-ink bg-hover' : dragging ? 'border-dashed border-line-strong' : 'border-transparent')}>
      <h2 className="mb-1.5 text-[13px] font-medium text-ink-2">Backlog <span className="num text-ink-3">{backlog.length || ''}</span></h2>
      {backlog.length ? <ul className="space-y-1.5">{backlog.map((t) => <BacklogItem key={t.id} task={t} />)}</ul>
        : <p className="text-[13px] text-ink-3">Empty. Drag a block here to take it off the calendar.</p>}
    </section>
  )
}

export function RightPanel() {
  const now = useNow()
  const d = useReportData()
  const cats = useCategories()
  const open = useUI((s) => s.panelOpen)
  const { upcoming } = useCurrent(now)
  const s = dayStats(d, toKey(new Date(now)), now)
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/35 xl:hidden" onClick={() => useUI.setState({ panelOpen: false })} />}
      <aside aria-label="Today" className={cx('w-[308px] shrink-0 space-y-5 overflow-y-auto border-l border-line bg-bg p-4 max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-40 max-xl:max-w-[88vw]', !open && 'max-xl:hidden')}>
        <IconButton label="Close panel" className="float-right xl:hidden" onClick={() => useUI.setState({ panelOpen: false })}><X size={16} /></IconButton>
        <FocusCard />
        <section aria-label="Today’s progress" className="border-t border-line pt-4">
          <div className="num mb-1.5 flex items-baseline justify-between"><h2 className="text-[13px] font-medium text-ink-2">Today</h2><span><strong className="font-semibold" data-progress>{s.percent}%</strong> <span className="text-ink-2">{s.completed} of {s.planned} done</span></span></div>
          <Meter value={s.percent} max={100} label={`${s.percent}% complete`} color="var(--good)" />
          <p className="num mt-1.5 text-[13px] text-ink-2">{fmtDur(s.actualMin)} worked. {fmtDur(s.leftMin)} of tasks left, {fmtDur(availableToday(d, now))} available.</p>
        </section>
        <Unfinished now={now} limit={4} />
        <section aria-label="Upcoming tasks">
          <h2 className="mb-1 text-[13px] font-medium text-ink-2">Up next</h2>
          {upcoming.length ? <ul>{upcoming.slice(0, 4).map((t) => (
            <li key={t.id}><button type="button" onClick={() => useUI.getState().open({ kind: 'task', task: t, isNew: false })} className="flex w-full items-center gap-2 rounded-md py-1 text-left hover:bg-hover">
              <span className="num w-16 shrink-0 text-[13px] text-ink-2">{fmtTime(t.start)}</span><Dot color={cats.get(t.categoryId).color} /><span className="truncate">{t.title}</span>
            </button></li>
          ))}</ul> : <p className="text-[13px] text-ink-3">Nothing else today.</p>}
        </section>
        <section aria-label="Quick add" className="border-t border-line pt-4"><QuickAdd /></section>
        <div className="border-t border-line pt-4"><BacklogTray /></div>
      </aside>
    </>
  )
}
