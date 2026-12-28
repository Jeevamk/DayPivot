import { useRef, useState, type ReactNode } from 'react'
import { Download, Plus, Trash2, Upload } from 'lucide-react'
import { Button, Check, cx, Field, IconButton, Segmented } from '../../components/ui'
import { isScheduled, tasksOn } from '../../domain/scheduler'
import { fromCSV, parseData, toCSV } from '../../domain/transfer'
import { fmtDate, fmtDur, fromInput, relDay, toInput, toKey, uid } from '../../domain/time'
import type { ColorKey, Settings, Template } from '../../domain/types'
import { download } from '../../hooks/download'
import { pickData, useData } from '../../store/useData'
import { useUI } from '../../store/useUI'
import { TemplateEditor } from './TemplateEditor'

const COLORS: ColorKey[] = ['blue', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'violet', 'red', 'gray']
const Section = ({ title, text, children }: { title: string; text?: string; children: ReactNode }) => (
  <section className="grid gap-x-8 gap-y-3 border-t border-line py-6 md:grid-cols-[14rem_minmax(0,1fr)]">
    <div><h2 className="font-semibold">{title}</h2>{text && <p className="mt-0.5 text-[13px] text-ink-2">{text}</p>}</div><div className="min-w-0 space-y-3">{children}</div>
  </section>
)

export function SettingsView() {
  const s = useData()
  const { open, toast } = useUI.getState()
  const date = useUI((u) => u.date)
  const [editing, setEditing] = useState<Template | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const today = toKey(new Date())
  const day = date < today ? today : date
  const r = s.settings.reminders
  const setR = (p: Partial<Settings['reminders']>) => s.setSettings({ reminders: { ...r, ...p } })
  const inUse = (id: string) => Object.values(s.tasks).some((t) => t.categoryId === id) || s.templates.some((t) => t.blocks.some((b) => b.categoryId === id))
  const hasSample = Object.values(s.tasks).some((t) => t.sample)

  const saveDay = () => {
    const blocks = tasksOn(s.tasks, day).filter((t) => isScheduled(t) && t.status !== 'rescheduled')
      .map((t) => ({ id: uid(), title: t.title, categoryId: t.categoryId, start: t.start, duration: t.duration, priority: t.priority, locked: t.locked }))
    setEditing({ id: uid(), name: `${fmtDate(day, { weekday: 'long' })} plan`, blocks })
  }
  const desktop = async (on: boolean) => {
    if (!on) return setR({ desktop: false })
    if (!('Notification' in window)) return toast('This browser does not support notifications.', { tone: 'error' })
    let p: NotificationPermission = 'denied'
    try { p = await Notification.requestPermission() } catch { /* blocked by the page host */ }
    if (p === 'granted') setR({ desktop: true })
    else toast('Notifications are blocked for this page. In-app reminders still work.', { tone: 'error' })
  }
  const save = async (kind: 'json' | 'csv') => {
    try {
      if (kind === 'json') await download(`daypivot-${today}.json`, JSON.stringify(pickData(useData.getState()), null, 2), 'application/json')
      else await download(`daypivot-${today}.csv`, toCSV(useData.getState()), 'text/csv')
    } catch { toast('The file was not saved.', { tone: 'error' }) }
  }
  const load = async (f: File) => {
    try {
      const text = await f.text()
      if (/\.csv$/i.test(f.name)) {
        const { tasks, skipped } = fromCSV(text, s.categories)
        if (!tasks.length) throw new Error('No tasks found in that file.')
        s.importTasks(tasks)
        if (skipped) toast(`${skipped} rows without a title were left out.`)
        return
      }
      let raw: unknown
      try { raw = JSON.parse(text) } catch { throw new Error('That file is not valid JSON.') }
      const data = parseData(raw)
      open({ kind: 'confirm', title: 'Import data', body: `The file has ${Object.keys(data.tasks).length} tasks. Merge them with what you have, or replace everything? Replacing cannot be undone.`, actions: [
        { label: 'Merge', run: () => { s.importAll(data, 'merge'); toast('Data merged') } },
        { label: 'Replace everything', danger: true, run: () => { s.importAll(data, 'replace'); useData.getState().ensureDay(today); toast('Data replaced') } },
      ] })
    } catch (e) { toast(e instanceof Error ? e.message : 'That file could not be read.', { tone: 'error' }) }
  }

  return (
    <div className="h-full overflow-y-auto p-4 pb-24 sm:p-6"><div className="max-w-4xl">
      <h1 className="mb-4 text-lg font-semibold">Settings</h1>
      <Section title="Templates" text="A new day is filled from its template the first time you open it. Past days never change.">
        <div className="grid gap-3 sm:grid-cols-2">
          {(['weekday', 'weekend'] as const).map((k) => <Field key={k} label={k === 'weekday' ? 'Monday to Friday' : 'Saturday and Sunday'}>
            <select className="field" value={s.assignment[k] ?? ''} onChange={(e) => s.assign({ [k]: e.target.value || null })}><option value="">Start empty</option>{s.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>)}
        </div>
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {s.templates.map((t) => <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <span className="mr-auto min-w-0"><span className="block truncate font-medium">{t.name}</span><span className="num text-[13px] text-ink-2">{t.blocks.length} blocks, {fmtDur(t.blocks.reduce((n, b) => n + b.duration, 0))}</span></span>
            <Button size="sm" onClick={() => s.applyTemplate(day, t.id)}>Apply to {relDay(day, today).toLowerCase()}</Button><Button size="sm" onClick={() => setEditing(t)}>Edit</Button>
            <IconButton label={`Delete ${t.name}`} onClick={() => open({ kind: 'confirm', title: 'Delete template', body: `Delete “${t.name}”? Days already made from it stay as they are.`, actions: [{ label: 'Delete', danger: true, run: () => s.deleteTemplate(t.id) }] })}><Trash2 size={15} /></IconButton>
          </li>)}
        </ul>
        <Button onClick={saveDay}><Plus size={15} aria-hidden />Save {relDay(day, today).toLowerCase()} as a template</Button>
      </Section>
      <Section title="Reminders" text="Shown while DayPivot is open in a tab.">
        <Check label="When a task starts" checked={r.taskStart} onChange={(taskStart) => setR({ taskStart })} />
        <div className="flex flex-wrap items-center gap-x-4"><Check label="Before a task starts" checked={r.upcoming} onChange={(upcoming) => setR({ upcoming })} /><select aria-label="How long before" className="field !w-auto" disabled={!r.upcoming} value={r.upcomingLead} onChange={(e) => setR({ upcomingLead: +e.target.value })}>{[5, 10, 15, 30].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></div>
        <Check label="When a scheduled break starts" checked={r.breaks} onChange={(breaks) => setR({ breaks })} />
        <div className="flex flex-wrap items-center gap-x-4"><Check label="After focusing for a while" checked={r.focusBreak} onChange={(focusBreak) => setR({ focusBreak })} /><select aria-label="Focus length before a break" className="field !w-auto" disabled={!r.focusBreak} value={r.focusBreakEvery} onChange={(e) => setR({ focusBreakEvery: +e.target.value })}>{[25, 50, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></div>
        <Check label="Also as desktop notifications" hint="Your browser will ask for permission" checked={r.desktop} onChange={desktop} />
      </Section>
      <Section title="Day and appearance">
        <div><Segmented label="Theme" value={s.settings.theme} onChange={(theme) => s.setSettings({ theme })} options={[{ value: 'system', label: 'Match device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Day starts"><input type="time" step={900} className="field" value={toInput(s.settings.dayStart)} onChange={(e) => { const v = fromInput(e.target.value); if (v !== null && v < s.settings.dayEnd) s.setSettings({ dayStart: v }) }} /></Field>
          <Field label="Day ends"><input type="time" step={900} className="field" value={toInput(Math.min(1439, s.settings.dayEnd))} onChange={(e) => { const v = fromInput(e.target.value); if (v !== null && v > s.settings.dayStart) s.setSettings({ dayEnd: v }) }} /></Field>
          <Field label="Streak target"><select className="field" value={s.settings.streakTarget} onChange={(e) => s.setSettings({ streakTarget: +e.target.value })}>{[40, 50, 60, 70, 80, 100].map((p) => <option key={p} value={p}>{p}% of the plan</option>)}</select></Field>
        </div>
      </Section>
      <Section title="Categories" text="Break categories are left out of completion and worked time.">
        <ul className="space-y-2">{s.categories.map((c) => {
          const set = (p: Partial<typeof c>) => s.setCategories(s.categories.map((x) => (x.id === c.id ? { ...x, ...p } : x)))
          return <li key={c.id} className="flex flex-wrap items-center gap-2">
            <input aria-label="Category name" className="field !w-44" value={c.name} onChange={(e) => set({ name: e.target.value })} />
            <div role="group" aria-label={`Colour for ${c.name}`} className="flex gap-1">{COLORS.map((k) => <button key={k} type="button" aria-label={k} aria-pressed={c.color === k} onClick={() => set({ color: k })} className={cx('size-6 rounded-md', c.color === k && 'ring-2 ring-ink ring-offset-2 ring-offset-bg')} style={{ background: `var(--c-${k})` }} />)}</div>
            <label className="ml-1 flex items-center gap-1.5 text-[13px]"><input type="checkbox" className="size-4 accent-(--primary)" checked={!!c.isBreak} onChange={(e) => set({ isBreak: e.target.checked })} />Break</label>
            <IconButton label={inUse(c.id) ? `${c.name} is in use` : `Delete ${c.name}`} disabled={inUse(c.id) || s.categories.length < 2} onClick={() => s.setCategories(s.categories.filter((x) => x.id !== c.id))}><Trash2 size={15} /></IconButton>
          </li>
        })}</ul>
        <Button onClick={() => s.setCategories([...s.categories, { id: uid(), name: 'New category', color: 'green' }])}><Plus size={15} aria-hidden />Add category</Button>
      </Section>
      <Section title="Your data" text="Saved only in this browser. Export a copy now and then to be safe.">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => save('json')}><Download size={15} aria-hidden />Export JSON</Button><Button onClick={() => save('csv')}><Download size={15} aria-hidden />Export CSV</Button>
          <Button onClick={() => file.current?.click()}><Upload size={15} aria-hidden />Import file</Button>
          <input ref={file} type="file" accept=".json,.csv" className="hidden" aria-label="Import file" onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = '' }} />
        </div>
        <p className="text-[13px] text-ink-3">JSON holds everything, including time records and templates. CSV holds tasks only.</p>
        {hasSample ? <Button variant="danger" onClick={s.removeSample}>Remove sample history</Button> : <Button onClick={s.loadSample}>Add two weeks of sample history</Button>}
      </Section>
      {editing && <TemplateEditor key={editing.id} template={editing} onClose={() => setEditing(null)} />}
    </div></div>
  )
}
