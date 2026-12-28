/** Local calendar date, `YYYY-MM-DD`. */
export type DateKey = string
/** Minutes since local midnight. */
export type Minutes = number

export type Priority = 'urgent' | 'high' | 'medium' | 'low'
export type Status = 'pending' | 'in_progress' | 'completed' | 'skipped' | 'rescheduled'
export type ColorKey = 'blue' | 'orange' | 'aqua' | 'yellow' | 'magenta' | 'green' | 'violet' | 'red' | 'gray'

export interface Category {
  id: string
  name: string
  color: ColorKey
  /** Break categories never count toward completion or productive time. */
  isBreak?: boolean
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface Recurrence {
  /** Weekdays it repeats on, 0 = Sunday … 6 = Saturday. */
  days: number[]
}

export interface Task {
  id: string
  title: string
  categoryId: string
  description: string
  notes: string
  /** null date and start = the task is in the backlog. */
  date: DateKey | null
  start: Minutes | null
  /** Length of the calendar block. */
  duration: Minutes
  /** How long you think the work takes. Resizing a block does not change it. */
  estimate: Minutes
  priority: Priority
  status: Status
  /** Set when status is `completed`. */
  outcome: 'full' | 'partial' | null
  locked: boolean
  checklist: ChecklistItem[]
  deadline: DateKey | null
  recurrence: Recurrence | null
  seriesId: string | null
  templateBlockId: string | null
  /** On a `rescheduled` record: where the work went (null = backlog). */
  rescheduledTo: DateKey | null
  completedAt: number | null
  createdAt: number
  updatedAt: number
  /** Demo data that can be removed in Settings. */
  sample?: boolean
}

/** A stretch of actual work. Kept apart from tasks so replanning cannot alter it. */
export interface Session {
  id: string
  taskId: string
  title: string
  categoryId: string
  date: DateKey
  start: number
  end: number
  sample?: boolean
}

export interface Timer {
  taskId: string
  startedAt: number
}

export interface TemplateBlock {
  id: string
  title: string
  categoryId: string
  start: Minutes
  duration: Minutes
  priority: Priority
  locked: boolean
}

export interface Template {
  id: string
  name: string
  blocks: TemplateBlock[]
}

/** The blueprint new occurrences of a repeating task are made from. */
export interface Series {
  id: string
  recurrence: Recurrence
  from: DateKey
  blueprint: Pick<
    Task,
    'title' | 'categoryId' | 'description' | 'start' | 'duration' | 'estimate' | 'priority' | 'locked'
  > & { checklist: string[] }
}

/** Marks a date as prepared, so it is never generated twice. */
export interface DayRecord {
  date: DateKey
  templateId: string | null
  seriesIds: string[]
  /** Task ids generated for the day. */
  generated: string[]
}

export interface Settings {
  theme: 'system' | 'light' | 'dark'
  dayStart: Minutes
  dayEnd: Minutes
  streakTarget: number
  reminders: {
    taskStart: boolean
    upcoming: boolean
    upcomingLead: Minutes
    breaks: boolean
    focusBreak: boolean
    focusBreakEvery: Minutes
    desktop: boolean
  }
}

export interface AppData {
  version: 1
  tasks: Record<string, Task>
  sessions: Session[]
  timer: Timer | null
  series: Record<string, Series>
  days: Record<DateKey, DayRecord>
  templates: Template[]
  assignment: { weekday: string | null; weekend: string | null }
  categories: Category[]
  settings: Settings
}

export interface Slot {
  date: DateKey
  start: Minutes
  duration: Minutes
}

/** One proposed move. `to: null` sends the task to the backlog. */
export interface Change {
  taskId: string
  to: Slot | null
  /** New block length when it goes to the backlog. */
  duration?: Minutes
  reason: string
}

/** A task that no longer fits, waiting for you to pick where it goes. */
export interface Overflow {
  taskId: string
  duration: Minutes
  reason: string
  /** Free slot found on the next day, if there is one. */
  nextDay: Slot | null
  dest: 'nextDay' | 'backlog'
}

export interface Plan {
  changes: Change[]
  overflow: Overflow[]
}
