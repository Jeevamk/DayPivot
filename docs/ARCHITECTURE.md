# Architecture

```
src/
  domain/      Pure TypeScript. No React, DOM or storage.
    types.ts        data model
    time.ts         dates, minutes, formatting
    scheduler.ts    overlaps, gaps, conflict resolution
    replan.ts       Replan My Day
    recurrence.ts   preparing days from templates and repeating tasks
    analytics.ts    completion, planned/actual, streaks
    transfer.ts     JSON and CSV import/export, validation
    seed.ts         what a new user starts with (empty or example)
    sample.ts       made-up history for the reports
  data/        Repository interface and its localStorage implementation
  store/       useData (saved state and actions), useUI (transient state), history (undo)
  hooks/       clock, theme, reminders, downloads
  components/  shared controls and charts
  features/    one folder per area of the app
```

Dependencies point downwards: features use the store, the store uses domain and data, and domain uses nothing.

## Data model

| Type | Role |
|---|---|
| `Task` | A block on the calendar, or in the backlog when `date` is `null` |
| `Session` | A stretch of real work. Holds its own title and category, so it outlives the task |
| `Template` | A named list of blocks, assigned to weekdays or weekends |
| `Series` | The rule and blueprint for a repeating task |
| `DayRecord` | Marks a date as prepared, so it is generated once |
| `Settings`, `Category`, `Timer` | Preferences, colours, the running timer |

Times are minutes since midnight and dates are local `YYYY-MM-DD` strings, which avoids time zone shifts.

## Rules worth knowing

- **What can move by itself:** only unlocked, pending blocks. Locked, completed, skipped and in-progress blocks are fixed. The one exception is an in-progress task whose time has ended, which Replan may suggest moving.
- **History stays put:** moving a task off a past day, or off a day with recorded time, leaves a `rescheduled` record there and continues as a copy.
- **Score:** priority (urgent 100, high 60, medium 30, low 10), plus deadline (overdue 60, today 50, tomorrow 30, within 3 days 15), plus 15 if started.
- **Fewest changes:** a task takes the nearest free gap. If there is none, it may displace only lower-scored tasks, which then look for room themselves. What is left over goes to the next day's free time or the backlog, whichever you choose.
- **Undo** records field-level differences, so undoing a move never rolls back a timer or a note.
- **Completion** ignores breaks and rescheduled records. Partly completed counts half. Time passing never completes anything.

## Adding a NestJS and MongoDB backend

1. Implement `Repository` (`src/data/repository.ts`) with `fetch`, and swap the export in `src/data/index.ts`. The store and UI stay as they are.
2. `save` receives the whole `AppData`. That suits a single `PUT /me/planner` to begin with. For several devices, compare with the last saved copy and send only changed tasks, using `updatedAt` to settle conflicts.
3. Suggested collections: `tasks` (index `userId, date`), `sessions` (index `userId, date`), `templates`, `series`, `days`, `settings`.
4. `src/domain` has no browser dependencies, so NestJS can import it to validate schedules or replan on the server.
