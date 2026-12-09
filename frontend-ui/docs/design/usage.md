# Usage

This file records how the app uses its tokens and its type today. It changes nothing.

Every table here comes from one command, run from the worktree root.

| Command | Produces |
|---|---|
| `python -I -X utf8 frontend-ui/docs/design/usage_report.py` | Every table and count line in this file |
| `python -I -X utf8 frontend-ui/docs/design/usage_report.py --check` | Exit 1 when a table here no longer matches the code, a `var(--font-mono)` use has no classification, or a CSS module has no screen group |

Paths are relative to `frontend-ui/src/src/`. Tests are left out everywhere. The specimen page (`specimen/`) is source, so it is counted.

## 1. Token use

A token's "Files" are the files outside `tokens.css` that read it, through `var()` in CSS or through `var()` or `getPropertyValue()` in TS. "CSS declarations" counts declarations outside `tokens.css` whose value reads it. "Read by tokens" names the tokens in `tokens.css` whose value reads it. The 105 names come from `tokens.json`.

| Token | Files | CSS declarations | TS references | Read by tokens |
|---|---|---|---|---|
| `--bg-app` | 6 | 6 | 0 | - |
| `--bg-main` | 14 | 22 | 0 | - |
| `--bg-panel` | 30 | 40 | 1 | - |
| `--bg-elevated` | 41 | 52 | 0 | - |
| `--bg-subtle` | 39 | 61 | 1 | - |
| `--bg-inset` | 2 | 1 | 1 | - |
| `--bg-hover` | 33 | 44 | 0 | - |
| `--bg-active` | 8 | 8 | 0 | - |
| `--bg-knob` | 1 | 1 | 0 | - |
| `--ink-on-light` | 2 | 1 | 1 | - |
| `--ink-on-dark` | 1 | 0 | 1 | - |
| `--border` | 66 | 165 | 0 | `--shadow-card`, `--shadow-modal`, `--shadow-popover` |
| `--border-strong` | 32 | 43 | 0 | `--shadow-modal`, `--shadow-popover` |
| `--border-control` | 6 | 8 | 0 | - |
| `--text-main` | 76 | 212 | 1 | - |
| `--text-muted` | 68 | 205 | 1 | - |
| `--text-dim` | 57 | 129 | 5 | - |
| `--text-on-accent` | 15 | 16 | 0 | - |
| `--accent` | 46 | 69 | 8 | `--accent-soft`, `--accent-softer`, `--focus-ring` |
| `--accent-strong` | 2 | 2 | 0 | - |
| `--accent-hover` | 3 | 3 | 0 | - |
| `--accent-text` | 32 | 42 | 0 | - |
| `--switch-on` | 1 | 1 | 0 | - |
| `--success` | 22 | 21 | 6 | `--drag-free`, `--success-soft` |
| `--warning` | 15 | 17 | 3 | `--warning-soft` |
| `--error` | 35 | 57 | 5 | `--drag-conflict`, `--error-soft` |
| `--info` | 10 | 16 | 1 | `--info-soft` |
| `--overlay-scrim` | 8 | 9 | 0 | - |
| `--accent-soft` | 24 | 28 | 0 | - |
| `--accent-softer` | 13 | 14 | 0 | - |
| `--success-soft` | 5 | 5 | 0 | - |
| `--warning-soft` | 4 | 6 | 0 | - |
| `--error-soft` | 18 | 21 | 0 | - |
| `--info-soft` | 4 | 5 | 0 | - |
| `--drag-free` | 1 | 0 | 3 | - |
| `--drag-conflict` | 1 | 0 | 3 | - |
| `--font-sans` | 5 | 5 | 2 | `--font-numeric` |
| `--font-display` | 19 | 25 | 1 | - |
| `--font-reading` | 4 | 3 | 1 | - |
| `--font-mono` | 22 | 34 | 1 | - |
| `--font-numeric` | 23 | 29 | 1 | - |
| `--text-2xs` | 23 | 42 | 0 | - |
| `--text-xs` | 60 | 130 | 0 | - |
| `--text-sm` | 57 | 116 | 0 | - |
| `--text-base` | 56 | 93 | 0 | - |
| `--text-md` | 20 | 24 | 0 | - |
| `--text-lg` | 16 | 20 | 0 | - |
| `--text-xl` | 7 | 9 | 0 | - |
| `--text-2xl` | 7 | 7 | 0 | - |
| `--text-3xl` | 2 | 3 | 0 | - |
| `--text-display` | 1 | 1 | 0 | - |
| `--leading-tight` | 20 | 26 | 0 | - |
| `--leading-snug` | 38 | 52 | 0 | - |
| `--leading-body` | 22 | 26 | 0 | - |
| `--leading-reading` | 1 | 1 | 0 | - |
| `--space-1` | 59 | 163 | 0 | - |
| `--space-2` | 72 | 271 | 0 | - |
| `--space-3` | 83 | 395 | 0 | - |
| `--space-4` | 67 | 228 | 0 | - |
| `--space-5` | 58 | 157 | 0 | - |
| `--space-6` | 39 | 103 | 0 | - |
| `--space-7` | 21 | 40 | 0 | - |
| `--space-8` | 21 | 33 | 0 | - |
| `--control-h-sm` | 7 | 12 | 0 | - |
| `--control-h-md` | 12 | 24 | 0 | - |
| `--control-h-lg` | 5 | 8 | 0 | - |
| `--row-h` | 3 | 3 | 0 | - |
| `--radius-xs` | 21 | 38 | 0 | - |
| `--radius-sm` | 21 | 34 | 0 | - |
| `--radius-md` | 52 | 86 | 0 | - |
| `--radius-lg` | 29 | 31 | 0 | - |
| `--radius-xl` | 3 | 3 | 0 | - |
| `--radius-full` | 23 | 41 | 0 | - |
| `--motion-fast` | 50 | 78 | 0 | - |
| `--motion-base` | 13 | 16 | 0 | - |
| `--motion-modal` | 8 | 9 | 0 | - |
| `--motion-slow` | 4 | 4 | 0 | - |
| `--motion-spin` | 6 | 6 | 0 | - |
| `--motion-pulse` | 3 | 4 | 0 | - |
| `--motion-shimmer` | 2 | 2 | 0 | - |
| `--ease-standard` | 44 | 71 | 0 | - |
| `--ease-decel` | 17 | 27 | 0 | - |
| `--ease-accel` | 1 | 1 | 0 | - |
| `--ease-spring` | 1 | 1 | 0 | - |
| `--ease-in-out` | 2 | 3 | 0 | - |
| `--shadow-sm` | 1 | 1 | 0 | - |
| `--shadow-toast` | 4 | 4 | 0 | - |
| `--shadow-knob` | 1 | 1 | 0 | - |
| `--shadow-card` | 3 | 3 | 0 | - |
| `--shadow-popover` | 9 | 11 | 0 | - |
| `--shadow-modal` | 7 | 8 | 0 | - |
| `--sidebar-w` | 1 | 1 | 0 | - |
| `--rail-w` | 4 | 3 | 1 | - |
| `--topbar-h` | 6 | 6 | 0 | - |
| `--panel-w` | 12 | 12 | 0 | - |
| `--sheet-w` | 4 | 6 | 0 | - |
| `--content-max` | 4 | 4 | 0 | - |
| `--z-sticky` | 5 | 6 | 0 | - |
| `--z-panel` | 1 | 1 | 0 | - |
| `--z-popover` | 5 | 5 | 0 | - |
| `--z-sheet` | 3 | 3 | 0 | - |
| `--z-modal` | 7 | 8 | 0 | - |
| `--z-toast` | 3 | 3 | 0 | - |
| `--z-palette` | 1 | 1 | 0 | - |
| `--focus-ring` | 42 | 57 | 0 | - |

Dead tokens, set in `tokens.css` and read nowhere, not even through another live token: 0.

- none

Tokens read only by other tokens: 0.

- none

No token is dead [measured]. The six `--tl-*` timeline tokens were removed because nothing read them. The timeline presets live as hex values in `lib/colors.ts` and `components/modals/TimelineEditorModal.tsx`, and a timeline's color is user data stored per row. `--bg-active` was dead before the Notebook candidate and is now read by 8 files [measured]. No file builds a custom property name at run time, so no token is read through a computed name. Command: `grep -rn -e '--\${' -e "'--' *+" --include=*.ts --include=*.tsx frontend-ui/src/src` prints nothing outside tests [measured].

## 2. `var(--font-mono)`

Each use is classed by what the element shows. I read the TSX that renders each selector to class it. The classes live in `MONO_TEXT` in the script, so a new use fails `--check` until someone classes it [measured].

34 uses in 21 files. By text: code 9, time 9, other 7, count 6, date 3.

| File | Line | Selector | Text |
|---|---|---|---|
| components/connections/connections.module.css | 14 | `.code` | code (server URL, host name) |
| components/courses/courses.module.css | 4 | `.mono` | count (scores, percents), and date with time in SyllabusTab |
| components/focus/FocusSidebar.module.css | 69 | `.eventTime` | time (event start) |
| components/focus/PomodoroPanel.module.css | 40 | `.time` | time (countdown) |
| components/focus/PomodoroPanel.module.css | 163 | `.stepValue` | count (minutes or rounds setting) |
| components/focus/PomodoroPanel.module.css | 194 | `.historyTime` | time (clock time of a session) |
| components/modals/AutopilotReviewModal.module.css | 49 | `.itemWhen` | time (proposed range) |
| components/modals/AvailabilityModal.module.css | 167 | `.shareCode` | code (share link URL) |
| components/modals/CounterProposalModal.module.css | 36 | `.slotTime` | time (slot range) |
| components/modals/FileImport.module.css | 142 | `.rowDate` | date (imported event date) |
| components/modals/MissedEventsModal.module.css | 38 | `.itemWhen` | time (missed event start) |
| components/modals/MissedEventsModal.module.css | 61 | `.slot` | time (suggested range) |
| components/modals/StudyBlockModal.module.css | 61 | `.blockDate` | date (block date) |
| components/modals/SyncMergeModal.module.css | 31 | `.colHeaders` | other (column headers Field, Local, Incoming) |
| components/modals/SyncMergeModal.module.css | 46 | `.fieldName` | other (field label such as Title) |
| components/modals/SyncMergeModal.module.css | 118 | `.matchesLabel` | other (the word matches) |
| components/modals/TimeBlockTemplateModal.module.css | 24 | `.count` | count (number of blocks) |
| components/NotifPanel.module.css | 125 | `.rowTime` | time (relative) |
| components/settings/settings.module.css | 12 | `.mono` | code (app version) |
| components/settings/settings.module.css | 99 | `.logView` | code (log lines) |
| components/settings/settings.module.css | 147 | `.pairCode` | code (6-digit pairing code) |
| components/tasks/HabitsPanel.module.css | 35 | `.target` | count (done of weekly target) |
| components/tasks/TaskCard.module.css | 128 | `.estimate` | time (duration estimate) |
| pages/AccountSettingsPage.module.css | 37 | `.mono` | other (account email) |
| pages/CoursesPage.module.css | 80 | `.courseCode` | other (course code) |
| pages/SyncReviewPage.module.css | 91 | `.rowScore` | count (match percent) |
| pages/SyncReviewPage.module.css | 92 | `.rowTime` | date (event date and time) |
| pages/SyncReviewPage.module.css | 125 | `.detailScore` | count (match percent) |
| pages/SyncReviewPage.module.css | 156 | `.code` | code (field name) |
| specimen/Specimen.module.css | 42 | `.token` | code (token names) |
| specimen/Specimen.module.css | 49 | `.value` | code (token values) |
| specimen/Specimen.module.css | 68 | `.mono` | code (the mono face sample: token name, file name, address, pairing code) |
| specimen/Specimen.module.css | 84 | `.roleNumeric` | other (numeric role row; mono is only the fallback when --font-numeric is unset) |
| styles/primitives.css | 223 | `.loom-mono` | other (global class that nothing uses) |

`--font-mono` now means a string a machine reads [DIRECTION]. Code is 9 of the 34 uses. Times, counts and dates are 18. They sit in focus, tasks, the modals, the notification panel, courses and Sync Review [measured]. Each of those should move to `--font-numeric`, the sans with tabular figures. The 7 "other" uses set words in mono, such as column headers, field labels, an email and a course code. The other two are the unused global `.loom-mono` and the specimen's numeric role row, which names mono only as a fallback.

The body sets `font-variant-numeric: tabular-nums lining-nums` in `styles/global.css`, so every figure in the sans lines up without a class [measured]. Rules outside `tokens.css` and `fonts.css` still ask for tabular figures in 55 declarations (section 3) [measured].

## 3. Typography values

Every declaration of each property outside `tokens.css` and `fonts.css`. `!important` is dropped from the value.

#### `font-size`: 445 declarations, 10 values

| Value | Count |
|---|---|
| `var(--text-xs)` | 130 |
| `var(--text-sm)` | 116 |
| `var(--text-base)` | 93 |
| `var(--text-2xs)` | 42 |
| `var(--text-md)` | 24 |
| `var(--text-lg)` | 20 |
| `var(--text-xl)` | 9 |
| `var(--text-2xl)` | 7 |
| `var(--text-3xl)` | 3 |
| `var(--text-display)` | 1 |

#### `font-weight`: 195 declarations, 4 values

| Value | Count |
|---|---|
| `600` | 102 |
| `500` | 66 |
| `400` | 26 |
| `700` | 1 |

#### `line-height`: 122 declarations, 5 values

| Value | Count |
|---|---|
| `var(--leading-snug)` | 52 |
| `var(--leading-body)` | 26 |
| `var(--leading-tight)` | 26 |
| `1` | 17 |
| `var(--leading-reading)` | 1 |

#### `letter-spacing`: 32 declarations, 9 values

| Value | Count |
|---|---|
| `-0.01em` | 10 |
| `0.06em` | 8 |
| `-0.015em` | 4 |
| `-0.005em` | 3 |
| `0.02em` | 2 |
| `0.04em` | 2 |
| `-0.02em` | 1 |
| `-0.03em` | 1 |
| `0.3em` | 1 |

#### `font-feature-settings`: 0 declarations, 0 values

| Value | Count |
|---|---|
| - | 0 |

#### `font-variant-numeric`: 55 declarations, 2 values

| Value | Count |
|---|---|
| `tabular-nums lining-nums` | 33 |
| `tabular-nums` | 22 |

#### `font`: 20 declarations, 1 values

| Value | Count |
|---|---|
| `inherit` | 20 |

What the tables show:
- Every `font-size` reads a `--text-*` token [measured].
- `font-weight` has no tokens. Four literal weights appear [measured]. The one `700` is the pairing code in `components/settings/settings.module.css`, set in mono. No rule asks for `650` any more: `frontend-ui/scripts/css-codemod.mjs weight-650` rewrote the six to `600`, and its `--check` exits 1 if one comes back [measured].
- `letter-spacing` has no tokens and 9 literal values [measured].
- `line-height: 1` appears 17 times beside the four `--leading-*` tokens [measured].
- `font-feature-settings` is set nowhere. The body no longer turns tabular figures off [measured].

## 4. Font families and faces

Font family names written outside `tokens.css` and `fonts.css`. In `.ts` and `.tsx` a line counts only if it also says "font" or "family". `src/index.html` is included.

| File | Line | Names | Text |
|---|---|---|---|
| components/settings/AppearanceSection.tsx | 69 | OpenDyslexic | `<Row label="Dyslexia-friendly font" description="Set body text in OpenDyslexic.">` |

`font-family` declarations outside `tokens.css` and `fonts.css`, by value: `var(--font-mono)` 33, `var(--font-numeric)` 28, `var(--font-display)` 24, `inherit` 5, `var(--font-sans)` 3, `var(--font-reading)` 2, `var(--font-display, var(--font-sans))` 1, `var(--font-numeric, var(--font-mono))` 1, `var(--font-reading, var(--font-sans))` 1.

Every `@font-face` in `styles/fonts.css`, and whether its file is on disk:

| Family | Weight | File | On disk |
|---|---|---|---|
| Newsreader | 200 800 | `./fonts/newsreader-latin-ext-standard-normal.woff2` | yes |
| Newsreader | 200 800 | `./fonts/newsreader-latin-standard-normal.woff2` | yes |
| Reddit Sans | 200 900 | `./fonts/reddit-sans-latin-ext-wght-normal.woff2` | yes |
| Reddit Sans | 200 900 | `./fonts/reddit-sans-latin-wght-normal.woff2` | yes |
| Reddit Sans | 200 900 | `./fonts/reddit-sans-latin-ext-wght-italic.woff2` | yes |
| Reddit Sans | 200 900 | `./fonts/reddit-sans-latin-wght-italic.woff2` | yes |
| JetBrains Mono | 100 800 | `./fonts/jetbrains-mono-latin-ext-wght-normal.woff2` | yes |
| JetBrains Mono | 100 800 | `./fonts/jetbrains-mono-latin-wght-normal.woff2` | yes |
| OpenDyslexic | 400 | `./fonts/opendyslexic-latin-400-normal.woff2` | yes |
| OpenDyslexic | 400 | `./fonts/opendyslexic-latin-400-italic.woff2` | yes |
| OpenDyslexic | 700 | `./fonts/opendyslexic-latin-700-normal.woff2` | yes |
| OpenDyslexic | 700 | `./fonts/opendyslexic-latin-700-italic.woff2` | yes |

`font-weight` in the rules that set `var(--font-mono)`: `600` 3, `700` 1, `not set` 30.

### The dyslexia switch

- `styles/fonts.css` declares OpenDyslexic at 400 and 700, normal and italic, one `@font-face` per file in `styles/fonts/` [measured].
- `body.font-dyslexic` sets `--font-sans`, `--font-display` and `--font-reading` to OpenDyslexic, and `--font-numeric` follows `--font-sans`. `--font-mono` stays on JetBrains Mono for machine strings [measured, `styles/__tests__/fonts.test.ts`].
- On the specimen with `?dyslexic=1` in Chrome, all four roles resolved to OpenDyslexic on `<body>`, the 400 and 700 faces loaded from `/src/styles/fonts/`, and no request left the page's origin [measured].
- `styles/fonts/LICENSES.md` lists every shipped file with its package, version and license. All four families are OFL-1.1 [measured].

### Mono weights

JetBrains Mono ships as the variable file, wght 100 to 800, so the `600` and `700` that four mono rules ask for are drawn, not synthesized [inferred from the `@font-face` range].

## 5. FullCalendar overrides

Selectors that name `.fc` or a `.fc-*` class, and the `--fc-*` variables each file sets.

| File | Selectors naming `.fc` | `--fc-*` set |
|---|---|---|
| pages/CalendarPage.module.css | 57 | `--fc-border-color: var(--border)`<br>`--fc-today-bg-color: var(--accent-softer)`<br>`--fc-event-bg-color: transparent`<br>`--fc-event-border-color: transparent`<br>`--fc-event-text-color: var(--text-main)`<br>`--fc-page-bg-color: var(--bg-main)`<br>`--fc-neutral-bg-color: var(--bg-panel)`<br>`--fc-neutral-text-color: var(--text-muted)`<br>`--fc-list-event-hover-bg-color: var(--bg-hover)`<br>`--fc-now-indicator-color: var(--error)`<br>`--fc-highlight-color: var(--accent-soft)`<br>`--fc-more-link-bg-color: var(--bg-subtle)`<br>`--fc-more-link-text-color: var(--text-muted)`<br>`--fc-non-business-color: transparent` |
| styles/global.css | 4 | - |
| components/calendar/DragShader.tsx (a `<style>` element written from TSX) | 4 | - |

- `pages/CalendarPage.module.css` holds every themed override, each inside `:global(...)` [measured]. Its 14 `--fc-*` variables all read a token or say `transparent` [measured].
- The 4 selectors in `styles/global.css` sit in the print block [measured].
- `components/calendar/DragShader.tsx` writes its 4 selectors into a `<style>` element with `!important`, and reads `--drag-free`, `--drag-conflict`, `--error`, `--success` and `--warning` [measured].
- Three TSX files read `.fc` class names for behavior, not style: `components/calendar/QuickPeek.tsx:81`, `components/modals/ModalShell.tsx:139` and `pages/CalendarPage.tsx:1050` [measured]. A redesign that renames FullCalendar classes would break them [inferred].

## 6. CSS modules by screen group

Each module is placed by the `GROUPS` patterns in the script. `pages/SyncReviewPage` goes with the calendar, because it is a sub-route of Calendar. `components/sidebar/ContextSidebar` goes with the shared components, because pages use it as their shared left panel. `specimen/Specimen.module.css` is its own group: it styles the design system specimen page, not an app screen.

92 CSS modules.

| Group | Modules | Files |
|---|---|---|
| shell, top bar, settings and connections | 25 | App.module.css<br>components/CommandPalette.module.css<br>components/ConfirmBar.module.css<br>components/NotifPanel.module.css<br>components/connections/connections.module.css<br>components/settings/DisconnectDialog.module.css<br>components/settings/SettingsLayout.module.css<br>components/settings/SettingsNav.module.css<br>components/settings/settings.module.css<br>components/shared/TopBar.module.css<br>components/shell/ErrorBoundary.module.css<br>components/shell/JumpToDate.module.css<br>components/shell/LocalAvatar.module.css<br>components/shell/ShortcutSheet.module.css<br>components/shell/Sidebar.module.css<br>components/shell/SidebarAccount.module.css<br>components/shell/Toaster.module.css<br>components/topbar/AccountAvatar.module.css<br>components/topbar/SearchDropdown.module.css<br>components/topbar/SyncCenter.module.css<br>pages/AccountSettingsPage.module.css<br>pages/ConnectionsPages.module.css<br>pages/OnboardingPage.module.css<br>pages/SettingsPage.module.css<br>pages/SignInPage.module.css |
| calendar | 15 | components/calendar/CalendarSidebar.module.css<br>components/calendar/DayHeader.module.css<br>components/calendar/ExamClusterBanner.module.css<br>components/calendar/MiniCalendar.module.css<br>components/calendar/QuickCreatePopover.module.css<br>components/calendar/QuickPeek.module.css<br>components/calendar/ScopeDialog.module.css<br>components/calendar/SelectionBar.module.css<br>components/calendar/TakeawayToast.module.css<br>components/calendar/TodayLineFreshness.module.css<br>components/calendar/WarningStack.module.css<br>components/calendar/WellnessToast.module.css<br>components/calendar/YearView.module.css<br>pages/CalendarPage.module.css<br>pages/SyncReviewPage.module.css |
| modals and sheets | 13 | components/modals/AutopilotReviewModal.module.css<br>components/modals/AvailabilityModal.module.css<br>components/modals/CounterProposalModal.module.css<br>components/modals/EventEditorModal.module.css<br>components/modals/FileImport.module.css<br>components/modals/MissedEventsModal.module.css<br>components/modals/ModalShell.module.css<br>components/modals/StudyBlockModal.module.css<br>components/modals/SyncMergeModal.module.css<br>components/modals/TemplateManagerModal.module.css<br>components/modals/TimeBlockTemplateModal.module.css<br>components/modals/TimelineEditorModal.module.css<br>components/modals/WeeklyReviewModal.module.css |
| home, tasks and focus | 14 | components/focus/FocusSidebar.module.css<br>components/focus/KanbanBoard.module.css<br>components/focus/ListView.module.css<br>components/focus/PomodoroPanel.module.css<br>components/home/EnergyMappingWidget.module.css<br>components/home/GradeWidget.module.css<br>components/home/UpNextWidget.module.css<br>components/home/WeeklyReviewWidget.module.css<br>components/tasks/HabitsPanel.module.css<br>components/tasks/TaskCard.module.css<br>components/tasks/TaskTemplatesPanel.module.css<br>pages/FocusPage.module.css<br>pages/HomePage.module.css<br>pages/TaskBoardPage.module.css |
| courses, journal and inbox | 7 | components/courses/courses.module.css<br>components/inbox/InboxItemRow.module.css<br>components/inbox/InboxPanel.module.css<br>components/journal/journal.module.css<br>pages/CoursesPage.module.css<br>pages/InboxPage.module.css<br>pages/JournalPage.module.css |
| components/ui and components/shared | 17 | components/shared/Chip.module.css<br>components/shared/DensityHeatmap.module.css<br>components/shared/DurationStatsPanel.module.css<br>components/shared/Kbd.module.css<br>components/shared/MentionTextarea.module.css<br>components/shared/SectionLabel.module.css<br>components/shared/SourceBadge.module.css<br>components/shared/SuggestionChip.module.css<br>components/shared/TLDot.module.css<br>components/sidebar/ContextSidebar.module.css<br>components/ui/Button.module.css<br>components/ui/Card.module.css<br>components/ui/Controls.module.css<br>components/ui/Dialog.module.css<br>components/ui/Field.module.css<br>components/ui/Layout.module.css<br>components/ui/Menu.module.css |
| specimen | 1 | specimen/Specimen.module.css |

Five global stylesheets sit outside the modules [measured]. `styles/global.css` imports `fonts.css`, `tokens.css`, `reset.css` and `primitives.css`, and `main.tsx` imports `global.css`.
