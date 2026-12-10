# Drift baseline

This file records how far the code strays from the tokens today. It changes nothing.

Every count here comes from one of two commands, run from the worktree root.

| Command | Produces |
|---|---|
| `python -I -X utf8 frontend-ui/scripts/drift_scan.py --write` | `drift-scan.txt`, the scanner's raw output, kept beside this file |
| `python -I -X utf8 frontend-ui/scripts/drift_scan.py` | Exit 1 on a finding no allow rule covers, on a rule that covers nothing, or when `drift-scan.txt` differs from a fresh scan. `--verbose` prints each allowed finding with its rule |
| `python -I -X utf8 frontend-ui/docs/design/drift_measure.py` | Every table in sections 1 and 3 |
| `python -I -X utf8 frontend-ui/docs/design/drift_measure.py --list <rule>` | Every hit of one rule with file and line |
| `python -I -X utf8 frontend-ui/docs/design/drift_measure.py --check` | Exit 1 when a table here no longer matches the code or `drift-scan.txt` |

The scanner is `frontend-ui/scripts/design_drift.py`, the design-record skill's script copied unchanged from the askillissue repo at `a82fd19`. `drift_scan.py` runs it over `frontend-ui/src/src` with `tokens.json` and `styles/tokens.css`, and holds the allow rules, because the scanner has no config file. `npm run check:design` in `frontend-ui/src` runs `drift_scan.py`.

Paths are relative to `frontend-ui/src/src/`. The scanner itself exits 0 in a whole-folder scan.

Since the baseline taken before the Notebook redesign (`e96be75`), the scanner went from 20 findings with 58 tokens loaded to 13 with 50, and the counts in section 3 went from 21 colors, 396 off-scale px, 1 radius, 24 shadows and 332 kit props to 13, 337, 0, 23 and 348 [measured].

## 1. What the scanner found

It reports 13 findings, all `raw-color` [measured]. It loaded 50 tokens for its suggestions [measured]. With the allow rules in `drift_scan.py`, 0 are left [measured].

| Rule | Findings |
|---|---|
| raw-color | 13 |
| arbitrary | 0 |
| inline-style | 0 |
| palette | 0 |
| duplicate | 0 |

| File | Rule | Findings |
|---|---|---|
| components/courses/__tests__/fixtures.ts | raw-color | 1 |
| components/inbox/__tests__/renderInbox.tsx | raw-color | 2 |
| lib/colors.ts | raw-color | 8 |
| styles/global.css | raw-color | 1 |
| types.ts | raw-color | 1 |

Each finding is covered by one of four allow rules in `drift_scan.py`. A rule names a path, the finding kind and a pattern the source line must match, so a new literal in the same file is still a finding.

| Rule | Covers | Why it is not drift |
|---|---|---|
| `*/__tests__/*` | 3: `components/courses/__tests__/fixtures.ts`, `components/inbox/__tests__/renderInbox.tsx` | Test data. The scanner skips `*.test.*` and `*.spec.*` but not the helpers in `__tests__/` |
| `lib/colors.ts`, the palette rows and `DEFAULT_TIMELINE_COLOR` | 8 | A timeline's color is user data stored as hex per row and parsed by `inkOn()`, so it cannot be a CSS token. This file is its one source. The six `--tl-*` tokens that once copied it were never read and are removed |
| `types.ts`, the `color` field's trailing comment | 1 | The value sits in a `//` comment that documents the backend default |
| `styles/global.css`, `border: 1px solid #888` | 1 | The print stylesheet's event border. Print ink is the same in every theme, and every color token changes with the theme, so no token holds it. This is the one literal with no token |

`components/modals/TimelineEditorModal.tsx` held 7 more, a hex-to-name map that copied the palette. It now names its swatches from `PALETTE_NAMES` in `components/courses/courseUtils.ts`, as the course form does.

One suggestion is wrong [measured]. For `#888` it names `--border-strong (#8a8a8a)`. The dark `--border-strong` is `#3F3C36` (`tokens.css:28`). `#8A8A8A` is the high-contrast value (`tokens.css:234`). Item 6 in section 2 explains why.

## 2. What the scanner missed

Each item is a gap in `design_drift.py` as written, checked against its source.

1. **Lengths, radii, durations and shadows.** It has no rule for any of them. Its rules are `raw-color`, `arbitrary`, `inline-style`, `palette` and `duplicate`. Section 3 counts these by hand [measured].
2. **Tailwind-only rules.** `arbitrary` and `palette` match Tailwind class syntax. The app uses CSS Modules and no Tailwind, so their zeros say nothing [measured].
3. **Named colors.** It matches hex and color functions only. `white` and `black` in the print block of `styles/global.css` go unseen [measured].
4. **Hex inside a data URI.** Its hex pattern needs a literal `#`, so a color written as `%23...` in a data URI goes unseen. The app has none today: the `<select>` chevron in `styles/primitives.css` is drawn with gradients in `--text-muted` [measured].
5. **More than one color function on a line.** It reports only the first `rgb()`, `hsl()` or `oklch()` per line. Outside `tokens.css` the app has no color function at all, so this costs nothing yet [measured].
6. **The theme file wins in the wrong order.** It reads every `--name: #hex` pair in `--theme-file`, and the last one wins. `tokens.css` declares dark first, then light, then high contrast. Any token that high contrast overrides is matched against its high-contrast value. That is how `#888` got `--border-strong (#8a8a8a)` [measured].
7. **Two names for one token.** It loads `tokens.json` as dotted paths (`color.accent-strong`) and the theme file as custom property names (`--border-strong`). Each color appears twice, under both names, with values from different themes [measured].
8. **Translucent tokens.** It reads a token only when `$value` is a hex string or carries `hex`. `tokens.json` gives `hex` only to opaque colors, so the soft, scrim and shadow colors never become suggestions [measured].
9. **Comments.** It skips a line only when the line starts with `//`, `/*`, `*` or `<!--`. A trailing comment is scanned, as `types.ts:7` shows [measured].
10. **Tests in `__tests__/`.** The default allow list has `*.test.*` and `*.spec.*` but not `__tests__/`. Three findings come from there, and the first allow rule in `drift_scan.py` covers them [measured].
11. **Inline styles.** Its pattern reads one line, stops at the first `}`, and flags a style only when it holds a hex, a `px` or `rgb(`. A React style number such as `width: 12` carries no `px` and would pass. In practice no `style={{...}}` prop holds a static value. The static values reach inline styles another way, through kit props such as `<Skeleton width="70%">` and `<Icon size={14}>`. Section 3 counts 348 of them [measured].
12. **CSS Modules.** It reads each file as flat lines with no selector context. It cannot tell a module rule from a `:global(...)` rule. Four modules reach outside themselves with `:global` (`calendar/QuickPeek`, `home/WeeklyReviewWidget`, `shell/Toaster`, `pages/CalendarPage`) [measured]. No module uses `composes:` [measured].
13. **Custom property names.** It does not check that a `var(--name)` refers to a name that is set anywhere. Section 3.5 checks it [measured].
14. **The `duplicate` rule.** It runs only with `--base`, on files a branch adds. In a whole-folder baseline `--inventory` does nothing [measured]. Run on this branch with `--base main --inventory frontend-ui/docs/design/components.md`, it reports 44 duplicates, each a file whose name contains a kit name [measured]. One is a look-alike already in section 3.5 of `components.md`: `shell/LocalAvatar.tsx` for `Avatar`. The rest are a kit component's own `.module.css` or test (`ui/Button.module.css`), feature widgets whose names hold a kit word (`TaskCard`, `InboxItemRow`, `SyncSection`), and substring accidents (`discardGuard` holds `card`, `selection` holds `select`) [inferred from the list].
15. **The allow list.** `*/theme.*` also skips `lib/theme.ts`, which holds no color literal today [measured].

## 3. My counts

`styles/tokens.css` and `styles/fonts.css` define the system and are left out. Tests are left out. The specimen page (`specimen/`) is source and is counted.

The px rule leaves out radius and shadow declarations, which have their own rules. A px value is "on a scale" when it equals a `--space-*`, `--text-*`, `--radius-*`, size (`--control-h-*`, `--row-h`) or layout token, or zero. The scales come from `tokens.json`. An on-scale literal still bypasses the token, so both kinds are drift. The off-scale ones have no token to move to.

### 3.1 Per rule

| Rule | Hits | Files | Detail |
|---|---|---|---|
| color | 13 | 2 | 5 in CSS, 8 in .ts/.tsx |
| px | 465 | 82 | 342 off every scale, 123 on a scale value |
| radius | 0 | 0 | - |
| duration | 2 | 1 | - |
| shadow | 23 | 14 | - |
| style | 0 | 0 | 0 static properties |
| kit-prop | 348 | 77 | Skeleton 191, Icon 109, TLDot 18, ProgressRing 12, Menu 7, Avatar 4, ProgressBar 3, Spinner 2, Popover 2 |

### 3.2 Values

- color values: `white` 2, `black` 2, `#6366f1` 2, `#888` 1, `#10b981` 1, `#f59e0b` 1, `#ec4899` 1, `#06b6d4` 1, `#8b5cf6` 1, `#ef4444` 1
- px off scale: `1px` 241, `1.5px` 8, `18px` 7, `560px` 6, `5px` 6, `20px` 5, `26px` 4, `220px` 4, `160px` 3, `260px` 3, `3px` 3, `420px` 3, `240px` 3, `120px` 3, `72px` 3, `320px` 3, `380px` 3, `200px` 2, `84px` 2, `300px` 2, `520px` 2, `112px` 2, `-3px` 2, `340px` 2, `480px` 2, and 18 more across 15 other values
- px on a scale value, with the token it equals: `2px` 42 (--space-1), `36px` 14 (--text-3xl), `-2px` 13 (--space-1), `6px` 11 (--radius-sm), `16px` 9 (--space-5), `10px` 6 (--radius-lg), `64px` 4 (--rail-w), `22px` 3 (--text-xl), `13px` 3 (--text-sm), `34px` 2 (--row-h), `40px` 2 (--control-h-lg), `17px` 2 (--text-lg), `28px` 2 (--control-h-sm), `48px` 2 (--space-8), `14px` 2 (--text-base), `8px` 2 (--space-3), `440px` 1 (--sheet-w), `4px` 1 (--space-2), `56px` 1 (--topbar-h), `15px` 1 (--text-md)
- radius declarations: none
- durations: `0.001ms` 2
- shadows: `0 0 0 3px var(--accent-soft)` 5, `inset 0 0 0 1px var(--border-strong)` 2, `0 0 0 2px var(--bg-main)` 2, `0 0 0 1px var(--border-strong)` 2, `0 0 0 3px var(--error-soft)` 2, `0 0 0 2px var(--swatch)` 1, `0 0 0 1px var(--mood-color)` 1, `inset 0 0 0 2px var(--error)` 1, `0 0 0 2px var(--bg-panel), 0 0 0 4px var(--text-main)` 1, `0 0 0 0 var(--error-soft)` 1, `0 0 0 4px var(--error-soft)` 1, `inset 0 0 0 1px var(--accent)` 1, `inset 0 0 0 1px var(--border)` 1, `0 0 0 1px var(--accent)` 1, `0 0 0 2px var(--bg-panel)` 1
- kit props: `Icon size=14` 35, `Icon size=13` 19, `Skeleton width="100%"` 15, `Icon size=12` 12, `TLDot size=8` 11, `Skeleton height=12` 10, `Skeleton width="70%"` 9, `Icon size=15` 9, `Skeleton width="60%"` 8, `Icon size=11` 8, `Skeleton height=14` 7, `Skeleton height=13` 7, `Skeleton width="40%"` 7, `Icon size=16` 6, `Skeleton width="45%"` 6, `Skeleton height=11` 6, `Skeleton height=16` 6, `Icon size=18` 5, `Skeleton width=120` 4, `Skeleton height=28` 4, `TLDot size=10` 4, `Skeleton radius=12` 4, `Skeleton width="55%"` 3, `Skeleton radius=8` 3, `Skeleton height=17` 3, `Skeleton radius=999` 3, `Skeleton width=8` 3, `Skeleton height=8` 3, `Skeleton width="50%"` 3, `Skeleton height=40` 3, `Icon size=20` 3, `Skeleton height=32` 3, `Skeleton width="35%"` 3, `Skeleton height=26` 3, `Skeleton width=160` 3, `Skeleton width="65%"` 3, `Skeleton height=72` 3, `Menu width=240` 2, `Menu width=180` 2, `Icon strokeWidth=3` 2, and 95 more across 75 other values

`1px` is 236 of the 337 off-scale px [measured]. Most are hairline borders and outline offsets, which have no token [inferred]. Without `1px`, 101 px literals sit off every scale [measured].

All 8 literal `z-index` values outside `tokens.css` are local stacking. Seven are `1`, and one is `6` in `styles/global.css:63`. Command: `grep -rnE "z-index:\s*-?[0-9]" --include=*.css frontend-ui/src/src` [measured].

### 3.3 Per file

A blank cell is zero. The "px off scale" column counts only off-scale values.

| File | color | px off scale | radius | duration | shadow | style | kit-prop |
|---|---|---|---|---|---|---|---|
| components/CommandPalette.module.css |  | 4 |  |  |  |  |  |
| components/CommandPalette.tsx |  |  |  |  |  |  | 5 |
| components/ConfirmBar.module.css |  | 2 |  |  |  |  |  |
| components/ConfirmBar.tsx |  |  |  |  |  |  | 1 |
| components/NotifPanel.module.css |  | 3 |  |  |  |  |  |
| components/NotifPanel.tsx |  |  |  |  |  |  | 2 |
| components/calendar/CalendarSidebar.module.css |  | 5 |  |  |  |  |  |
| components/calendar/CalendarSidebar.tsx |  |  |  |  |  |  | 8 |
| components/calendar/ExamClusterBanner.module.css |  | 1 |  |  |  |  |  |
| components/calendar/ExamClusterBanner.tsx |  |  |  |  |  |  | 1 |
| components/calendar/ImportShareMenu.tsx |  |  |  |  |  |  | 1 |
| components/calendar/MiniCalendar.module.css |  | 3 |  |  |  |  |  |
| components/calendar/ProcrastinationToast.tsx |  |  |  |  |  |  | 1 |
| components/calendar/QuickCreatePopover.module.css |  | 1 |  |  |  |  |  |
| components/calendar/QuickCreatePopover.tsx |  |  |  |  |  |  | 1 |
| components/calendar/QuickPeek.module.css |  | 1 |  |  |  |  |  |
| components/calendar/QuickPeek.tsx |  |  |  |  |  |  | 6 |
| components/calendar/ScopeDialog.module.css |  | 1 |  |  |  |  |  |
| components/calendar/ScopeDialog.tsx |  |  |  |  |  |  | 1 |
| components/calendar/SelectionBar.module.css |  | 1 |  |  |  |  |  |
| components/calendar/TakeawayToast.module.css |  | 1 |  |  |  |  |  |
| components/calendar/WellnessToast.module.css |  | 1 |  |  |  |  |  |
| components/calendar/WellnessToast.tsx |  |  |  |  |  |  | 1 |
| components/calendar/YearView.module.css |  | 4 |  |  |  |  |  |
| components/calendar/YearView.tsx |  |  |  |  |  |  | 1 |
| components/connections/CalDAVCredentialsModal.tsx |  |  |  |  |  |  | 2 |
| components/connections/ProviderPickerModal.tsx |  |  |  |  |  |  | 2 |
| components/connections/SubscribeDrawerModal.tsx |  |  |  |  |  |  | 3 |
| components/connections/connections.module.css |  | 3 |  |  |  |  |  |
| components/courses/AssignmentsTab.tsx |  |  |  |  |  |  | 11 |
| components/courses/GradesTab.tsx |  |  |  |  |  |  | 9 |
| components/courses/SyllabusTab.tsx |  |  |  |  |  |  | 10 |
| components/courses/courses.module.css |  | 16 |  |  | 2 |  |  |
| components/focus/FocusSidebar.module.css |  | 3 |  |  |  |  |  |
| components/focus/FocusSidebar.tsx |  |  |  |  |  |  | 10 |
| components/focus/KanbanBoard.module.css |  | 3 |  |  |  |  |  |
| components/focus/KanbanBoard.tsx |  |  |  |  |  |  | 1 |
| components/focus/ListView.module.css |  | 2 |  |  |  |  |  |
| components/focus/ListView.tsx |  |  |  |  |  |  | 1 |
| components/focus/PomodoroPanel.module.css |  | 5 |  |  |  |  |  |
| components/focus/PomodoroPanel.tsx |  |  |  |  |  |  | 4 |
| components/home/EnergyMappingWidget.module.css |  | 2 |  |  |  |  |  |
| components/home/EnergyMappingWidget.tsx |  |  |  |  |  |  | 2 |
| components/home/GradeWidget.tsx |  |  |  |  |  |  | 9 |
| components/home/UpNextWidget.tsx |  |  |  |  |  |  | 8 |
| components/home/WeeklyReviewWidget.tsx |  |  |  |  |  |  | 6 |
| components/inbox/InboxItemRow.module.css |  | 2 |  |  |  |  |  |
| components/inbox/InboxItemRow.tsx |  |  |  |  |  |  | 1 |
| components/inbox/InboxPanel.module.css |  | 5 |  |  |  |  |  |
| components/inbox/InboxPanel.tsx |  |  |  |  |  |  | 4 |
| components/journal/JournalRecorder.tsx |  |  |  |  |  |  | 6 |
| components/journal/MoodPicker.tsx |  |  |  |  |  |  | 2 |
| components/journal/journal.module.css |  | 4 |  |  | 2 |  |  |
| components/modals/AutopilotReviewModal.module.css |  | 2 |  |  |  |  |  |
| components/modals/AutopilotReviewModal.tsx |  |  |  |  |  |  | 2 |
| components/modals/AvailabilityModal.module.css |  | 7 |  |  |  |  |  |
| components/modals/AvailabilityModal.tsx |  |  |  |  |  |  | 2 |
| components/modals/CounterProposalModal.module.css |  | 1 |  |  |  |  |  |
| components/modals/CounterProposalModal.tsx |  |  |  |  |  |  | 6 |
| components/modals/EventEditorModal.module.css |  | 14 |  |  |  |  |  |
| components/modals/EventEditorModal.tsx |  |  |  |  |  |  | 13 |
| components/modals/FileImport.module.css |  | 6 |  |  |  |  |  |
| components/modals/ICSImportModal.tsx |  |  |  |  |  |  | 3 |
| components/modals/MissedEventsModal.module.css |  | 1 |  |  |  |  |  |
| components/modals/MissedEventsModal.tsx |  |  |  |  |  |  | 2 |
| components/modals/ModalShell.module.css |  | 6 |  |  |  |  |  |
| components/modals/StudyBlockModal.module.css |  | 5 |  |  |  |  |  |
| components/modals/StudyBlockModal.tsx |  |  |  |  |  |  | 1 |
| components/modals/SyllabusModal.tsx |  |  |  |  |  |  | 2 |
| components/modals/SyncMergeModal.module.css |  | 7 |  |  |  |  |  |
| components/modals/SyncMergeModal.tsx |  |  |  |  |  |  | 6 |
| components/modals/TemplateManagerModal.module.css |  | 1 |  |  |  |  |  |
| components/modals/TemplateManagerModal.tsx |  |  |  |  |  |  | 3 |
| components/modals/TimeBlockTemplateModal.module.css |  | 5 |  |  |  |  |  |
| components/modals/TimelineEditorModal.module.css |  | 4 |  |  | 1 |  |  |
| components/modals/WeeklyReviewModal.module.css |  | 1 |  |  |  |  |  |
| components/modals/WeeklyReviewModal.tsx |  |  |  |  |  |  | 7 |
| components/settings/CloudSyncSection.tsx |  |  |  |  |  |  | 4 |
| components/settings/DataSection.tsx |  |  |  |  |  |  | 1 |
| components/settings/DisconnectDialog.module.css |  | 5 |  |  |  |  |  |
| components/settings/DisconnectDialog.tsx |  |  |  |  |  |  | 1 |
| components/settings/SettingsLayout.module.css |  | 2 |  |  |  |  |  |
| components/settings/SettingsNav.tsx |  |  |  |  |  |  | 1 |
| components/settings/SyncSection.tsx |  |  |  |  |  |  | 4 |
| components/settings/settings.module.css |  | 17 |  |  |  |  |  |
| components/shared/DensityHeatmap.module.css |  | 6 |  |  |  |  |  |
| components/shared/DurationStatsPanel.module.css |  | 2 |  |  |  |  |  |
| components/shared/DurationStatsPanel.tsx |  |  |  |  |  |  | 4 |
| components/shared/Kbd.module.css |  | 1 |  |  |  |  |  |
| components/shared/MentionTextarea.module.css |  | 3 |  |  |  |  |  |
| components/shared/SourceBadge.module.css |  | 1 |  |  |  |  |  |
| components/shared/SuggestionChip.module.css |  | 1 |  |  |  |  |  |
| components/shared/SuggestionChip.tsx |  |  |  |  |  |  | 2 |
| components/shared/TopBar.module.css |  | 5 |  |  | 4 |  |  |
| components/shared/TopBar.tsx |  |  |  |  |  |  | 3 |
| components/shell/JumpToDate.module.css |  | 5 |  |  | 2 |  |  |
| components/shell/JumpToDate.tsx |  |  |  |  |  |  | 1 |
| components/shell/LocalAvatar.module.css |  |  |  |  | 1 |  |  |
| components/shell/ShortcutSheet.module.css |  | 6 |  |  | 1 |  |  |
| components/shell/ShortcutSheet.tsx |  |  |  |  |  |  | 1 |
| components/shell/Sidebar.module.css |  | 4 |  |  |  |  |  |
| components/shell/Sidebar.tsx |  |  |  |  |  |  | 2 |
| components/shell/Toaster.module.css |  | 4 |  |  |  |  |  |
| components/shell/Toaster.tsx |  |  |  |  |  |  | 1 |
| components/sidebar/ContextSidebar.module.css |  | 1 |  |  |  |  |  |
| components/tasks/HabitsPanel.module.css |  | 4 |  |  | 1 |  |  |
| components/tasks/HabitsPanel.tsx |  |  |  |  |  |  | 6 |
| components/tasks/TaskCard.module.css |  | 3 |  |  |  |  |  |
| components/tasks/TaskCard.tsx |  |  |  |  |  |  | 2 |
| components/tasks/TaskTemplatesPanel.module.css |  | 1 |  |  |  |  |  |
| components/tasks/TaskTemplatesPanel.tsx |  |  |  |  |  |  | 3 |
| components/topbar/AccountAvatar.tsx |  |  |  |  |  |  | 1 |
| components/topbar/SearchDropdown.module.css |  | 1 |  |  |  |  |  |
| components/topbar/SyncCenter.module.css |  | 4 |  |  | 1 |  |  |
| components/topbar/SyncCenter.tsx |  |  |  |  |  |  | 3 |
| components/ui/Button.module.css |  | 3 |  |  |  |  |  |
| components/ui/Card.module.css |  | 2 |  |  |  |  |  |
| components/ui/Controls.module.css |  | 14 |  |  | 1 |  |  |
| components/ui/Controls.tsx |  |  |  |  |  |  | 1 |
| components/ui/Dialog.module.css |  | 2 |  |  |  |  |  |
| components/ui/Dialog.tsx |  |  |  |  |  |  | 1 |
| components/ui/Field.module.css |  | 9 |  |  | 2 |  |  |
| components/ui/Field.tsx |  |  |  |  |  |  | 4 |
| components/ui/Layout.module.css |  | 7 |  |  |  |  |  |
| components/ui/Layout.tsx |  |  |  |  |  |  | 3 |
| components/ui/Menu.module.css |  | 6 |  |  |  |  |  |
| components/ui/Menu.tsx |  |  |  |  |  |  | 1 |
| lib/colors.ts | 8 |  |  |  |  |  |  |
| pages/AccountSettingsPage.module.css |  | 4 |  |  |  |  |  |
| pages/AccountSettingsPage.tsx |  |  |  |  |  |  | 13 |
| pages/CalendarPage.module.css |  | 8 |  |  | 1 |  |  |
| pages/ConnectionDetailPage.tsx |  |  |  |  |  |  | 14 |
| pages/ConnectionsPages.module.css |  | 7 |  |  |  |  |  |
| pages/ConnectionsSettingsPage.tsx |  |  |  |  |  |  | 8 |
| pages/CoursesPage.module.css |  | 2 |  |  | 2 |  |  |
| pages/CoursesPage.tsx |  |  |  |  |  |  | 17 |
| pages/FocusPage.module.css |  | 2 |  |  |  |  |  |
| pages/FocusPage.tsx |  |  |  |  |  |  | 4 |
| pages/HomePage.module.css |  | 1 |  |  |  |  |  |
| pages/HomePage.tsx |  |  |  |  |  |  | 8 |
| pages/InboxPage.module.css |  | 1 |  |  |  |  |  |
| pages/InboxPage.tsx |  |  |  |  |  |  | 6 |
| pages/JournalPage.module.css |  | 1 |  |  |  |  |  |
| pages/JournalPage.tsx |  |  |  |  |  |  | 9 |
| pages/OnboardingPage.module.css |  | 10 |  |  |  |  |  |
| pages/OnboardingPage.tsx |  |  |  |  |  |  | 8 |
| pages/SignInPage.module.css |  | 7 |  |  |  |  |  |
| pages/SignInPage.tsx |  |  |  |  |  |  | 3 |
| pages/SyncReviewPage.module.css |  | 7 |  |  |  |  |  |
| pages/SyncReviewPage.tsx |  |  |  |  |  |  | 17 |
| pages/TaskBoardPage.module.css |  | 4 |  |  |  |  |  |
| pages/TaskBoardPage.tsx |  |  |  |  |  |  | 6 |
| specimen/DisplaySheet.tsx |  |  |  |  |  |  | 16 |
| specimen/OverlaysSheet.tsx |  |  |  |  |  |  | 2 |
| specimen/Specimen.module.css |  | 17 |  |  |  |  |  |
| styles/global.css | 5 | 5 |  | 2 |  |  |  |
| styles/primitives.css |  | 14 |  |  | 2 |  |  |
| **all files** | 13 | 342 | 0 | 2 | 23 | 0 | 348 |

### 3.4 Inline styles

No `style={{...}}` prop in the app holds a static value.

There are 59 `style={` props outside tests. Each holds a runtime value such as a position, a timeline color or a size prop. Command: `grep -rn "style={" --include=*.tsx frontend-ui/src/src`, leaving out `__tests__/` and `src/test/` [measured].

### 3.5 Custom property names

Over all `.css`, `.ts` and `.tsx` files, tests included.

115 custom property names are read through `var()`, and 0 of them are never set.
