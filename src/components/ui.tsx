import { useEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { Flag, X } from 'lucide-react'
import type { ColorKey, Priority, Status, Task } from '../domain/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export const colorVar = (c: ColorKey) => ({ '--c': `var(--c-${c})` }) as CSSProperties

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'ghost' | 'danger'; size?: 'sm' | 'md' }
export function Button({ variant = 'outline', size = 'md', className, ...p }: BtnProps) {
  return (
    <button
      type="button" {...p}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' ? 'h-7 px-2 text-[13px]' : 'h-9 px-3 text-sm',
        variant === 'primary' && 'bg-primary text-on-primary hover:opacity-88',
        variant === 'outline' && 'border border-line-strong bg-surface hover:bg-hover',
        variant === 'ghost' && 'text-ink-2 hover:bg-hover hover:text-ink',
        variant === 'danger' && 'border border-line-strong bg-surface text-danger hover:bg-hover',
        className,
      )}
    />
  )
}

export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button" aria-label={label} title={label} {...p}
      className={cx('inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40', className)}
    />
  )
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('flex min-w-0 flex-col gap-1', className)}>
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="text-[13px] text-ink-3">{hint}</span>}
    </label>
  )
}

export function Check({ label, checked, onChange, hint, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string; disabled?: boolean }) {
  return (
    <label className={cx('flex items-start gap-2.5 py-1', disabled && 'opacity-55')}>
      <input type="checkbox" className="mt-0.5 size-4 accent-(--primary)" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint && <span className="block text-[13px] text-ink-3">{hint}</span>}</span>
    </label>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex shrink-0 rounded-md border border-line bg-sunken p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cx('h-7 rounded px-2.5 text-[13px] font-medium whitespace-nowrap', o.value === value ? 'bg-surface text-ink ring-1 ring-line' : 'text-ink-2 hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Dialog({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const down = useRef(false)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])
  return (
    <dialog
      ref={ref} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onMouseDown={(e) => { down.current = e.target === ref.current }}
      onClick={(e) => { if (down.current && e.target === ref.current) onClose() }}
      className={cx(
        'm-auto max-h-[92dvh] w-full rounded-xl border border-line bg-surface p-0 max-sm:mb-0 max-sm:max-w-full max-sm:rounded-b-none',
        wide ? 'sm:max-w-2xl' : 'sm:max-w-lg',
      )}
    >
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line py-2.5 pr-2.5 pl-4">
          <h2 className="min-w-0 truncate text-[15px] font-semibold">{title}</h2>
          <IconButton label="Close" onClick={onClose}><X size={16} /></IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">{footer}</footer>}
      </div>
    </dialog>
  )
}

export function Meter({ value, max, label, color = 'var(--ink)' }: { value: number; max: number; label: string; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div role="img" aria-label={label} className="h-1.5 w-full overflow-hidden rounded-full bg-hover">
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

export const Dot = ({ color }: { color: ColorKey }) => <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: `var(--c-${color})` }} />

export const PRIORITY_LABEL: Record<Priority, string> = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' }
export const PRIORITIES = Object.keys(PRIORITY_LABEL) as Priority[]
export function PriorityTag({ p }: { p: Priority }) {
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap', p === 'urgent' ? 'font-medium text-danger' : p === 'high' ? 'font-medium text-ink' : 'text-ink-2')}>
      <Flag size={11} aria-hidden fill={p === 'urgent' || p === 'high' ? 'currentColor' : 'none'} />{PRIORITY_LABEL[p]}
    </span>
  )
}

export const STATUS_LABEL: Record<Status, string> = { pending: 'Pending', in_progress: 'In progress', completed: 'Completed', skipped: 'Skipped', rescheduled: 'Rescheduled' }
export const statusText = (t: Task, running = false) =>
  running ? 'Running' : t.status === 'in_progress' ? 'Paused' : t.status === 'completed' && t.outcome === 'partial' ? 'Partly completed' : STATUS_LABEL[t.status]

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-ink-2">
    <p className="font-medium text-ink">{title}</p>
    {children && <div className="mt-1 text-[13px]">{children}</div>}
  </div>
)
