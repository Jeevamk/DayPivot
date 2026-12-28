import { CalendarPlus, LayoutTemplate } from 'lucide-react'
import type { Starter } from '../../domain/seed'
import { startWith } from '../../store/useData'

const CHOICES: { id: Starter; title: string; text: string; icon: typeof CalendarPlus }[] = [
  { id: 'empty', title: 'Start empty', text: 'Add your own tasks each day. Best if every day is different.', icon: CalendarPlus },
  { id: 'example', title: 'Use an example timetable', text: 'Weekdays and weekends come filled in, ready for you to edit.', icon: LayoutTemplate },
]

/** Shown once, when this browser has no saved plan. */
export function SetupView() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md">
        <h1 className="text-xl font-semibold tracking-tight">Welcome to DayPivot</h1>
        <p className="mt-1 text-ink-2">How would you like to plan your days?</p>
        <div className="mt-5 space-y-3">
          {CHOICES.map(({ id, title, text, icon: Icon }) => (
            <button key={id} type="button" onClick={() => startWith(id)} className="flex w-full items-start gap-3 rounded-lg border border-line-strong bg-surface p-4 text-left transition-colors hover:bg-hover">
              <Icon size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-2" />
              <span><span className="block font-semibold">{title}</span><span className="mt-0.5 block text-ink-2">{text}</span></span>
            </button>
          ))}
        </div>
        <p className="mt-5 text-[13px] text-ink-2">You can change templates and categories, or import a saved plan, in Settings. Your plan stays in this browser.</p>
      </div>
    </main>
  )
}
