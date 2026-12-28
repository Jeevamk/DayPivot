import type { AppData, Category, Priority, Settings, Task, Template, TemplateBlock } from './types'
import { uid } from './time'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'job', name: 'Job search', color: 'blue' },
  { id: 'psc', name: 'PSC', color: 'orange' },
  { id: 'interview', name: 'Interview prep', color: 'aqua' },
  { id: 'project', name: 'Projects', color: 'yellow' },
  { id: 'personal', name: 'Personal', color: 'magenta' },
  { id: 'security', name: 'Cybersecurity', color: 'violet' },
  { id: 'break', name: 'Breaks', color: 'gray', isBreak: true },
]

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  dayStart: 9 * 60 + 30,
  dayEnd: 22 * 60,
  streakTarget: 60,
  reminders: {
    taskStart: true, upcoming: true, upcomingLead: 10, breaks: true,
    focusBreak: false, focusBreakEvery: 50, desktop: false,
  },
}

type Row = [h: number, m: number, minutes: number, title: string, category: string, priority: Priority, locked?: boolean]
const TIMETABLE: Row[] = [
  [9, 30, 75, 'Job applications', 'job', 'high'],
  [10, 45, 120, 'PSC preparation', 'psc', 'high'],
  [12, 45, 60, 'Lunch and rest', 'break', 'low', true],
  [13, 45, 60, 'SQL practice', 'interview', 'medium'],
  [14, 45, 90, 'MERN interview preparation', 'interview', 'high'],
  [16, 15, 30, 'Tea break', 'break', 'low', true],
  [16, 45, 60, 'Cybersecurity / SOC preparation', 'security', 'medium'],
  [17, 45, 45, 'Exercise and personal time', 'personal', 'low'],
  [18, 30, 90, 'Tournanode project', 'project', 'medium'],
  [20, 0, 60, 'Dinner and rest', 'break', 'low', true],
  [21, 0, 30, 'Job follow-ups', 'job', 'medium'],
  [21, 30, 30, 'PSC revision', 'psc', 'medium'],
]
const blocks = (): TemplateBlock[] =>
  TIMETABLE.map(([h, m, duration, title, categoryId, priority, locked = false]) => ({
    id: uid(), title, categoryId, priority, locked, duration, start: h * 60 + m,
  }))

export function createInitialData(): AppData {
  const templates: Template[] = [
    { id: 'weekday', name: 'Weekday timetable', blocks: blocks() },
    { id: 'weekend', name: 'Weekend timetable', blocks: blocks() },
  ]
  return {
    version: 1, tasks: {}, sessions: [], timer: null, series: {}, days: {}, templates,
    assignment: { weekday: 'weekday', weekend: 'weekend' },
    categories: DEFAULT_CATEGORIES, settings: DEFAULT_SETTINGS,
  }
}

export const newTask = (p: Partial<Task> = {}): Task => {
  const now = Date.now()
  return {
    id: uid(), title: '', categoryId: 'job', description: '', notes: '', date: null, start: null,
    duration: 60, estimate: p.duration ?? 60, priority: 'medium', status: 'pending', outcome: null, locked: false,
    checklist: [], deadline: null, recurrence: null, seriesId: null, templateBlockId: null,
    rescheduledTo: null, completedAt: null, createdAt: now, updatedAt: now, ...p,
  }
}
