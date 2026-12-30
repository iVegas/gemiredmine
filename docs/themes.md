# Themes

A theme is a whole layout, not a set of colours: it decides how the app is navigated and how the screens are arranged.
Themes let new designs be tried without taking the current one, "Plain", away from anyone, and be dropped when they do
not work well.

## Where things are

| Part | Where | Shared by all themes |
| --- | --- | --- |
| The list of themes, and Plain as the fallback | `src/mainview/themes.ts` | |
| The user's choice, kept on the computer | `src/mainview/lib/theme.ts` | yes |
| The choice at the first start and in Settings | `src/mainview/ThemeChoice.svelte`, `src/mainview/components/ThemeSettings.svelte` | yes |
| The note to users who had the app before there was a choice | `src/mainview/ThemeNotice.svelte` | in Plain, which they have |
| What the screens load | `src/mainview/lib/screen-data.ts` | yes |
| A task and a log entry: loading, saving, what a form accepts | `src/mainview/lib/task-screen.ts`, `log-entry-screen.ts` | yes |
| The timers of tasks: counting, keeping them for the next start | `src/mainview/lib/timers.ts` | yes |
| The bar with the timers, choosing a task to start on, and a task's timer button | `TimerBar`, `TimerPicker`, `TimerButton` in `src/mainview/components/` | yes, each layout decides where they are |
| The line that says a plugin is recording | `src/mainview/components/PluginNotices.svelte` ([`plugins.md`](./plugins.md)) | yes, under the bar with the timers |
| A day's time, changed with one click | `src/mainview/lib/day-screen.ts` | yes, used by Workbench and Board |
| Tasks by status, and moving them | `src/mainview/lib/board-screen.ts` | yes, used by Board |
| For a theme without tabs: the tasks kept open, a task as a pane, the bar on a phone, the top of a view window | `src/mainview/lib/record-trail.ts`, `TaskPane`, `BottomBar`, `WindowHeader` in `src/mainview/components/` | yes, used by Workbench and Board |
| The forms, and the lists on a task (history, files, related tasks, time) | `src/mainview/components/` | yes |
| Sign-in, settings, the assistant, About, the calendar, a log entry | `src/mainview/` | yes |
| Plain's frame: its navigation, tabs and open view | `src/mainview/PlainLayout.svelte` | no |
| Plain's other screens | `DashboardView`, `TodoView`, `TaskDetailsView` | no |
| Workbench | `src/mainview/workbench/` | no |
| Board | `src/mainview/board/` | no |

All themes open the same views (`lib/views.ts`), so what was open stays open when the user switches. A theme can give a
view another name and shape: Workbench calls the dashboard "Day" and the to-do list
"My work", and Board shows its board for both.

The shared parts are written with Tailwind's blue for what can be clicked and gray for the rest. A theme with other
colours gives those two scales new values inside its layout, as `workbench/workbench.css` does.

A theme never calls `redmineApi` itself. When it needs something that is not shared yet, move it out of Plain first.

## Decisions (2026-12-24)

- Stable is released with Plain only. New themes come to the unstable and canary builds first, marked "Preview".
- The app has two or three themes at most, because every new feature has to work in each of them.
- Once there are two, a new user chooses one before adding the first server, with Plain preselected. Users who already
  have the app stay on Plain and are told once that there are others. Everyone can switch in Settings.
- The app collects no usage data, so whether a theme stays is decided from what users say.

## How a user comes to a theme

- **A first start** asks for a layout before the first server, with Plain chosen. It is a first start when there are no
  servers and no saved choice, and the servers did not fail to load.
- **A user who has servers and no saved choice** had the app before there was one. They stay on Plain and see a note above
  their work until they look at the layouts or keep Plain. Both save Plain as their choice, so the note does not come back.
- **With one theme** the app asks and tells nothing, and saves no choice. So the stable channel stays quiet until a second
  theme loses its `preview`, and then its users get the note without more code.

## The timer

Every theme has the timer bar (`TimerBar`) at the top, on every screen, also in a window of its own. It shows the timer that
runs, with a button that stops it, or a button that starts one, which offers the user's tasks (those with time logged in the
last week first) and finds any task by its number (`TimerPicker`). Control+Shift+S does the same: it stops the timer that runs, or
opens that choice. A task also has a button for its own timer. The bar is hidden only when there is no timer and the user is
not signed in to the server in use.

- **One runs at a time.** Starting another stops the first, which keeps its time. There is no separate pause: a stopped
  timer can be continued, logged or discarded.
- **Nothing is logged without a look.** Stopping opens the task with the hours, to the minute, in its usual log form. The
  day is the one the timer was last started on. Saving the entry clears the timer; a failed save keeps it.
- **A timer that runs is a start time, not a counter,** so it goes on while the app is closed or the computer sleeps. It is
  kept in local storage, like the theme, and goes between windows with the session (`SessionSnapshot`).
- `timers` in `src/mainview/lib/timers.ts` is the only place with this state. Other code reads that store.

## Workbench

The projects and places on the left, and the task list beside the open task. It is a preview: `themesFor` leaves it out
of the stable channel.

- **Widths.** From 960 pixels the list and the task are side by side, which fits the app's first window (1024 by 768).
  From 768 pixels one of them is shown. Below that, on a phone, the places move to a bar at the bottom.
- **No tabs.** The last 8 tasks and log entries stay in the page, so that text typed in one is not lost. A view cannot be
  dragged out into a window of its own; one that already has a window keeps it, in this theme's look.
- **Day** is the home screen. Redmine keeps the day and the hours of an entry, not the time of day, so a block has a size
  and no clock. A day is filled up to the hours set in Settings (8 at first), and Saturday and Sunday to nothing.
- **One click** on +0:30 or +1:00 adds to the entry the task already has that day, or makes one. A new entry gets the
  activity last used for the task, else the one last used in that week, else the server's first. A server that wants a
  comment refuses it, and the screen says so; the task's own form has the comment field.
- **Status and priority** change in place. Redmine answers a change that the user's role does not allow as if it had
  worked, so the task is read again and the screen says when the old value stayed.

## Board

The user's open tasks as cards, in a column for each status in the order of the server. It is a preview, like Workbench.

- **Columns.** A status without a task is a narrow strip, and so is one that closes a task: both are there to drop a card
  on. A closed task leaves the board, because the board shows open tasks; the message about the move has an Undo.
- **Moving.** A card is dragged with a mouse or a pen, or moved with its "Move" button, which is the way for the keyboard,
  screen readers and fingers (a finger scrolls the board). Dragging follows pointer events and not the browser's own drag
  and drop, which differs between webviews (`lib/card-drag.ts`).
- **What Redmine allows.** Redmine's API does not say which statuses a role may set, so every one is offered. The card moves
  at once, the task is read again, and the card goes back with a message when Redmine refused or silently kept the status.
- **Widths.** From 960 pixels an open task stands beside the board, from 768 pixels in its place. Below that, on a phone,
  one status is shown at a time and the places are at the bottom.
- **Time.** +0:30 on a card logs half an hour today, by the same rules as in Workbench. The bar at the top counts the day.

## Adding a theme

1. Write its layout, with `TimerBar` on every screen and `PluginNotices` in the main window, and add it to `themesFor` in `src/mainview/themes.ts`, with `preview: true` until it is good enough for
   stable, and draw its picture (240 by 150, in its own fixed colours) as `PlainPicture.svelte` does. The layout gets `windowView`: a view window shows that one view, without navigation.
2. Add an end-to-end spec for it, as `e2e/specs/workbench.spec.ts`.

## Removing a theme

Take it out of `themesFor`. Its users get Plain, because `themeById` falls back to it; tell them so once. Never use its id
again for another theme.

## Next

- A month for Workbench that names tasks by their titles; it uses the shared calendar now, which shows their numbers.
- What users say about Workbench and Board decides which of them stays: there are three themes now, the most there should be.
- The keyboard-first design ("Keys") waits for what users say; its command line may fit every theme.
