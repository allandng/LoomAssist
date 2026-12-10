# Usage

This file records how the app uses its tokens and its type today. It changes nothing.

Every table here comes from one command, run from the worktree root.

| Command | Produces |
|---|---|
| `python -I -X utf8 frontend-ui/docs/design/usage_report.py` | Every table and count line in this file |
| `python -I -X utf8 frontend-ui/docs/design/usage_report.py --check` | Exit 1 when a table here no longer matches the code, a `var(--font-mono)` use has no classification, or a CSS module has no screen group |

Paths are relative to `frontend-ui/src/src/`. Tests are left out everywhere. The specimen page (`specimen/`) is source, so it is counted.

## 1. Token use

A token's "Files" are the files outside `tokens.css` that read it, through `var()` in CSS or through `var()` or `getPropertyValue()` in TS. "CSS declarations" counts declarations outside `tokens.css` whose value reads it. "Read by tokens" names the tokens in `tokens.css` whose value reads it. The 106 names come from `tokens.json`.

| Token | Files | CSS declarations | TS references | Read by tokens |
|---|---|---|---|---|
| `--bg-app` | 6 | 7 | 0 | - |
| `--bg-main` | 15 | 23 | 0 | - |
| `--bg-panel` | 31 | 41 | 1 | - |
| `--bg-elevated` | 42 | 54 | 0 | - |
| `--bg-subtle` | 39 | 64 | 1 | - |
| `--bg-inset` | 2 | 1 | 1 | - |
| `--bg-hover` | 34 | 48 | 0 | - |
| `--bg-active` | 21 | 23 | 0 | - |
| `--bg-knob` | 1 | 1 | 0 | - |
| `--ink-on-light` | 2 | 1 | 1 | - |
| `--ink-on-dark` | 1 | 0 | 1 | - |
| `--border` | 66 | 165 | 0 | `--shadow-card`, `--shadow-modal`, `--shadow-popover` |
| `--border-strong` | 34 | 47 | 0 | `--shadow-modal`, `--shadow-popover` |
| `--border-control` | 8 | 11 | 0 | - |
| `--text-main` | 77 | 225 | 1 | - |
| `--text-muted` | 67 | 216 | 1 | - |
| `--text-dim` | 57 | 120 | 5 | - |
| `--text-on-accent` | 15 | 16 | 0 | - |
| `--accent` | 39 | 58 | 8 | `--accent-soft`, `--accent-softer`, `--focus-ring` |
| `--accent-strong` | 2 | 2 | 0 | - |
| `--accent-hover` | 3 | 3 | 0 | - |
| `--accent-text` | 23 | 27 | 0 | - |
| `--switch-on` | 1 | 1 | 0 | - |
| `--success` | 22 | 21 | 6 | `--drag-free`, `--success-soft` |
| `--warning` | 15 | 17 | 3 | `--warning-soft` |
| `--error` | 35 | 57 | 5 | `--drag-conflict`, `--error-soft` |
| `--info` | 10 | 16 | 1 | `--info-soft` |
| `--overlay-scrim` | 8 | 9 | 0 | - |
| `--accent-soft` | 13 | 15 | 0 | - |
| `--accent-softer` | 3 | 4 | 0 | - |
| `--success-soft` | 5 | 5 | 0 | - |
| `--warning-soft` | 4 | 6 | 0 | - |
| `--error-soft` | 18 | 21 | 0 | - |
| `--info-soft` | 4 | 5 | 0 | - |
| `--drag-free` | 1 | 0 | 3 | - |
| `--drag-conflict` | 1 | 0 | 3 | - |
| `--font-sans` | 8 | 9 | 2 | `--font-numeric` |
| `--font-display` | 30 | 42 | 1 | - |
| `--font-reading` | 6 | 5 | 1 | - |
| `--font-mono` | 6 | 9 | 1 | - |
| `--font-numeric` | 40 | 55 | 1 | - |
| `--text-2xs` | 21 | 38 | 0 | - |
| `--text-xs` | 62 | 136 | 0 | - |
| `--text-sm` | 55 | 111 | 0 | - |
| `--text-base` | 56 | 94 | 0 | - |
| `--text-md` | 18 | 20 | 0 | - |
| `--text-lg` | 21 | 26 | 0 | - |
| `--text-xl` | 9 | 11 | 0 | - |
| `--text-2xl` | 7 | 7 | 0 | - |
| `--text-3xl` | 2 | 3 | 0 | - |
| `--text-display` | 1 | 1 | 0 | - |
| `--leading-tight` | 27 | 38 | 0 | - |
| `--leading-snug` | 40 | 56 | 0 | - |
| `--leading-body` | 20 | 25 | 0 | - |
| `--leading-reading` | 4 | 4 | 0 | - |
| `--measure-reading` | 2 | 2 | 0 | - |
| `--space-1` | 59 | 168 | 0 | - |
| `--space-2` | 72 | 274 | 0 | - |
| `--space-3` | 83 | 399 | 0 | - |
| `--space-4` | 67 | 230 | 0 | - |
| `--space-5` | 58 | 157 | 0 | - |
| `--space-6` | 41 | 107 | 0 | - |
| `--space-7` | 20 | 38 | 0 | - |
| `--space-8` | 21 | 33 | 0 | - |
| `--control-h-sm` | 16 | 24 | 1 | - |
| `--control-h-md` | 16 | 33 | 0 | - |
| `--control-h-lg` | 8 | 16 | 0 | - |
| `--row-h` | 4 | 5 | 0 | - |
| `--radius-xs` | 21 | 38 | 0 | - |
| `--radius-sm` | 21 | 34 | 0 | - |
| `--radius-md` | 52 | 86 | 0 | - |
| `--radius-lg` | 29 | 31 | 0 | - |
| `--radius-xl` | 3 | 3 | 0 | - |
| `--radius-full` | 23 | 41 | 0 | - |
| `--motion-fast` | 50 | 78 | 0 | - |
| `--motion-base` | 9 | 11 | 0 | - |
| `--motion-modal` | 8 | 9 | 0 | - |
| `--motion-slow` | 2 | 2 | 0 | - |
| `--motion-spin` | 7 | 7 | 0 | - |
| `--motion-pulse` | 3 | 4 | 0 | - |
| `--motion-shimmer` | 2 | 2 | 0 | - |
| `--ease-standard` | 42 | 66 | 0 | - |
| `--ease-decel` | 17 | 27 | 0 | - |
| `--ease-accel` | 1 | 1 | 0 | - |
| `--ease-spring` | 1 | 1 | 0 | - |
| `--ease-in-out` | 2 | 3 | 0 | - |
| `--shadow-sm` | 0 | 0 | 0 | - |
| `--shadow-toast` | 4 | 4 | 0 | - |
| `--shadow-knob` | 1 | 1 | 0 | - |
| `--shadow-card` | 2 | 2 | 0 | - |
| `--shadow-popover` | 8 | 10 | 0 | - |
| `--shadow-modal` | 8 | 9 | 0 | - |
| `--sidebar-w` | 1 | 1 | 0 | - |
| `--rail-w` | 4 | 3 | 1 | - |
| `--topbar-h` | 6 | 6 | 0 | - |
| `--panel-w` | 12 | 12 | 0 | - |
| `--sheet-w` | 4 | 6 | 0 | - |
| `--content-max` | 5 | 6 | 0 | - |
| `--z-sticky` | 5 | 6 | 0 | - |
| `--z-panel` | 1 | 1 | 0 | - |
| `--z-popover` | 5 | 5 | 0 | - |
| `--z-sheet` | 3 | 3 | 0 | - |
| `--z-modal` | 7 | 8 | 0 | - |
| `--z-toast` | 3 | 3 | 0 | - |
| `--z-palette` | 1 | 1 | 0 | - |
| `--focus-ring` | 42 | 57 | 0 | - |

Dead tokens, set in `tokens.css` and read nowhere, not even through another live token: 1.

- `--shadow-sm`

Tokens read only by other tokens: 0.

- none

One token is dead: `--shadow-sm`. The journal lane's `901e677` removed its last reader [measured]. The six `--tl-*` timeline tokens were removed because nothing read them. The timeline presets live as hex values in `lib/colors.ts` and `components/modals/TimelineEditorModal.tsx`, and a timeline's color is user data stored per row. `--bg-active` was dead before the Notebook candidate and is now read by 21 files [measured]. No file builds a custom property name at run time, so no token is read through a computed name. Command: `grep -rn -e '--\${' -e "'--' *+" --include=*.ts --include=*.tsx frontend-ui/src/src` prints nothing outside tests [measured].

## 2. `var(--font-mono)`

Each use is classed by what the element shows. I read the TSX that renders each selector to class it. The classes live in `MONO_TEXT` in the script, so a new use fails `--check` until someone classes it [measured].

9 uses in 5 files. By text: code 7, other 2.

| File | Line | Selector | Text |
|---|---|---|---|
| components/connections/connections.module.css | 14 | `.code` | code (server URL, host name) |
| components/modals/AvailabilityModal.module.css | 170 | `.shareCode` | code (share link URL) |
| components/settings/settings.module.css | 97 | `.logView` | code (log lines) |
| components/settings/settings.module.css | 145 | `.pairCode` | code (6-digit pairing code) |
| specimen/Specimen.module.css | 42 | `.token` | code (token names) |
| specimen/Specimen.module.css | 49 | `.value` | code (token values) |
| specimen/Specimen.module.css | 68 | `.mono` | code (the mono face sample: token name, file name, address, pairing code) |
| specimen/Specimen.module.css | 84 | `.roleNumeric` | other (numeric role row; mono is only the fallback when --font-numeric is unset) |
| styles/primitives.css | 223 | `.loom-mono` | other (global class that nothing uses) |

`--font-mono` now means a string a machine reads [DIRECTION]. Code is 7 of the 9 uses: addresses, the share link, log lines, the pairing code and the specimen's token names [measured]. The other two are the unused global `.loom-mono` and the specimen's numeric role row, which names mono only as a fallback. The times, counts, dates and words that were set in mono moved off it, in the screen lanes and in the shared pass that moved the app version and the Sync Review field name [measured]. `Kbd` draws key hints in `--font-numeric`, not mono [measured].

The body sets `font-variant-numeric: tabular-nums lining-nums` in `styles/global.css`, so every figure in the sans lines up without a class [measured]. Rules outside `tokens.css` and `fonts.css` still ask for tabular figures in 68 declarations (section 3) [measured].

## 3. Typography values

Every declaration of each property outside `tokens.css` and `fonts.css`. `!important` is dropped from the value.

#### `font-size`: 446 declarations, 10 values

| Value | Count |
|---|---|
| `var(--text-xs)` | 136 |
| `var(--text-sm)` | 111 |
| `var(--text-base)` | 94 |
| `var(--text-2xs)` | 37 |
| `var(--text-lg)` | 26 |
| `var(--text-md)` | 20 |
| `var(--text-xl)` | 11 |
| `var(--text-2xl)` | 7 |
| `var(--text-3xl)` | 3 |
| `var(--text-display)` | 1 |

#### `font-weight`: 199 declarations, 3 values

| Value | Count |
|---|---|
| `500` | 87 |
| `600` | 69 |
| `400` | 43 |

#### `line-height`: 139 declarations, 5 values

| Value | Count |
|---|---|
| `var(--leading-snug)` | 56 |
| `var(--leading-tight)` | 37 |
| `var(--leading-body)` | 25 |
| `1` | 17 |
| `var(--leading-reading)` | 4 |

#### `letter-spacing`: 9 declarations, 4 values

| Value | Count |
|---|---|
| `-0.01em` | 6 |
| `-0.005em` | 1 |
| `0.02em` | 1 |
| `0.3em` | 1 |

#### `font-feature-settings`: 0 declarations, 0 values

| Value | Count |
|---|---|
| - | 0 |

#### `font-variant-numeric`: 68 declarations, 2 values

| Value | Count |
|---|---|
| `tabular-nums lining-nums` | 66 |
| `tabular-nums` | 2 |

#### `font`: 20 declarations, 1 values

| Value | Count |
|---|---|
| `inherit` | 20 |

What the tables show:
- Every `font-size` reads a `--text-*` token [measured].
- `font-weight` has no tokens. Three literal weights appear, 400, 500 and 600, and none is above 600 [measured]. No rule asks for `650` any more: `frontend-ui/scripts/css-codemod.mjs weight-650` rewrote the six to `600`, and its `--check` exits 1 if one comes back [measured].
- `letter-spacing` has no tokens and 4 literal values in 9 declarations [measured].
- `line-height: 1` appears 17 times beside the four `--leading-*` tokens [measured].
- `font-feature-settings` is set nowhere. The body no longer turns tabular figures off [measured].

## 4. Font families and faces

Font family names written outside `tokens.css` and `fonts.css`. In `.ts` and `.tsx` a line counts only if it also says "font" or "family". `src/index.html` is included.

| File | Line | Names | Text |
|---|---|---|---|
| components/settings/AppearanceSection.tsx | 69 | OpenDyslexic | `<Row label="Dyslexia-friendly font" description="Set body text in OpenDyslexic.">` |

`font-family` declarations outside `tokens.css` and `fonts.css`, by value: `var(--font-numeric)` 54, `var(--font-display)` 41, `var(--font-mono)` 8, `var(--font-sans)` 7, `inherit` 5, `var(--font-reading)` 4, `var(--font-display, var(--font-sans))` 1, `var(--font-numeric, var(--font-mono))` 1, `var(--font-reading, var(--font-sans))` 1.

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

`font-weight` in the rules that set `var(--font-mono)`: `500` 1, `not set` 8.

### The dyslexia switch

- `styles/fonts.css` declares OpenDyslexic at 400 and 700, normal and italic, one `@font-face` per file in `styles/fonts/` [measured].
- `body.font-dyslexic` sets `--font-sans`, `--font-display` and `--font-reading` to OpenDyslexic, and `--font-numeric` follows `--font-sans`. `--font-mono` stays on JetBrains Mono for machine strings [measured, `styles/__tests__/fonts.test.ts`].
- On the specimen with `?dyslexic=1` in Chrome, all four roles resolved to OpenDyslexic on `<body>`, the 400 and 700 faces loaded from `/src/styles/fonts/`, and no request left the page's origin [measured].
- `styles/fonts/LICENSES.md` lists every shipped file with its package, version and license. All four families are OFL-1.1 [measured].

### Mono weights

JetBrains Mono ships as the variable file, wght 100 to 800, so the `500` that one mono rule asks for is drawn, not synthesized [inferred from the `@font-face` range].

## 5. FullCalendar overrides

Selectors that name `.fc` or a `.fc-*` class, and the `--fc-*` variables each file sets.

| File | Selectors naming `.fc` | `--fc-*` set |
|---|---|---|
| pages/CalendarPage.module.css | 62 | `--fc-border-color: var(--border)`<br>`--fc-today-bg-color: var(--accent-softer)`<br>`--fc-event-bg-color: transparent`<br>`--fc-event-border-color: transparent`<br>`--fc-event-text-color: var(--text-main)`<br>`--fc-page-bg-color: var(--bg-main)`<br>`--fc-neutral-bg-color: var(--bg-panel)`<br>`--fc-neutral-text-color: var(--text-muted)`<br>`--fc-list-event-hover-bg-color: var(--bg-hover)`<br>`--fc-now-indicator-color: var(--error)`<br>`--fc-highlight-color: var(--accent-soft)`<br>`--fc-more-link-bg-color: var(--bg-subtle)`<br>`--fc-more-link-text-color: var(--text-muted)`<br>`--fc-non-business-color: transparent` |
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
