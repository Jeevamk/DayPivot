import type { AppData, Category, Priority, Settings, Task, Template, TemplateBlock } from './types'
import { uid } from './time'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'work', name: 'Work', color: 'blue' },
  { id: 'study', name: 'Study', color: 'orange' },
  { id: 'projects', name: 'Projects', color: 'yellow' },
  { id: 'personal', name: 'Personal', color: 'magenta' },
  { id: 'health', name: 'Health', color: 'green' },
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
const WEEKDAY: Row[] = [
  [9, 30, 90, 'Focused work', 'work', 'high'],
  [11, 0, 30, 'Messages and admin', 'work', 'medium'],
  [11, 30, 90, 'Study session', 'study', 'high'],
  [13, 0, 60, 'Lunch', 'break', 'low', true],
  [14, 0, 120, 'Project work', 'projects', 'medium'],
  [16, 0, 30, 'Tea break', 'break', 'low', true],
  [16, 30, 60, 'Review and practice', 'study', 'medium'],
  [17, 30, 60, 'Exercise', 'health', 'medium'],
  [18, 30, 90, 'Personal time', 'personal', 'low'],
  [20, 0, 60, 'Dinner', 'break', 'low', true],
  [21, 0, 30, 'Plan tomorrow', 'personal', 'medium'],
]
const WEEKEND: Row[] = [
  [10, 0, 60, 'Exercise', 'health', 'medium'],
  [11, 0, 90, 'Personal project', 'projects', 'medium'],
  [13, 0, 60, 'Lunch', 'break', 'low', true],
  [15, 0, 90, 'Home and errands', 'personal', 'medium'],
  [20, 0, 60, 'Dinner', 'break', 'low', true],
  [21, 0, 30, 'Plan the week', 'personal', 'medium'],
]
const blocks = (rows: Row[]): TemplateBlock[] =>
  rows.map(([h, m, duration, title, categoryId, priority, locked = false]) => ({
    id: uid(), title, categoryId, priority, locked, duration, start: h * 60 + m,
  }))

/** What a new user begins with: nothing planned, or an example timetable to edit. */
export type Starter = 'empty' | 'example'

export function createInitialData(starter: Starter = 'empty'): AppData {
  const example = starter === 'example'
  const templates: Template[] = example
    ? [
        { id: 'weekday', name: 'Weekday timetable', blocks: blocks(WEEKDAY) },
        { id: 'weekend', name: 'Weekend timetable', blocks: blocks(WEEKEND) },
      ]
    : []
  return {
    version: 1, tasks: {}, sessions: [], timer: null, series: {}, days: {}, templates,
    assignment: example ? { weekday: 'weekday', weekend: 'weekend' } : { weekday: null, weekend: null },
    categories: DEFAULT_CATEGORIES, settings: DEFAULT_SETTINGS,
  }
}

export const newTask = (p: Partial<Task> = {}): Task => {
  const now = Date.now()
  return {
    id: uid(), title: '', categoryId: DEFAULT_CATEGORIES[0].id, description: '', notes: '', date: null, start: null,
    duration: 60, estimate: p.duration ?? 60, priority: 'medium', status: 'pending', outcome: null, locked: false,
    checklist: [], deadline: null, recurrence: null, seriesId: null, templateBlockId: null,
    rescheduledTo: null, completedAt: null, createdAt: now, updatedAt: now, ...p,
  }
}
