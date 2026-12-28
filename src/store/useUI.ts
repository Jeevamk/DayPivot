import { create } from 'zustand'
import { toKey } from '../domain/time'
import type { DateKey, Minutes, Slot, Task } from '../domain/types'

export type View = 'dashboard' | 'planner' | 'week' | 'backlog' | 'analytics' | 'settings'
export type Modal =
  | { kind: 'task'; task: Task; isNew: boolean }
  | { kind: 'move'; taskId: string }
  | { kind: 'conflict'; task: Task; slot: Slot; label: string }
  | { kind: 'replan'; date: DateKey }
  | { kind: 'focus' }
  | { kind: 'confirm'; title: string; body: string; actions: { label: string; danger?: boolean; run: () => void }[] }
export interface Toast { id: number; text: string; action?: { label: string; run: () => void }; tone?: 'error' | 'reminder' }
export interface DragState { taskId: string; date: DateKey | null; start: Minutes | null; duration: Minutes; over: 'day' | 'chip' | 'backlog' | null; keyboard?: boolean }

interface UIState {
  view: View
  date: DateKey
  panelOpen: boolean
  modal: Modal | null
  toasts: Toast[]
  drag: DragState | null
  announcement: string
  saveError: boolean
  /** This browser has no saved plan yet, so ask how to begin. */
  setup: boolean
  setView: (view: View) => void
  setDate: (date: DateKey) => void
  open: (modal: Modal) => void
  close: () => void
  toast: (text: string, o?: Omit<Toast, 'id' | 'text'>) => void
  dismiss: (id: number) => void
  setDrag: (drag: DragState | null) => void
  announce: (announcement: string) => void
}

const VIEW_KEY = 'daypivot:view'
const VIEWS: View[] = ['dashboard', 'planner', 'week', 'backlog', 'analytics', 'settings']
const savedView = (): View => {
  try {
    const v = localStorage.getItem(VIEW_KEY) as View
    return VIEWS.includes(v) ? v : 'planner'
  } catch { return 'planner' }
}
let nextToast = 1

export const useUI = create<UIState>()((set, get) => ({
  view: savedView(), date: toKey(new Date()), panelOpen: false, modal: null, toasts: [], drag: null, announcement: '', saveError: false, setup: false,
  setView: (view) => {
    try { localStorage.setItem(VIEW_KEY, view) } catch { /* private mode */ }
    set({ view, panelOpen: false })
  },
  setDate: (date) => set({ date }),
  open: (modal) => set({ modal }),
  close: () => set({ modal: null }),
  toast: (text, o) => {
    const id = nextToast++
    set({ toasts: [...get().toasts.slice(-2), { id, text, ...o }] })
    setTimeout(() => get().dismiss(id), o?.tone === 'reminder' ? 15_000 : 7_000)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  setDrag: (drag) => set({ drag }),
  announce: (announcement) => set({ announcement }),
}))
