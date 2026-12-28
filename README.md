# DayPivot

A local-first day planner: drag tasks around an hourly calendar, resolve overlaps, replan by priority, and track real time against the plan. React, TypeScript, Tailwind CSS and dnd-kit. No account and no server.

## Run it

Needs Node.js 22.12 or newer (an LTS release such as 22 or 24).

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run build` | Type-checks and builds a static site into `dist/` (host it anywhere) |
| `npm run preview` | Serves that build locally |
| `npm run build:single` | Builds one self-contained HTML file into `dist-single/` |
| `npm test` | Unit tests for scheduling, replanning, reports and import/export |
| `npm run test:e2e` | Browser tests with real drags. Run `npx playwright install chromium` once first, or use your own Chrome with `PW_CHANNEL=chrome` |

## Using it

- **First visit:** start empty, or with an example timetable you can edit. Templates and categories are in Settings.
- **Move:** drag a block. Drop it on a date in the strip above the calendar to change day, or on the Backlog in the side panel to unschedule it. On touch, press and hold first.
- **Resize:** drag a block's bottom edge. Everything snaps to 15 minutes.
- **Keyboard:** focus a block, then Space to pick up, arrows to move (left and right change the day), Enter to drop, Escape to cancel. Enter opens the task. Ctrl/Cmd+Z undoes, with Shift to redo.
- **Without dragging:** open a task and use the calendar icon, or Move in the Unfinished list.
- **Overlaps:** choose priority, shift, swap or a free slot. The list shows every move before you apply it.
- **Replan my day:** "Fewest changes" fits missed work in with as few moves as possible; "Priority first" reorders the rest of the day. "Leave as is" keeps one task out of it.

## Your data

Everything is in this browser's `localStorage` (`daypivot:data:v1`). Clearing site data deletes it, so export JSON from Settings now and then. Undo history lasts until the page is reloaded.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and how to add a backend.
