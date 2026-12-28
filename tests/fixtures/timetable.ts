import { createInitialData } from '../../src/domain/seed'
import type { AppData, Category, Priority, TemplateBlock } from '../../src/domain/types'

/** A full, realistic day for the tests. The app itself never ships this. */
const CATEGORIES: Category[] = [
  { id: 'job', name: 'Job search', color: 'blue' },
  { id: 'psc', name: 'PSC', color: 'orange' },
  { id: 'interview', name: 'Interview prep', color: 'aqua' },
  { id: 'project', name: 'Projects', color: 'yellow' },
  { id: 'personal', name: 'Personal', color: 'magenta' },
  { id: 'security', name: 'Cybersecurity', color: 'violet' },
  { id: 'break', name: 'Breaks', color: 'gray', isBreak: true },
]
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
const blocks = (day: string): TemplateBlock[] =>
  TIMETABLE.map(([h, m, duration, title, categoryId, priority, locked = false], i) => ({
    id: `${day}-${i}`, title, categoryId, priority, locked, duration, start: h * 60 + m,
  }))

export const timetableData = (): AppData => ({
  ...createInitialData(),
  categories: CATEGORIES,
  templates: [
    { id: 'weekday', name: 'Weekday timetable', blocks: blocks('weekday') },
    { id: 'weekend', name: 'Weekend timetable', blocks: blocks('weekend') },
  ],
  assignment: { weekday: 'weekday', weekend: 'weekend' },
})
