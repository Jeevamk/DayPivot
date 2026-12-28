import { parseData } from '../domain/transfer'
import type { Repository } from './repository'

const KEY = 'daypivot:data:v1'
// The key used when the app was called DayFlow. Read only when KEY is empty, so older plans carry over.
const LEGACY_KEY = 'dayflow:data:v1'

export const localStorageRepository: Repository = {
  async load() {
    let raw: string | null = null
    try { raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY) } catch { return null }
    if (!raw) return null
    try {
      return parseData(JSON.parse(raw))
    } catch (err) {
      // Keep the unreadable copy so it can be recovered by hand.
      try { localStorage.setItem(`${KEY}:unreadable`, raw) } catch { /* full */ }
      console.error('DayPivot: saved data could not be read', err)
      return null
    }
  },
  async save(data) {
    localStorage.setItem(KEY, JSON.stringify(data))
  },
  subscribe(onChange) {
    const listener = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue) return
      try { onChange(parseData(JSON.parse(e.newValue))) } catch { /* ignore a bad write */ }
    }
    addEventListener('storage', listener)
    return () => removeEventListener('storage', listener)
  },
}
