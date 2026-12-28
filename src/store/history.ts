import type { AppData } from '../domain/types'

/**
 * Undo stores only what a change touched, field by field. Undoing a move
 * therefore never rolls back a timer you started or a note you wrote since.
 */
type Maps = Pick<AppData, 'tasks' | 'series' | 'days'>
type MapKey = keyof Maps
type Delta = Record<string, { before?: object; after?: object }>
export interface HistoryEntry {
  label: string
  deltas: Record<MapKey, Delta>
}
const KEYS: MapKey[] = ['tasks', 'series', 'days']

export function diff(label: string, a: Maps, b: Maps): HistoryEntry {
  const deltas = {} as Record<MapKey, Delta>
  for (const k of KEYS) {
    const d: Delta = {}
    if (a[k] !== b[k])
      for (const id of new Set([...Object.keys(a[k]), ...Object.keys(b[k])]))
        if (a[k][id] !== b[k][id]) d[id] = { before: a[k][id], after: b[k][id] }
    deltas[k] = d
  }
  return { label, deltas }
}

export function replay(cur: Maps, h: HistoryEntry, dir: 'undo' | 'redo'): Maps {
  const out = { ...cur } as Record<MapKey, Record<string, object>>
  for (const k of KEYS) {
    const map = { ...(cur[k] as Record<string, object>) }
    for (const [id, { before, after }] of Object.entries(h.deltas[k])) {
      const from = (dir === 'undo' ? after : before) as Record<string, unknown> | undefined
      const to = (dir === 'undo' ? before : after) as Record<string, unknown> | undefined
      if (!to) delete map[id]
      else if (!map[id] || !from) map[id] = to
      else {
        const patch: Record<string, unknown> = {}
        for (const f of new Set([...Object.keys(from), ...Object.keys(to)])) if (from[f] !== to[f]) patch[f] = to[f]
        map[id] = { ...map[id], ...patch }
      }
    }
    out[k] = map
  }
  return out as unknown as Maps
}
