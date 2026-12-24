# Themes

A theme is a whole layout, not a set of colours: it decides how the app is navigated and how the screens are arranged.
Themes let new designs be tried without taking the current one, "Plain", away from anyone, and be dropped when they do
not work well.

## Where things are

| Part | Where | Shared by all themes |
| --- | --- | --- |
| The list of themes, and Plain as the fallback | `src/mainview/themes.ts` | |
| The user's choice, kept on the computer | `src/mainview/lib/theme.ts` | yes |
| What the screens load | `src/mainview/lib/screen-data.ts` | yes |
| A task and a log entry: loading, saving, what a form accepts | `src/mainview/lib/task-screen.ts`, `log-entry-screen.ts` | yes |
| The forms | `src/mainview/components/` (`LogTimeForm`, `EditTaskForm`, `EditLogEntryForm`) | yes |
| Sign-in, settings, the assistant, About | `src/mainview/` | yes |
| Plain's frame: its navigation, tabs and open view | `src/mainview/PlainLayout.svelte` | no |
| Plain's screens | `DashboardView`, `CalendarView`, `TodoView`, `TaskDetailsView`, `LogEntryView` | no |

A theme never calls `redmineApi` itself. When it needs something that is not shared yet, move it out of Plain first.

## Decisions (2026-12-24)

- Stable is released with Plain only. New themes come to the unstable and canary builds first, marked "Preview".
- The app has two or three themes at most, because every new feature has to work in each of them.
- Once there are two, a new user chooses one before adding the first server, with Plain preselected. Users who already
  have the app stay on Plain and are told once that there are others. Everyone can switch in Settings.
- The app collects no usage data, so whether a theme stays is decided from what users say.

## Adding a theme

1. Write its layout and add it to `THEMES` in `src/mainview/themes.ts`. The layout gets `windowView`: a view window shows
   that one view, without navigation.
2. With the second theme, add the choice to Settings and to the first start, and send the choice to view windows that are
   already open (`SessionSnapshot` in `src/shared/window-contract.ts`); until then they read it when they open.

## Removing a theme

Take it out of `THEMES`. Its users get Plain, because `themeById` falls back to it; tell them so once. Never use its id
again for another theme.

## Next

A theme with the projects, the task list and the open task side by side ("Workbench"), whose home screen is the day to
fill with time ("Day"). The keyboard-first design ("Keys") waits for what users say; its command line may fit every theme.
