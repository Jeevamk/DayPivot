import type { DateKey, Minutes } from './types'

export const STEP = 15
const pad = (n: number) => String(n).padStart(2, '0')

export const toKey = (d: Date): DateKey => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromKey = (k: DateKey): Date => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (k: DateKey, n: number): DateKey => {
  const d = fromKey(k)
  d.setDate(d.getDate() + n)
  return toKey(d)
}
export const diffDays = (a: DateKey, b: DateKey) =>
  Math.round((fromKey(a).getTime() - fromKey(b).getTime()) / 86_400_000)
export const weekday = (k: DateKey) => fromKey(k).getDay()
export const isWeekend = (k: DateKey) => weekday(k) === 0 || weekday(k) === 6
/** Monday of the week containing `k`. */
export const weekStart = (k: DateKey) => addDays(k, -((weekday(k) + 6) % 7))
export const weekOf = (k: DateKey) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(k), i))

export const minutesOf = (ms: number): Minutes => {
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60
}
export const snap = (m: Minutes) => Math.round(m / STEP) * STEP
export const ceilStep = (m: Minutes) => Math.ceil(m / STEP) * STEP
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export const fmtTime = (m: Minutes, bare = false) => {
  const h = Math.floor(m / 60) % 24
  const mm = Math.floor(m % 60)
  const t = `${h % 12 || 12}:${pad(mm)}`
  return bare ? t : `${t} ${h < 12 ? 'AM' : 'PM'}`
}
export const fmtRange = (start: Minutes, duration: Minutes) => {
  const end = start + duration
  const sameHalf = start < 720 === end < 720
  return `${fmtTime(start, sameHalf)}–${fmtTime(end)}`
}
export const fmtDur = (m: Minutes) => {
  const r = Math.round(m)
  const h = Math.floor(r / 60)
  const mm = r % 60
  return h ? (mm ? `${h}h ${mm}m` : `${h}h`) : `${mm}m`
}
export const fmtClock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  return `${h ? `${h}:` : ''}${h ? pad(Math.floor((s % 3600) / 60)) : Math.floor(s / 60)}:${pad(s % 60)}`
}
export const fmtDate = (k: DateKey, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  fromKey(k).toLocaleDateString('en-GB', o)
export const relDay = (k: DateKey, today: DateKey) => {
  const d = diffDays(k, today)
  return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : fmtDate(k)
}

export const toInput = (m: Minutes) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
export const fromInput = (s: string): Minutes | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(s.trim())
  if (!m) return null
  const v = +m[1] * 60 + +m[2]
  return v <= 1440 && +m[2] < 60 ? v : null
}
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
