import { useEffect } from 'react'
import { CalendarDays, CalendarRange, ChartColumn, Inbox, LayoutDashboard, Moon, Settings, Sun, X } from 'lucide-react'
import { Button, cx, Dialog, IconButton } from './components/ui'
import { toKey } from './domain/time'
import { AnalyticsView } from './features/analytics/AnalyticsView'
import { BacklogView } from './features/backlog/BacklogView'
import { DashboardView } from './features/dashboard/DashboardView'
import { FocusDialog } from './features/focus/FocusCard'
import { DragLayer } from './features/planner/DragLayer'
import { PlannerView } from './features/planner/PlannerView'
import { RightPanel } from './features/planner/RightPanel'
import { ConflictDialog } from './features/scheduling/ConflictDialog'
import { MoveDialog } from './features/scheduling/MoveDialog'
import { ReplanDialog } from './features/scheduling/ReplanDialog'
import { SettingsView } from './features/settings/SettingsView'
import { SetupView } from './features/setup/SetupView'
import { TaskDialog } from './features/tasks/TaskDialog'
import { WeekView } from './features/week/WeekView'
import { useNow } from './hooks/useNow'
import { useReminders } from './hooks/useReminders'
import { useTheme } from './hooks/useTheme'
import { useBacklog } from './store/selectors'
import { useData } from './store/useData'
import { useUI, type View } from './store/useUI'

const NAV: { id: View; label: string; short: string; icon: typeof Inbox }[] = [
  { id: 'dashboard', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { id: 'planner', label: 'Daily planner', short: 'Day', icon: CalendarDays },
  { id: 'week', label: 'Weekly planner', short: 'Week', icon: CalendarRange },
  { id: 'backlog', label: 'Backlog', short: 'Backlog', icon: Inbox },
  { id: 'analytics', label: 'Analytics', short: 'Reports', icon: ChartColumn },
  { id: 'settings', label: 'Settings', short: 'Settings', icon: Settings },
]
const VIEWS: Record<View, () => React.ReactNode> = { dashboard: DashboardView, planner: PlannerView, week: WeekView, backlog: BacklogView, analytics: AnalyticsView, settings: SettingsView }

function Sidebar() {
  const view = useUI((s) => s.view)
  const setView = useUI((s) => s.setView)
  const count = useBacklog().length
  const setSettings = useData((s) => s.setSettings)
  const theme = useData((s) => s.settings.theme) // re-render when it changes
  const dark = theme === 'dark' || (theme === 'system' && document.documentElement.dataset.mode === 'dark')
  return (
    <>
      <nav aria-label="Main" className="hidden w-14 shrink-0 flex-col border-r border-line bg-bg p-2 sm:flex lg:w-52">
        <p className="px-2 pt-1.5 pb-4 text-[15px] font-semibold tracking-tight max-lg:hidden">DayPivot</p>
        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" title={label} aria-label={label} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}
            className={cx('mb-0.5 flex h-9 items-center gap-2.5 rounded-md px-2.5 max-lg:justify-center', view === id ? 'bg-hover font-medium text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink')}>
            <Icon size={16} aria-hidden className="shrink-0" /><span className="max-lg:hidden">{label}</span>{id === 'backlog' && count > 0 && <span className="num ml-auto text-[13px] text-ink-3 max-lg:hidden">{count}</span>}
          </button>
        ))}
        <IconButton className="mt-auto max-lg:self-center" label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => setSettings({ theme: document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark' })}>{dark ? <Sun size={16} /> : <Moon size={16} />}</IconButton>
      </nav>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-line bg-surface sm:hidden">
        {NAV.map(({ id, short, label, icon: Icon }) => (
          <button key={id} type="button" aria-label={label} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)} className={cx('flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px]', view === id ? 'font-semibold text-ink' : 'text-ink-3')}>
            <Icon size={18} aria-hidden /><span className="truncate">{short}</span>
          </button>
        ))}
      </nav>
    </>
  )
}

function Modals() {
  const modal = useUI((s) => s.modal)
  const close = useUI((s) => s.close)
  switch (modal?.kind) {
    case 'task': return <TaskDialog key={modal.task.id} task={modal.task} isNew={modal.isNew} />
    case 'move': return <MoveDialog taskId={modal.taskId} />
    case 'conflict': return <ConflictDialog task={modal.task} slot={modal.slot} label={modal.label} />
    case 'replan': return <ReplanDialog date={modal.date} />
    case 'focus': return <FocusDialog />
    case 'confirm': return (
      <Dialog title={modal.title} onClose={close} footer={<><Button variant="ghost" onClick={close}>Cancel</Button>{modal.actions.map((a) => <Button key={a.label} variant={a.danger ? 'danger' : 'outline'} onClick={() => { close(); a.run() }}>{a.label}</Button>)}</>}>
        <p className="text-ink-2">{modal.body}</p>
      </Dialog>
    )
    default: return null
  }
}

function Toasts() {
  const toasts = useUI((s) => s.toasts)
  const dismiss = useUI((s) => s.dismiss)
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-20 z-50 flex flex-col items-center gap-2 sm:bottom-5">
      {toasts.map((t) => (
        <div key={t.id} data-toast className={cx('pointer-events-auto flex max-w-lg items-center gap-2 rounded-lg py-1.5 pr-1.5 pl-3.5 shadow-md', t.tone === 'error' ? 'bg-warn-bg text-warn-ink' : 'bg-primary text-on-primary')}>
          <span className="min-w-0 py-1">{t.text}</span>
          {t.action && <button type="button" className="h-8 shrink-0 rounded-md px-2.5 font-semibold underline underline-offset-2 hover:opacity-80" onClick={() => { dismiss(t.id); t.action!.run() }}>{t.action.label}</button>}
          <button type="button" aria-label="Dismiss" className="flex size-8 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100" onClick={() => dismiss(t.id)}><X size={14} /></button>
        </div>
      ))}
    </div>
  )
}

export default function App() {
  useTheme()
  const setup = useUI((s) => s.setup)
  return setup ? <SetupView /> : <Workspace />
}

function Workspace() {
  const now = useNow(5000)
  useReminders(now)
  const today = toKey(new Date(now))
  const view = useUI((s) => s.view)
  const saveError = useUI((s) => s.saveError)
  const announcement = useUI((s) => s.announcement)
  const Current = VIEWS[view]

  // A new day begins, even if the tab was left open overnight.
  useEffect(() => {
    useData.getState().ensureDay(today)
    return () => { if (useUI.getState().date === today) useUI.getState().setDate(toKey(new Date())) }
  }, [today])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || el.closest('input, textarea, select, dialog')) return
      e.preventDefault()
      if (e.shiftKey) useData.getState().redo()
      else useData.getState().undo()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  return (
    <DragLayer>
      <div className="flex h-dvh overflow-hidden">
        <Sidebar />
        <main className="min-w-0 flex-1">
          {saveError && <p role="alert" className="bg-warn-bg px-4 py-2 text-warn-ink">Changes are not being saved: this browser’s storage is full or blocked. Export your data in Settings.</p>}
          <Current />
        </main>
        {(view === 'planner' || view === 'week') && <RightPanel />}
      </div>
      <p className="sr-only" aria-live="assertive">{announcement}</p>
      <Modals />
      <Toasts />
    </DragLayer>
  )
}
