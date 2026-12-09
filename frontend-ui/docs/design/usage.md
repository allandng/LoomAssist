# Usage

This file records how the app uses its tokens and its type today. It changes nothing.

Every table here comes from one command, run from the worktree root.

| Command | Produces |
|---|---|
| `python -I -X utf8 frontend-ui/docs/design/usage_report.py` | Every table and count line in this file |
| `python -I -X utf8 frontend-ui/docs/design/usage_report.py --check` | Exit 1 when a table here no longer matches the code, a `var(--font-mono)` use has no classification, or a CSS module has no screen group |

Paths are relative to `frontend-ui/src/src/`. Tests are left out everywhere.

## 1. Token use

A token's "Files" are the files outside `tokens.css` that read it, through `var()` in CSS or through `var()` or `getPropertyValue()` in TS. "CSS declarations" counts declarations outside `tokens.css` whose value reads it. "Read by tokens" names the tokens in `tokens.css` whose value reads it. The 101 names come from `tokens.json`.

| Token | Files | CSS declarations | TS references | Read by tokens |
|---|---|---|---|---|
| `--bg-app` | 4 | 4 | 0 | - |
| `--bg-main` | 13 | 18 | 0 | - |
| `--bg-panel` | 31 | 42 | 1 | - |
| `--bg-elevated` | 40 | 51 | 0 | - |
| `--bg-subtle` | 42 | 65 | 1 | - |
| `--bg-inset` | 2 | 1 | 1 | - |
| `--bg-hover` | 30 | 41 | 0 | - |
| `--bg-active` | 0 | 0 | 0 | - |
| `--bg-knob` | 1 | 1 | 0 | - |
| `--ink-on-light` | 1 | 0 | 1 | - |
| `--ink-on-dark` | 1 | 0 | 1 | - |
| `--border` | 70 | 168 | 0 | `--shadow-card`, `--shadow-modal`, `--shadow-popover` |
| `--border-strong` | 25 | 35 | 0 | `--shadow-modal`, `--shadow-popover` |
| `--text-main` | 74 | 188 | 0 | - |
| `--text-muted` | 67 | 198 | 1 | - |
| `--text-dim` | 56 | 127 | 5 | - |
| `--text-on-accent` | 15 | 17 | 0 | - |
| `--accent` | 46 | 70 | 8 | `--accent-soft`, `--accent-softer`, `--focus-ring` |
| `--accent-strong` | 2 | 2 | 0 | - |
| `--accent-hover` | 3 | 3 | 0 | - |
| `--accent-text` | 37 | 49 | 0 | - |
| `--success` | 21 | 21 | 4 | `--drag-free`, `--success-soft` |
| `--warning` | 15 | 18 | 3 | `--warning-soft` |
| `--error` | 35 | 57 | 5 | `--drag-conflict`, `--error-soft` |
| `--info` | 10 | 17 | 1 | `--info-soft` |
| `--tl-school` | 0 | 0 | 0 | - |
| `--tl-work` | 0 | 0 | 0 | - |
| `--tl-personal` | 0 | 0 | 0 | - |
| `--tl-health` | 0 | 0 | 0 | - |
| `--tl-family` | 0 | 0 | 0 | - |
| `--tl-errands` | 0 | 0 | 0 | - |
| `--overlay-scrim` | 7 | 8 | 0 | - |
| `--accent-soft` | 29 | 33 | 0 | - |
| `--accent-softer` | 13 | 14 | 0 | - |
| `--success-soft` | 5 | 5 | 0 | - |
| `--warning-soft` | 4 | 6 | 0 | - |
| `--error-soft` | 18 | 21 | 0 | - |
| `--info-soft` | 4 | 5 | 0 | - |
| `--drag-free` | 1 | 0 | 3 | - |
| `--drag-conflict` | 1 | 0 | 3 | - |
| `--font-sans` | 4 | 4 | 0 | - |
| `--font-mono` | 42 | 59 | 0 | - |
| `--text-2xs` | 28 | 49 | 0 | - |
| `--text-xs` | 56 | 123 | 0 | - |
| `--text-sm` | 55 | 106 | 0 | - |
| `--text-base` | 57 | 91 | 0 | - |
| `--text-md` | 25 | 30 | 0 | - |
| `--text-lg` | 10 | 10 | 0 | - |
| `--text-xl` | 4 | 4 | 0 | - |
| `--text-2xl` | 6 | 7 | 0 | - |
| `--text-3xl` | 1 | 1 | 0 | - |
| `--text-display` | 1 | 1 | 0 | - |
| `--leading-tight` | 8 | 8 | 0 | - |
| `--leading-snug` | 40 | 54 | 0 | - |
| `--leading-body` | 22 | 25 | 0 | - |
| `--space-1` | 58 | 152 | 0 | - |
| `--space-2` | 71 | 264 | 0 | - |
| `--space-3` | 82 | 385 | 0 | - |
| `--space-4` | 67 | 204 | 0 | - |
| `--space-5` | 57 | 143 | 0 | - |
| `--space-6` | 38 | 93 | 0 | - |
| `--space-7` | 20 | 33 | 0 | - |
| `--space-8` | 20 | 24 | 0 | - |
| `--radius-xs` | 18 | 29 | 0 | - |
| `--radius-sm` | 21 | 32 | 0 | - |
| `--radius-md` | 51 | 81 | 0 | - |
| `--radius-lg` | 29 | 33 | 0 | - |
| `--radius-xl` | 2 | 2 | 0 | - |
| `--radius-full` | 27 | 49 | 0 | - |
| `--motion-fast` | 50 | 78 | 0 | - |
| `--motion-base` | 13 | 16 | 0 | - |
| `--motion-modal` | 8 | 9 | 0 | - |
| `--motion-slow` | 5 | 6 | 0 | - |
| `--motion-spin` | 6 | 6 | 0 | - |
| `--motion-pulse` | 3 | 4 | 0 | - |
| `--motion-shimmer` | 2 | 2 | 0 | - |
| `--ease-standard` | 43 | 68 | 0 | - |
| `--ease-decel` | 17 | 27 | 0 | - |
| `--ease-accel` | 1 | 1 | 0 | - |
| `--ease-spring` | 1 | 1 | 0 | - |
| `--ease-in-out` | 2 | 3 | 0 | - |
| `--shadow-sm` | 5 | 8 | 0 | - |
| `--shadow-toast` | 4 | 4 | 0 | - |
| `--shadow-knob` | 1 | 1 | 0 | - |
| `--shadow-card` | 3 | 3 | 0 | - |
| `--shadow-popover` | 9 | 11 | 0 | - |
| `--shadow-modal` | 7 | 8 | 0 | - |
| `--sidebar-w` | 1 | 1 | 0 | - |
| `--rail-w` | 4 | 3 | 1 | - |
| `--topbar-h` | 6 | 6 | 0 | - |
| `--panel-w` | 11 | 11 | 0 | - |
| `--sheet-w` | 3 | 4 | 0 | - |
| `--content-max` | 4 | 4 | 0 | - |
| `--z-sticky` | 5 | 6 | 0 | - |
| `--z-panel` | 1 | 1 | 0 | - |
| `--z-popover` | 5 | 5 | 0 | - |
| `--z-sheet` | 3 | 3 | 0 | - |
| `--z-modal` | 7 | 8 | 0 | - |
| `--z-toast` | 3 | 3 | 0 | - |
| `--z-palette` | 1 | 1 | 0 | - |
| `--focus-ring` | 41 | 56 | 0 | - |

Dead tokens, set in `tokens.css` and read nowhere, not even through another live token: 7.

- `--bg-active`
- `--tl-school`
- `--tl-work`
- `--tl-personal`
- `--tl-health`
- `--tl-family`
- `--tl-errands`

Tokens read only by other tokens: 0.

- none

Seven tokens are dead [measured]. Six are the `--tl-*` timeline palette. The same six colors live on as hex literals in `lib/colors.ts` and `components/modals/TimelineEditorModal.tsx:18-19`, which is the drift that `drift-baseline.md` section 1 reports [measured]. No file builds a custom property name at run time, so no dead token is read through a computed name. Command: `grep -rn -e '--\${' -e "'--' *+" --include=*.ts --include=*.tsx frontend-ui/src/src` prints nothing [measured].

## 2. `var(--font-mono)`

Each use is classed by what the element shows. I read the TSX that renders each selector to class it. The classes live in `MONO_TEXT` in the script, so a new use fails `--check` until someone classes it [measured].

59 uses in 42 files. By text: time 22, count 11, date 8, other 8, code 6, key hint 4.

| File | Line | Selector | Text |
|---|---|---|---|
| components/calendar/CalendarSidebar.module.css | 261 | `.slotTime` | time (free slot range) |
| components/calendar/ExamClusterBanner.module.css | 49 | `.dates` | date (exam dates) |
| components/calendar/QuickCreatePopover.module.css | 58 | `.timeMono` | time (new event range) |
| components/calendar/QuickPeek.module.css | 76 | `.timeMono` | time (event range) |
| components/calendar/TakeawayToast.module.css | 43 | `.counter` | count (characters typed of max) |
| components/calendar/TodayLineFreshness.module.css | 10 | `.badge` | time (relative, synced 3m ago) |
| components/calendar/YearView.module.css | 183 | `.courseCode` | other (course code) |
| components/connections/connections.module.css | 14 | `.code` | code (server URL, host name) |
| components/courses/courses.module.css | 4 | `.mono` | count (scores, percents), and date with time in SyllabusTab |
| components/focus/FocusSidebar.module.css | 69 | `.eventTime` | time (event start) |
| components/focus/PomodoroPanel.module.css | 40 | `.time` | time (countdown) |
| components/focus/PomodoroPanel.module.css | 163 | `.stepValue` | count (minutes or rounds setting) |
| components/focus/PomodoroPanel.module.css | 194 | `.historyTime` | time (clock time of a session) |
| components/home/EnergyMappingWidget.module.css | 17 | `.hourTick` | time (hour axis label) |
| components/home/GradeWidget.module.css | 18 | `.ringText` | count (grade number in the ring) |
| components/home/GradeWidget.module.css | 52 | `.grade` | count (grade percent) |
| components/home/UpNextWidget.module.css | 50 | `.time` | time (event start) |
| components/modals/AutopilotReviewModal.module.css | 49 | `.itemWhen` | time (proposed range) |
| components/modals/AvailabilityModal.module.css | 167 | `.shareCode` | code (share link URL) |
| components/modals/CounterProposalModal.module.css | 36 | `.slotTime` | time (slot range) |
| components/modals/EventEditorModal.module.css | 98 | `.count` | count (checklist done of total) |
| components/modals/EventEditorModal.module.css | 166 | `.durationHint` | time (duration) |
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
| components/shared/DensityHeatmap.module.css | 45 | `.heatmapCell` | date (day of month in a heatmap cell) |
| components/shared/Kbd.module.css | 10 | `.kbd` | key hint |
| components/shared/MentionTextarea.module.css | 41 | `.optionDate` | date (YYYY-MM-DD) |
| components/shared/SourceBadge.module.css | 39 | `.time` | time (relative, synced 2m ago) |
| components/shell/JumpToDate.module.css | 153 | `.dateInput` | date (typed date input) |
| components/tasks/HabitsPanel.module.css | 35 | `.target` | count (done of weekly target) |
| components/tasks/TaskCard.module.css | 128 | `.estimate` | time (duration estimate) |
| components/topbar/SearchDropdown.module.css | 63 | `.rowSub` | date (event date and time, or the word Timeline) |
| components/topbar/SyncCenter.module.css | 157 | `.connEmail` | other (account email) |
| components/ui/Button.module.css | 77 | `.kbd` | key hint |
| components/ui/Controls.module.css | 36 | `.segKbd` | key hint |
| components/ui/Menu.module.css | 43 | `.itemKbd` | key hint |
| pages/AccountSettingsPage.module.css | 37 | `.mono` | other (account email) |
| pages/CalendarPage.module.css | 227 | `:global(.fc .fc-timegrid-slot-label-cushion)` | time (time-grid hour labels) |
| pages/CalendarPage.module.css | 275 | `:global(.fc .fc-list-event-time)` | time (list view event time) |
| pages/CalendarPage.module.css | 411 | `.pillTime` | time (event pill start) |
| pages/CalendarPage.module.css | 499 | `.pillChk` | count (checklist done of total, in the pill) |
| pages/CalendarPage.module.css | 515 | `.deadlineChip` | time (starts in, in the pill) |
| pages/CalendarPage.module.css | 540 | `.travelChip` | time (travel minutes, in the pill) |
| pages/CoursesPage.module.css | 80 | `.courseCode` | other (course code) |
| pages/SyncReviewPage.module.css | 91 | `.rowScore` | count (match percent) |
| pages/SyncReviewPage.module.css | 92 | `.rowTime` | date (event date and time) |
| pages/SyncReviewPage.module.css | 125 | `.detailScore` | count (match percent) |
| pages/SyncReviewPage.module.css | 156 | `.code` | code (field name) |
| styles/primitives.css | 220 | `.loom-mono` | other (global class that nothing uses) |

Monospace sets numbers far more than code [measured]. Times, counts and dates are 41 of the 59 uses. Code is 6, key hints are 4. The 8 "other" uses set words in mono, such as column headers, field labels, an email and course codes.

The app also asks for tabular figures on its own, with `font-variant-numeric: tabular-nums` in 41 declarations (section 3) [measured]. Inter has tabular figures, so most numeric uses could keep their alignment without mono [inferred].

## 3. Typography values

Every declaration of each property outside `tokens.css` and `fonts.css`. `!important` is dropped from the value.

#### `font-size`: 422 declarations, 10 values

| Value | Count |
|---|---|
| `var(--text-xs)` | 123 |
| `var(--text-sm)` | 106 |
| `var(--text-base)` | 91 |
| `var(--text-2xs)` | 49 |
| `var(--text-md)` | 30 |
| `var(--text-lg)` | 10 |
| `var(--text-2xl)` | 7 |
| `var(--text-xl)` | 4 |
| `var(--text-3xl)` | 1 |
| `var(--text-display)` | 1 |

#### `font-weight`: 184 declarations, 5 values

| Value | Count |
|---|---|
| `600` | 127 |
| `500` | 35 |
| `700` | 11 |
| `650` | 10 |
| `400` | 1 |

#### `line-height`: 103 declarations, 4 values

| Value | Count |
|---|---|
| `var(--leading-snug)` | 54 |
| `var(--leading-body)` | 25 |
| `1` | 16 |
| `var(--leading-tight)` | 8 |

#### `letter-spacing`: 54 declarations, 10 values

| Value | Count |
|---|---|
| `-0.01em` | 15 |
| `0.06em` | 15 |
| `-0.015em` | 6 |
| `0.04em` | 6 |
| `-0.005em` | 3 |
| `0.02em` | 3 |
| `-0.02em` | 2 |
| `0.08em` | 2 |
| `-0.03em` | 1 |
| `0.3em` | 1 |

#### `font-feature-settings`: 1 declarations, 1 values

| Value | Count |
|---|---|
| `'cv11', 'ss01', 'tnum' 0` | 1 |

#### `font-variant-numeric`: 41 declarations, 1 values

| Value | Count |
|---|---|
| `tabular-nums` | 41 |

#### `font`: 20 declarations, 1 values

| Value | Count |
|---|---|
| `inherit` | 20 |

What the tables show:
- Every `font-size` reads a `--text-*` token [measured].
- `font-weight` has no tokens. Five literal weights appear [measured].
- `650` appears 10 times. Inter is shipped as four static faces, 400, 500, 600 and 700 (section 4). For a weight above 500 with no exact face, the browser picks the next heavier face, so `650` renders as 700 [inferred].
- `letter-spacing` has no tokens and 10 literal values [measured].
- `line-height: 1` appears 16 times beside the three `--leading-*` tokens [measured].
- `font-feature-settings` is set once, on `body` in `styles/global.css:20`. Its `'tnum' 0` turns tabular figures off for the whole app, and the 41 `tabular-nums` declarations turn them back on where needed [measured].

## 4. Font families and faces

Font family names written outside `tokens.css` and `fonts.css`. In `.ts` and `.tsx` a line counts only if it also says "font" or "family". `src/index.html` is included.

| File | Line | Names | Text |
|---|---|---|---|
| components/settings/AppearanceSection.tsx | 69 | OpenDyslexic | `<Row label="Dyslexia-friendly font" description="Set body text in OpenDyslexic.">` |

`font-family` declarations outside `tokens.css` and `fonts.css`, by value: `var(--font-mono)` 59, `inherit` 5, `var(--font-sans)` 4.

Every `@font-face` in `styles/fonts.css`, and whether its file is on disk:

| Family | Weight | File | On disk |
|---|---|---|---|
| Inter | 400 | `./fonts/inter-400.woff2` | yes |
| Inter | 500 | `./fonts/inter-500.woff2` | yes |
| Inter | 600 | `./fonts/inter-600.woff2` | yes |
| Inter | 700 | `./fonts/inter-700.woff2` | yes |
| JetBrains Mono | 400 | `./fonts/jetbrains-mono-400.woff2` | yes |
| JetBrains Mono | 500 | `./fonts/jetbrains-mono-500.woff2` | yes |
| OpenDyslexic | 400 | `./fonts/OpenDyslexic-Regular.woff2` | **no** |

`font-weight` in the rules that set `var(--font-mono)`: `500` 3, `600` 6, `700` 2, `not set` 48.

### The dyslexia switch changes nothing visible

- `styles/fonts.css` declares `OpenDyslexic` with one `url('./fonts/OpenDyslexic-Regular.woff2')` and no `local()` [measured].
- That file is not on disk and not in git. Command: `git ls-files | grep -i dyslex` prints nothing [measured].
- `body.font-dyslexic` sets `--font-sans: 'OpenDyslexic', 'Inter', -apple-system, sans-serif` (`tokens.css:231-233`) [measured].
- With no face to load, the browser moves to the next family, Inter. Inter is already the default, so the switch in Settings changes nothing on screen [inferred]. The `@font-face` rule also hides any OpenDyslexic installed on the computer, because a face declared in CSS takes the name over [inferred].
- The comment at `tokens.css:230` says the font is "bundled in fonts.css". It is not [measured]. The comment in `fonts.css:51-53` says to drop the file in, which is accurate [measured].
- Not seen in a running app. Phase 0 does not start the app.

### Mono weights

JetBrains Mono ships 400 and 500 only [measured]. Eight rules that set `var(--font-mono)` ask for 600 or 700, so the browser draws a synthetic bold for them [inferred].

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

Each module is placed by the `GROUPS` patterns in the script. `pages/SyncReviewPage` goes with the calendar, because it is a sub-route of Calendar. `components/sidebar/ContextSidebar` goes with the shared components, because pages use it as their shared left panel.

91 CSS modules.

| Group | Modules | Files |
|---|---|---|
| shell, top bar, settings and connections | 25 | App.module.css<br>components/CommandPalette.module.css<br>components/ConfirmBar.module.css<br>components/NotifPanel.module.css<br>components/connections/connections.module.css<br>components/settings/DisconnectDialog.module.css<br>components/settings/SettingsLayout.module.css<br>components/settings/SettingsNav.module.css<br>components/settings/settings.module.css<br>components/shared/TopBar.module.css<br>components/shell/ErrorBoundary.module.css<br>components/shell/JumpToDate.module.css<br>components/shell/LocalAvatar.module.css<br>components/shell/ShortcutSheet.module.css<br>components/shell/Sidebar.module.css<br>components/shell/SidebarAccount.module.css<br>components/shell/Toaster.module.css<br>components/topbar/AccountAvatar.module.css<br>components/topbar/SearchDropdown.module.css<br>components/topbar/SyncCenter.module.css<br>pages/AccountSettingsPage.module.css<br>pages/ConnectionsPages.module.css<br>pages/OnboardingPage.module.css<br>pages/SettingsPage.module.css<br>pages/SignInPage.module.css |
| calendar | 15 | components/calendar/CalendarSidebar.module.css<br>components/calendar/DayHeader.module.css<br>components/calendar/ExamClusterBanner.module.css<br>components/calendar/MiniCalendar.module.css<br>components/calendar/QuickCreatePopover.module.css<br>components/calendar/QuickPeek.module.css<br>components/calendar/ScopeDialog.module.css<br>components/calendar/SelectionBar.module.css<br>components/calendar/TakeawayToast.module.css<br>components/calendar/TodayLineFreshness.module.css<br>components/calendar/WarningStack.module.css<br>components/calendar/WellnessToast.module.css<br>components/calendar/YearView.module.css<br>pages/CalendarPage.module.css<br>pages/SyncReviewPage.module.css |
| modals and sheets | 13 | components/modals/AutopilotReviewModal.module.css<br>components/modals/AvailabilityModal.module.css<br>components/modals/CounterProposalModal.module.css<br>components/modals/EventEditorModal.module.css<br>components/modals/FileImport.module.css<br>components/modals/MissedEventsModal.module.css<br>components/modals/ModalShell.module.css<br>components/modals/StudyBlockModal.module.css<br>components/modals/SyncMergeModal.module.css<br>components/modals/TemplateManagerModal.module.css<br>components/modals/TimeBlockTemplateModal.module.css<br>components/modals/TimelineEditorModal.module.css<br>components/modals/WeeklyReviewModal.module.css |
| home, tasks and focus | 14 | components/focus/FocusSidebar.module.css<br>components/focus/KanbanBoard.module.css<br>components/focus/ListView.module.css<br>components/focus/PomodoroPanel.module.css<br>components/home/EnergyMappingWidget.module.css<br>components/home/GradeWidget.module.css<br>components/home/UpNextWidget.module.css<br>components/home/WeeklyReviewWidget.module.css<br>components/tasks/HabitsPanel.module.css<br>components/tasks/TaskCard.module.css<br>components/tasks/TaskTemplatesPanel.module.css<br>pages/FocusPage.module.css<br>pages/HomePage.module.css<br>pages/TaskBoardPage.module.css |
| courses, journal and inbox | 7 | components/courses/courses.module.css<br>components/inbox/InboxItemRow.module.css<br>components/inbox/InboxPanel.module.css<br>components/journal/journal.module.css<br>pages/CoursesPage.module.css<br>pages/InboxPage.module.css<br>pages/JournalPage.module.css |
| components/ui and components/shared | 17 | components/shared/Chip.module.css<br>components/shared/DensityHeatmap.module.css<br>components/shared/DurationStatsPanel.module.css<br>components/shared/Kbd.module.css<br>components/shared/MentionTextarea.module.css<br>components/shared/SectionLabel.module.css<br>components/shared/SourceBadge.module.css<br>components/shared/SuggestionChip.module.css<br>components/shared/TLDot.module.css<br>components/sidebar/ContextSidebar.module.css<br>components/ui/Button.module.css<br>components/ui/Card.module.css<br>components/ui/Controls.module.css<br>components/ui/Dialog.module.css<br>components/ui/Field.module.css<br>components/ui/Layout.module.css<br>components/ui/Menu.module.css |

Five global stylesheets sit outside the modules [measured]. `styles/global.css` imports `fonts.css`, `tokens.css`, `reset.css` and `primitives.css`, and `main.tsx` imports `global.css`.
