# Themes

A theme is a whole layout, not a set of colours: it decides how the app is navigated and how the screens are arranged.
Themes let new designs be tried without taking the current one, "Plain", away from anyone, and be dropped when they do
not work well.

## Where things are

| Part | Where | Shared by all themes |
| --- | --- | --- |
| The list of themes, and Plain as the fallback | `src/mainview/themes.ts` | |
| The user's choice, kept on the computer | `src/mainview/lib/theme.ts` | yes |
| The choice in Settings | `src/mainview/components/ThemeSettings.svelte` | yes |
| What the screens load | `src/mainview/lib/screen-data.ts` | yes |
| A task and a log entry: loading, saving, what a form accepts | `src/mainview/lib/task-screen.ts`, `log-entry-screen.ts` | yes |
| A day's time, changed with one click | `src/mainview/lib/day-screen.ts` | yes, used by Workbench |
| The forms, and the lists on a task (history, files, related tasks, time) | `src/mainview/components/` | yes |
| Sign-in, settings, the assistant, About, the calendar, a log entry | `src/mainview/` | yes |
| Plain's frame: its navigation, tabs and open view | `src/mainview/PlainLayout.svelte` | no |
| Plain's other screens | `DashboardView`, `TodoView`, `TaskDetailsView` | no |
| Workbench | `src/mainview/workbench/` | no |

Both themes open the same views (`lib/views.ts`), so what was open stays open when the user switches. A theme can give a
view another name and shape: Workbench calls the dashboard "Day" and the to-do list "My work".

The shared parts are written with Tailwind's blue for what can be clicked and gray for the rest. A theme with other
colours gives those two scales new values inside its layout, as `workbench/workbench.css` does.

A theme never calls `redmineApi` itself. When it needs something that is not shared yet, move it out of Plain first.

## Decisions (2026-12-24)

- Stable is released with Plain only. New themes come to the unstable and canary builds first, marked "Preview".
- The app has two or three themes at most, because every new feature has to work in each of them.
- Once there are two, a new user chooses one before adding the first server, with Plain preselected. Users who already
  have the app stay on Plain and are told once that there are others. Everyone can switch in Settings.
- The app collects no usage data, so whether a theme stays is decided from what users say.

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

## Adding a theme

1. Write its layout and add it to `themesFor` in `src/mainview/themes.ts`, with `preview: true` until it is good enough for
   stable. The layout gets `windowView`: a view window shows that one view, without navigation.
2. Add an end-to-end spec for it, as `e2e/specs/workbench.spec.ts`.

## Removing a theme

Take it out of `themesFor`. Its users get Plain, because `themeById` falls back to it; tell them so once. Never use its id
again for another theme.

## Next

- The choice at the first start, with a small picture of each theme, and the one-time note to users who already have the
  app. Until then a theme is chosen in Settings.
- A month for Workbench that names tasks by their titles; it uses the shared calendar now, which shows their numbers.
- The keyboard-first design ("Keys") waits for what users say; its command line may fit every theme.
