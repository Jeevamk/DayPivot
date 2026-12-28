import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, Dialog, Field, IconButton, PRIORITIES, PRIORITY_LABEL } from '../../components/ui'
import { fromInput, toInput, uid } from '../../domain/time'
import type { Priority, Template, TemplateBlock } from '../../domain/types'
import { useCategories } from '../../store/selectors'
import { useData } from '../../store/useData'

export function TemplateEditor({ template, onClose }: { template: Template; onClose: () => void }) {
  const cats = useCategories()
  const [t, setT] = useState(template)
  const blocks = [...t.blocks].sort((a, b) => a.start - b.start)
  const set = (id: string, p: Partial<TemplateBlock>) => setT({ ...t, blocks: t.blocks.map((b) => (b.id === id ? { ...b, ...p } : b)) })
  const clash = blocks.some((b, i) => i > 0 && blocks[i - 1].start + blocks[i - 1].duration > b.start)
  const add = () => {
    const last = blocks.at(-1)
    const start = Math.min(last ? last.start + last.duration : 570, 1380)
    setT({ ...t, blocks: [...t.blocks, { id: uid(), title: 'New block', categoryId: cats.list[0].id, start, duration: 30, priority: 'medium', locked: false }] })
  }
  const valid = t.name.trim() && t.blocks.every((b) => b.title.trim() && b.duration > 0)
  return (
    <Dialog wide title="Edit template" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={() => { useData.getState().saveTemplate({ ...t, blocks }); onClose() }}>Save template</Button></>}>
      <Field label="Name"><input className="field" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></Field>
      {clash && <p className="mt-3 rounded-md bg-warn-bg px-3 py-2 text-warn-ink">Some blocks overlap. Days made from this template will need resolving.</p>}
      <ul className="mt-3 divide-y divide-line">
        {blocks.map((b) => (
          <li key={b.id} className="grid grid-cols-2 gap-2 py-3 sm:grid-cols-[7rem_7rem_minmax(0,1fr)_2rem]">
            <input type="time" step={900} className="field" aria-label={`${b.title} start`} value={toInput(b.start)} onChange={(e) => { const v = fromInput(e.target.value); if (v !== null) set(b.id, { start: v }) }} />
            <input type="time" step={900} className="field" aria-label={`${b.title} end`} value={toInput(Math.min(1439, b.start + b.duration))} onChange={(e) => { const v = fromInput(e.target.value); if (v !== null && v > b.start) set(b.id, { duration: v - b.start }) }} />
            <input className="field max-sm:col-span-2" aria-label="Block title" value={b.title} onChange={(e) => set(b.id, { title: e.target.value })} />
            <IconButton label={`Remove ${b.title}`} className="max-sm:order-last" onClick={() => setT({ ...t, blocks: t.blocks.filter((x) => x.id !== b.id) })}><Trash2 size={15} /></IconButton>
            <select className="field" aria-label={`${b.title} priority`} value={b.priority} onChange={(e) => set(b.id, { priority: e.target.value as Priority })}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select>
            <select className="field" aria-label={`${b.title} category`} value={b.categoryId} onChange={(e) => set(b.id, { categoryId: e.target.value })}>{cats.list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-(--primary)" checked={b.locked} onChange={(e) => set(b.id, { locked: e.target.checked })} />Locked</label>
          </li>
        ))}
      </ul>
      <Button className="mt-2" onClick={add}><Plus size={15} aria-hidden />Add block</Button>
    </Dialog>
  )
}
