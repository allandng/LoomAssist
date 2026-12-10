# Component inventory

This file records the UI kit as it is today. It changes nothing.

Every count here comes from a command, run from the worktree root.

| Command | Produces |
|---|---|
| `python -I -X utf8 frontend-ui/docs/design/components_inventory.py` | Section 1 columns Component, Path, Variants, Sizes, Used in. Section 2 counts |
| `python -I -X utf8 frontend-ui/docs/design/components_inventory.py --frames` | The rules behind the table in 3.6 |
| `python -I -X utf8 frontend-ui/docs/design/components_inventory.py --local` | Section 4, the look-alike list |
| `python -I -X utf8 frontend-ui/docs/design/components_inventory.py --raw` | Section 5, native form tags |
| `python -I -X utf8 frontend-ui/docs/design/components_inventory.py --check` | Exit 1 when an export has no row, a "Used in" count differs, or the tables in sections 2, 4 or 5 differ from the code |

The States and Use-it-for columns are written by hand. They come from reading `components/ui/*.tsx` and the pseudo-class selectors in `components/ui/*.module.css`.

"Used in" counts files outside the defining file, with comments removed and tests left out (`__tests__/`, `*.test.*`, `src/test/`). The specimen page (`specimen/`) is left out too: it renders every export once to show it, so counting it would add a file to every row and hide the exports no screen renders.
- For a component, it counts JSX tags such as `<Button`.
- For `confirm`, `prompt` and `Icons`, it counts the files that import the name (an alias counts) and the calls made through that import.

Paths are relative to `frontend-ui/src/src/`.

## 1. The kit

All 41 names exported from `components/ui/index.ts`. The last five are re-exported from `components/shared/`.

| Component | Path | Variants | Sizes | States | Use it for | Used in: files (uses) |
|---|---|---|---|---|---|---|
| `Button` | components/ui/Button.tsx | primary, secondary (default), ghost, subtle, danger | sm, md (default), lg | hover, pressed, focus-visible, disabled, `loading` (spinner, disabled), `block`. Slots `icon`, `iconRight`, `kbd` | Every action with a text label. Use danger only for the action that destroys | 68 (211) |
| `IconButton` | components/ui/Button.tsx | subtle (default), ghost | sm 28px, md 32px (default), lg 40px, the `--control-h-*` sizes | hover, focus-visible, disabled, `active` (toggled on). `label` is a required prop and names the button | An action shown as an icon only | 40 (85) |
| `Field` | components/ui/Field.tsx | - | - | `inline` (label beside the control). Slots `label`, `labelRight`, `hint`, `error` | Wraps one control with its label, hint and error | 16 (55) |
| `Input` | components/ui/Field.tsx | - | sm, md (default) | hover, focus, disabled, `invalid` (`aria-invalid`). Slot `icon` | A single-line text, number, date or time entry | 21 (66) |
| `Textarea` | components/ui/Field.tsx | - | - | hover, focus, disabled, `invalid` | Multi-line text entry | 3 (3) |
| `Select` | components/ui/Field.tsx | - | sm, md | hover, focus, disabled, `invalid` | A native single choice from a list | 16 (25) |
| `Switch` | components/ui/Field.tsx | - | sm, md (default) | `checked`, `disabled`, focus-visible. Slots `label`, `description` | An on/off setting that applies at once | 9 (19) |
| `Checkbox` | components/ui/Field.tsx | - | - | checked, disabled, focus-visible, hover. `round` shape. `color` sets `--cb-color` inline | Marking an item done, or one choice in a set | 8 (8) |
| `Card` | components/ui/Card.tsx | `as`: div, section, article | - | `flush` (no padding), `elevated`, `interactive` (hover, focus-visible) | A bordered surface that groups related content | 24 (50) |
| `CardHeader` | components/ui/Card.tsx | - | - | `compact`. Slots `icon`, `description`, `actions` | The title row of a Card | 18 (28) |
| `CardBody` | components/ui/Card.tsx | - | - | - | The padded body of a Card | 18 (29) |
| `CardFooter` | components/ui/Card.tsx | - | - | - | The action row of a Card | 4 (4) |
| `Page` | components/ui/Layout.tsx | `narrow`: true, md, lg | - | `bare` (no padding, for pages with their own left panel) | The root of every routed page | 9 (10) |
| `PageHeader` | components/ui/Layout.tsx | - | - | Slots `eyebrow`, `description`, `actions` | The title block at the top of a page | 7 (7) |
| `Section` | components/ui/Layout.tsx | - | - | `small` (smaller heading). Slots `description`, `actions` | A titled group inside a page | 7 (15) |
| `EmptyState` | components/ui/Layout.tsx | `actionVariant`: primary (default), secondary | - | `compact`. Slots `icon`, `description`, `action` (with `kbd`), `secondary` | What a list or panel shows when it has nothing | 31 (39) |
| `Toolbar` | components/ui/Layout.tsx | - | - | - | A row of filters and actions above a list | 3 (3) |
| `ToolbarSpacer` | components/ui/Layout.tsx | - | - | - | Pushes the rest of a Toolbar to the far end | 3 (3) |
| `ToolbarDivider` | components/ui/Layout.tsx | - | - | - | A vertical rule between Toolbar groups. Not used anywhere | 0 (0) |
| `StatTile` | components/ui/Layout.tsx | `tone`: neutral (default), accent, success, warning, error | - | hover and focus-visible when `onClick` is set. Slots `icon`, `sub` | One number with its label, as on Home | 1 (4) |
| `Row` | components/ui/Layout.tsx | - | - | `divider`, `top` (aligns the control to the top). Slots `icon`, `description` | A settings row with its label on the left and a control on the right | 8 (41) |
| `Segmented` | components/ui/Controls.tsx | - | sm, md (default) | selected, hover, focus-visible. Options take `icon`, `kbd`, `iconOnly` | Two to five mutually exclusive views, such as the calendar view switcher | 6 (8) |
| `Tabs` | components/ui/Controls.tsx | - | - | selected, hover, focus-visible. Items take `count`, `icon` | Tabbed panels. Not used anywhere | 0 (0) |
| `Badge` | components/ui/Controls.tsx | `tone`: neutral (default), accent, success, warning, error, info, or a custom `color` | sm, md (default) | `dot`, `outline`. Slot `icon` | A short status or count label | 52 (114) |
| `Avatar` | components/ui/Controls.tsx | initials on a flat accent tint, or an image (`src`) | `size` in px, default 28 (set inline) | - | A signed-in person, or the saved display name in local mode | 3 (4) |
| `ProgressRing` | components/ui/Controls.tsx | - | `size` in px, default 120. `stroke` | `color`, `trackColor` | A circular progress or timer with content in the middle | 4 (4) |
| `ProgressBar` | components/ui/Controls.tsx | - | - | - | A linear progress value | 3 (3) |
| `Spinner` | components/ui/Controls.tsx | - | `size` in px, default 16 | - | Indeterminate wait outside a button | 1 (1) |
| `Skeleton` | components/ui/Controls.tsx | - | - | - | A placeholder while a list loads | 30 (102) |
| `Tooltip` | components/ui/Controls.tsx | `side`: top (default), bottom, left, right | - | `delay` | A label for a control that has no visible text | 3 (6) |
| `Menu` | components/ui/Menu.tsx | `align`: start (default), end. `side`: bottom (default), top | `width` | Items take `danger`, `disabled`, `checked`, `kbd`, `icon`. Item highlight on hover and arrow keys | A dropdown of actions opened from a trigger | 7 (11) |
| `Popover` | components/ui/Menu.tsx | `align`: start (default), end, center | `width` | `open`. Anchored to an element | A free-form panel anchored to a trigger, such as the bell panel and Sync Center | 2 (2) |
| `DialogHost` | components/ui/Dialog.tsx | - | - | - | Mounted once in `App.tsx`. Renders `confirm()` and `prompt()` | 1 (1) |
| `confirm` | components/ui/dialogStore.ts | - | - | - | Ask before an action. It returns a promise of true or false | 19 (29) |
| `prompt` | components/ui/dialogStore.ts | - | - | - | Ask for one line of text | 5 (10) |
| `Icon` | components/shared/Icon.tsx | - | `size` in px, default 16. `strokeWidth` 1.75 | - | Draws one glyph from `Icons` | 52 (109) |
| `Icons` | components/shared/Icon.tsx | - | - | - | The glyph set, as path data | 85 (507) |
| `Kbd` | components/shared/Kbd.tsx | - | `small` | - | A key or shortcut hint | 8 (15) |
| `Chip` | components/shared/Chip.tsx | - | - | - | A small pill. Without `color` it is accent; with `color` the fill is that hue at 13% and the text is the hue at 30% mixed into `--text-main`, which keeps 4.5:1 for any picked color. Exported; only the specimen renders it | 0 (0) |
| `TLDot` | components/shared/TLDot.tsx | - | `size` in px, default 8 (set inline) | - | The color dot of a timeline | 17 (21) |
| `SectionLabel` | components/shared/SectionLabel.tsx | - | - | - | A small muted label in sentence case, with an optional control at the right. Exported; only the specimen renders it | 0 (0) |

Four exports are rendered on no screen [measured]. They are `ToolbarDivider`, `Tabs`, `Chip` and `SectionLabel`. The specimen renders all four (`specimen/DisplaySheet.tsx`, `specimen/ColorSheet.tsx`, `specimen/TypeSheet.tsx`).

`ModalShell.tsx` exports four more names outside the kit. `ModalFooter` is used in 15 files, `ModalStack` in 9, `ModalNotice` in 7 and `FieldLabel` in none. Command: `grep -rlw <name> --include=*.tsx components pages`, leaving out `__tests__` and `ModalShell.tsx` [measured].

## 2. Global classes in `styles/primitives.css`

The count is the number of `.ts`, `.tsx` and `.css` files, other than `primitives.css`, that name the class.

| Global class | Files using it |
|---|---|
| `.loom-btn-danger` | 0 |
| `.loom-btn-ghost` | 0 |
| `.loom-btn-icon` | 0 |
| `.loom-btn-lg` | 0 |
| `.loom-btn-primary` | 0 |
| `.loom-btn-secondary` | 1 |
| `.loom-btn-sm` | 1 |
| `.loom-btn-subtle` | 0 |
| `.loom-card` | 0 |
| `.loom-card-pad` | 0 |
| `.loom-dim` | 0 |
| `.loom-divider` | 0 |
| `.loom-field` | 1 |
| `.loom-hint` | 0 |
| `.loom-hint-error` | 0 |
| `.loom-label` | 0 |
| `.loom-mono` | 0 |
| `.loom-muted` | 0 |
| `.loom-page` | 0 |
| `.loom-page-desc` | 0 |
| `.loom-page-header` | 0 |
| `.loom-page-narrow` | 0 |
| `.loom-page-title` | 0 |
| `.loom-row` | 0 |
| `.loom-stack` | 0 |

Only three uses exist, in two files [measured]:
- `components/modals/MissedEventsModal.tsx:106` uses `className="loom-btn-secondary loom-btn-sm"` on a raw `<button>`.
- `components/ui/Dialog.tsx:107` and `:118` use `className="loom-field"` on the raw `<input>` and `<textarea>` of `prompt()`.

The other 22 classes are dead [measured]. `CLAUDE.md` and `DESIGN.md` still present them as the global equivalents of the kit [measured]. A redesign that restyles only `components/ui` leaves these three uses on the old look [inferred].

## 3. Duplicates and the real one

Each entry says what exists, which one I would call the real one, and why. Nothing here was changed.

### 3.1 Buttons

| What | Evidence | Real one | Why |
|---|---|---|---|
| `.loom-btn-*` globals | 1 use (`MissedEventsModal.tsx:106`) | `Button` | `Button` has 211 uses in 68 files and carries loading, icon and kbd slots. The globals carry none |
| Raw `<button>` outside `components/ui` | 47 tags in 36 files (Section 5) | `Button`, `IconButton` | Most are custom hit targets the kit does not cover, such as year and mini-calendar day cells, heatmap cells, the mood picker and the task title. These are not duplicates. The rest copy the kit look by hand [inferred] |
| `AccountAvatar.module.css .btn` (32px, round, transparent) | On a raw `<button>` around the avatar | `IconButton` | Same role as an icon-only button with a round radius |
| `Sidebar.module.css .searchBtn` (32px, 1px border, `--radius-md`, `--bg-elevated`) | A button made to look like an `Input` | `Input` look | It copies the `Input` recipe by hand. A change to Input does not reach it |
| `NotifPanel.module.css .expandBtn` (text-only, `--accent-text`) | Link-style button | `Button variant="ghost" size="sm"` | The kit has no link variant. This is the closest |
| `journal.module.css .recordBtn` (64px round accent) and `PomodoroPanel.module.css .mainBtn` | One hero control each | Keep local | Each is the main control of its screen, with no kit equivalent and no second use |

### 3.2 Fields and inputs

| What | Evidence | Real one | Why |
|---|---|---|---|
| `.loom-field` | 2 uses, both inside `Dialog.tsx` | `Input`, `Textarea` | The kit's own `prompt()` dialog styles its inputs with the global class, not with `Input`. A restyle of `Input` would leave `prompt()` on the old field |
| Borderless search inputs: `TopBar .searchInput`, `CommandPalette .input`, `ShortcutSheet .searchInput`, `JumpToDate .input` | 4 copies. Each is transparent, borderless and `--text-main`, at `--text-sm`, `--text-lg`, `--text-sm` and `--text-base` | `Input` with `icon` | `Input` already has an `icon` slot. These four sit inside a framed row and draw the frame themselves |
| Borderless title inputs: `EventEditorModal .titleInput` (`--text-2xl`), `QuickCreatePopover .titleInput` (`--text-lg`) | 2 copies, both `--font-display` at weight 400 | `Input` | Same "large inline title" pattern twice. The kit has no borderless size |
| `ModalShell.tsx FieldLabel` | Exported, 0 uses | `Field` label | Dead copy of the Field label |
| `settings .ctlInput/.ctlInputSm/.ctlSelect`, `AccountSettingsPage .nameInput`, `ConnectionsPages .dirSelect` | Width only | Not duplicates | They size a kit `Input` or `Select` |
| Raw `<input>` outside `components/ui` | 13 tags in 11 files (Section 5) | `Input` | File pickers and color inputs are legit. The search and title inputs above are not |

### 3.3 Chips, badges and pills

| What | Evidence | Real one | Why |
|---|---|---|---|
| `Chip` (`shared/Chip.tsx`) | 0 uses on screens | `Badge` | `Badge` has tones, sizes, custom color and 114 uses. `Chip` is a smaller Badge with a custom color that no screen renders |
| Count badges on icons: `TopBar .badge` (`--error`), `Sidebar .railBadge` (the neutral Badge tint, made opaque), `SyncCenter .triggerBadge` (`--warning`) | 3 copies of one shape: min-width and height `--space-5`, `--radius-full`, `--text-2xs`. The two solid ones set `--text-on-accent` | `Badge` | One missing Badge variant (a count on an icon). Today it is copied three times with three colors |
| `EventEditorModal .chip` (22px, `--bg-subtle`, `--radius-xs`, with a remove button) | 1 copy | `Badge` | The kit has no removable chip. Badge is the nearest |
| `TodayLineFreshness .badge` (`--font-numeric`, `--bg-panel`) | 1 copy | `Badge outline` | A neutral pill |
| `QuickCreatePopover .templateChip` (`--radius-sm`, clickable) | 1 copy | `Button size="sm"` | It is a small button drawn by hand |
| `CalendarPage .pill`, `.deadlineChip`, `.travelChip`, `.prepPill` | Inside the event pill | Keep local | `CLAUDE.md` calls the pill anatomy sacred, and FullCalendar renders it. These chips live inside the pill |
| `SuggestionChip` (`shared/`) | 1 use. Full-width row, 1px border, `--radius-md` | `Card interactive` | The name says chip. It is a selectable card row |
| `SourceBadge` (`shared/`) | 2 uses | Keep local | Glyph, connection name and time. It is not a badge, despite the name |

### 3.4 Key hints

| What | Evidence | Real one | Why |
|---|---|---|---|
| `Kbd` (`shared/Kbd.tsx`) | 8 files (15) | `Kbd` | The only one used across screens |
| `Button.module.css .kbd` | 16px tall, `--radius-xs`, `currentColor` at 14% | `Kbd small` | A second key-hint recipe inside the kit |
| `Controls.module.css .segKbd` | `padding: 0 3px`, `currentColor` at 10% | `Kbd small` | A third recipe inside the kit |
| `Menu.module.css .itemKbd` | `padding: 1px var(--space-2)`, `--bg-subtle` | `Kbd small` | A fourth recipe inside the kit |
| `Sidebar .itemKbd/.searchKbd`, `TopBar .searchKbd` | Each wraps a `<Kbd small>` | Not duplicates | They only position a `Kbd` |

The same keyboard hint has four looks: `Kbd`, Button, Segmented and Menu [measured]. Restyling `Kbd` alone changes one of the four [inferred].

### 3.5 Dots and avatars

| What | Evidence | Real one | Why |
|---|---|---|---|
| `TLDot` vs `Badge dot` | `TLDot` 17 files. `Badge dot` is 6px and sits inside a badge | Keep both | `TLDot` is a timeline's color. `Badge dot` is a status marker inside a label. They differ in role |
| `LocalAvatar` (`shell/`) | 3 uses. Person glyph on `--bg-subtle` with a 1px inset ring | `Avatar` | A missing Avatar variant for local mode. `AccountAvatar` already picks between the two |
| `AccountAvatar` (`topbar/`) | Wraps `Avatar` or `LocalAvatar` in a button | Not a duplicate | A composition |

### 3.6 Modal frames

Eight modules draw a scrim and a panel. Command: `components_inventory.py --frames` prints every rule summarized here [measured]. The `modalLayers` column comes from `grep -rn pushModalLayer frontend-ui/src/src`, which finds only `ModalShell.tsx` and `Dialog.tsx` [measured].

| Module | Scrim | Panel | Width | z-index | Registers in `modalLayers` |
|---|---|---|---|---|---|
| `modals/ModalShell.module.css` | `--overlay-scrim` (dialog). 40% scrim (sheet) | `--bg-elevated`, `--radius-lg`, `--shadow-modal` (dialog). `--bg-panel`, no radius, `--shadow-modal` (sheet) | `--modal-w` (400/520/680/880) or `--sheet-w` | `--z-modal`, `--z-sheet` | yes |
| `ui/Dialog.module.css` (`confirm`, `prompt`) | same | same as dialog | 420px | `--z-modal` | yes |
| `calendar/ScopeDialog.module.css` | same | same | 440px | `--z-modal` | no |
| `settings/DisconnectDialog.module.css` | same | same | 520px | `--z-modal` | no |
| `shell/JumpToDate.module.css` | same | same | 340px | `--z-modal` | no |
| `shell/ShortcutSheet.module.css` | same | same | 560px | `--z-modal` | no |
| `CommandPalette.module.css` | same | same | 560px | `--z-palette` | no |
| `inbox/InboxPanel.module.css` | `.scrim` | `--bg-panel`, `--shadow-modal` | `--sheet-w` | `--z-sheet` | no |

No scrim is blurred [measured].

- The real one is `ModalShell` [inferred]. It is used by 16 files. It owns the focus trap, the escape stack, the invoker restore, the discard bar and `modalLayers`.
- `ScopeDialog` and `DisconnectDialog` are alert dialogs that copy its frame and its `fadeIn` and `panelIn` keyframes by hand.
- `JumpToDate`, `ShortcutSheet` and `CommandPalette` copy the dialog panel, each with its own entry keyframes (`jumpIn`, `sheetIn`, `paletteIn`).
- The `InboxPanel` copies the sheet's surface and shadow, with its own `slideIn`.
- `fadeIn` is declared 7 times and `panelIn` 4 times across these modules. Command: `grep -rn "@keyframes" --include=*.css frontend-ui/src/src` [measured].
- A restyle of the modal radius, shadow or motion must touch 8 modules, not one [inferred].

### 3.7 Popovers, menus and toasts

| What | Evidence | Real one | Why |
|---|---|---|---|
| `QuickCreatePopover` | Own portal, `role="dialog"`, own `quickCreateIn` keyframes | `Popover` | It opens at a time slot, not at an element. `Popover` takes `anchor: HTMLElement`, so it cannot serve this today |
| `SearchDropdown .dropdown` | Own listbox | `Popover` look | It is a listbox under the search field, with its own surface recipe |
| `MentionTextarea` suggestion list | Own `menuIn` keyframes, a copy of `Menu.module.css menuIn` | `Menu` look | Same motion name, declared twice |
| `NotifPanel`, `SyncCenter` | Both render `<Popover>` | `Popover` | Already on the kit |
| `Toaster .toast` | `--radius-lg`, `--shadow-toast`, `toastIn` | `Toaster` | The transient notification surface |
| `WellnessToast .toast` (also used by `ProcrastinationToast`), `TakeawayToast .toast` | `--radius-md`, `--shadow-toast`, `--panel-w` wide, no entry motion | `Toaster` surface | The same surface at a different radius. They are docked prompts, not transient toasts, so the component stays separate. The radius split is drift |

### 3.8 Spinners, skeletons and empty states

| What | Evidence | Real one | Why |
|---|---|---|---|
| Local `@keyframes spin` | `connections`, `EventEditorModal`, `MissedEventsModal`, `Toaster`, `SyncCenter`, plus `Button` and `Controls` inside the kit: 7 copies | `Spinner` | `Spinner` has 1 use. Five modules spin their own icon |
| `.skeleton*` classes in 17 modules | They lay out `<Skeleton>` rows | Not duplicates | `Skeleton` has 102 uses. The local classes set row widths and gaps |
| `.empty*` classes in 11 modules | One-line "nothing here" text in lists and dropdowns | `EmptyState compact` for panels | `EmptyState` has 39 uses. A one-line empty row inside a listbox is fine as local text |

## 4. Look-alike scan

This is the output of `components_inventory.py --local`. It lists the module classes and the components outside `components/ui` and `specimen/` whose names contain a kit family word. A name match is a lead, not a verdict. Section 3 says which leads are real duplicates.

| Family | Files | Names | Where |
|---|---|---|---|
| button | 11 | 15 | components/calendar/CalendarSidebar.module.css: .collapseBtn, .footerBtn, .rowMenuBtn<br>components/calendar/QuickPeek.module.css: .deleteBtn<br>components/calendar/TakeawayToast.module.css: .muteBtn<br>components/focus/PomodoroPanel.module.css: .mainBtn<br>components/journal/journal.module.css: .recordBtn, .recordBtnActive<br>components/NotifPanel.module.css: .expandBtn<br>components/NotifPanel.tsx: ActionButton()<br>components/shell/Sidebar.module.css: .railBtn, .searchBtn<br>components/tasks/TaskCard.module.css: .titleButton<br>components/topbar/AccountAvatar.module.css: .btn<br>pages/CalendarPage.module.css: .showPanelBtn |
| chip / badge / pill | 17 | 28 | components/calendar/QuickCreatePopover.module.css: .templateChip<br>components/calendar/TodayLineFreshness.module.css: .badge<br>components/home/UpNextWidget.module.css: .badges<br>components/modals/EventEditorModal.module.css: .chip, .chipRemove, .chips<br>components/modals/FileImport.module.css: .badges<br>components/shared/Chip.module.css: .chip<br>components/shared/Chip.tsx: Chip()<br>components/shared/SourceBadge.tsx: SourceBadge()<br>components/shared/SuggestionChip.module.css: .chip<br>components/shared/SuggestionChip.tsx: SuggestionChip()<br>components/shared/TopBar.module.css: .badge<br>components/shell/Sidebar.module.css: .itemBadge, .railBadge<br>components/tasks/TaskCard.tsx: DueChip()<br>components/topbar/SyncCenter.module.css: .triggerBadge<br>pages/CalendarPage.module.css: .deadlineChip, .deadlineChipUrgent, .pill, .pillChips, .pillChk, .pillTime, .pillTitle, .prepPill, .travelChip<br>pages/CalendarPage.tsx: EventPill()<br>pages/SyncReviewPage.module.css: .detailBadges |
| field / input | 22 | 40 | components/calendar/QuickCreatePopover.module.css: .titleInput, .tlSelect<br>components/CommandPalette.module.css: .input, .inputIcon, .inputRow<br>components/courses/courses.module.css: .weightInput<br>components/focus/KanbanBoard.module.css: .addInput<br>components/focus/ListView.module.css: .addInput<br>components/modals/EventEditorModal.module.css: .dateInput, .timeInput, .titleInput, .tlSelect, .travelInput<br>components/modals/EventEditorModal.tsx: NLTimeInput()<br>components/modals/FileImport.module.css: .fileInput<br>components/modals/ModalShell.module.css: .fieldLabel, .fieldLabelRow<br>components/modals/ModalShell.tsx: FieldLabel()<br>components/modals/SyncMergeModal.module.css: .fieldName<br>components/modals/TimelineEditorModal.module.css: .colorInput, .courseFields<br>components/settings/DisconnectDialog.module.css: .select<br>components/settings/settings.module.css: .ctlInput, .ctlInputSm, .ctlSelect, .fileInput, .vaultFields<br>components/shared/MentionTextarea.tsx: MentionTextarea()<br>components/shared/TopBar.module.css: .searchInput<br>components/shell/JumpToDate.module.css: .dateInput, .field, .fieldIcon, .input<br>components/shell/ShortcutSheet.module.css: .searchInput<br>pages/AccountSettingsPage.module.css: .nameInput<br>pages/ConnectionsPages.module.css: .dirSelect<br>pages/SyncReviewPage.module.css: .field, .fieldEmpty, .fields<br>pages/TaskBoardPage.module.css: .addInput |
| switch / checkbox | 4 | 4 | components/calendar/QuickPeek.module.css: .checkToggle<br>components/modals/StudyBlockModal.module.css: .switchCell<br>components/shell/Sidebar.module.css: .toggleRow<br>components/sidebar/ContextSidebar.module.css: .toggle |
| tabs / segmented | 5 | 5 | components/courses/AssignmentsTab.tsx: AssignmentsTab()<br>components/courses/courses.module.css: .tabStack<br>components/courses/GradesTab.tsx: GradesTab()<br>components/courses/SyllabusTab.tsx: SyllabusTab()<br>pages/CoursesPage.module.css: .tabPanel |
| kbd | 4 | 5 | components/shared/Kbd.module.css: .kbd<br>components/shared/Kbd.tsx: Kbd()<br>components/shared/TopBar.module.css: .searchKbd<br>components/shell/Sidebar.module.css: .itemKbd, .searchKbd |
| avatar | 4 | 4 | components/shell/LocalAvatar.module.css: .avatar<br>components/shell/LocalAvatar.tsx: LocalAvatar()<br>components/shell/SidebarAccount.module.css: .avatarWrap<br>components/topbar/AccountAvatar.tsx: AccountAvatar() |
| card / tile | 17 | 24 | components/connections/connections.module.css: .providerCard, .providerCardDisabled<br>components/connections/ProviderPickerModal.tsx: ProviderCard()<br>components/focus/KanbanBoard.module.css: .cards<br>components/journal/journal.module.css: .moodCard, .moodCardActive<br>components/modals/AvailabilityModal.module.css: .slotCard<br>components/settings/SyncSection.tsx: LanSyncCard(), SubscriptionsCard()<br>components/tasks/TaskCard.module.css: .card, .cardMeta, .cardText, .cardTop<br>components/tasks/TaskCard.tsx: TaskCard()<br>pages/AccountSettingsPage.tsx: LoadingCard()<br>pages/CalendarPage.module.css: .emptyCard<br>pages/ConnectionsSettingsPage.tsx: ConnectionCard()<br>pages/InboxPage.module.css: .captureCard<br>pages/OnboardingPage.module.css: .card, .providerCard<br>pages/SignInPage.module.css: .card<br>pages/SyncReviewPage.module.css: .compareCard<br>pages/SyncReviewPage.tsx: CompareCard()<br>pages/TaskBoardPage.module.css: .cards |
| empty state | 17 | 21 | components/calendar/YearView.module.css: .empty, .semesterEmpty<br>components/CommandPalette.module.css: .empty<br>components/courses/courses.module.css: .weightsEmpty<br>components/focus/KanbanBoard.module.css: .colEmpty<br>components/home/UpNextWidget.module.css: .emptyWrap<br>components/journal/journal.module.css: .bar_empty, .entryEmpty<br>components/modals/AvailabilityModal.module.css: .emptySlots<br>components/modals/StudyBlockModal.module.css: .emptyMsg<br>components/modals/SyncMergeModal.module.css: .diffEmpty<br>components/modals/WeeklyReviewModal.module.css: .empty<br>components/settings/DisconnectDialog.module.css: .empty<br>components/shared/DensityHeatmap.module.css: .heatmapEmpty<br>components/shell/ShortcutSheet.module.css: .empty<br>components/topbar/SearchDropdown.module.css: .empty<br>pages/CalendarPage.module.css: .emptyOverlay, .fc-list-empty<br>pages/SyncReviewPage.module.css: .listEmpty, .reasonsEmpty<br>pages/TaskBoardPage.module.css: .columnEmpty |
| menu / popover | 7 | 10 | components/calendar/ImportShareMenu.tsx: ImportShareMenu()<br>components/calendar/QuickCreatePopover.module.css: .popover<br>components/calendar/QuickCreatePopover.tsx: QuickCreatePopover()<br>components/topbar/SearchDropdown.module.css: .dropdown<br>components/topbar/SearchDropdown.tsx: SearchDropdown()<br>components/topbar/SyncCenter.module.css: .popover<br>pages/CalendarPage.module.css: .fc-popover, .fc-popover-body, .fc-popover-close, .fc-popover-header |
| dialog / modal / sheet | 29 | 40 | components/calendar/ScopeDialog.module.css: .backdrop<br>components/calendar/ScopeDialog.tsx: ScopeDialog()<br>components/CommandPalette.module.css: .backdrop, .dialog<br>components/connections/CalDAVCredentialsModal.tsx: CalDAVCredentialsModal()<br>components/connections/ProviderPickerModal.tsx: ProviderPickerModal()<br>components/connections/SubscribeDrawerModal.tsx: SubscribeDrawerModal()<br>components/inbox/InboxPanel.module.css: .scrim<br>components/modals/AutopilotReviewModal.tsx: AutopilotReviewModal()<br>components/modals/AvailabilityModal.tsx: AvailabilityModal()<br>components/modals/CounterProposalModal.tsx: CounterProposalModal()<br>components/modals/EventEditorModal.tsx: EventEditorModal()<br>components/modals/ICSImportModal.tsx: ICSImportModal()<br>components/modals/MissedEventsModal.tsx: MissedEventsModal()<br>components/modals/ModalRoot.tsx: ModalRoot()<br>components/modals/ModalShell.module.css: .backdrop, .dialog, .sheet, .sheetRoot, .sheetScrim<br>components/modals/ModalShell.tsx: ModalShell(), ModalFooter(), ModalStack(), ModalNotice()<br>components/modals/StudyBlockModal.tsx: StudyBlockModal()<br>components/modals/SyllabusModal.tsx: SyllabusModal()<br>components/modals/SyncMergeModal.tsx: SyncMergeModal()<br>components/modals/TemplateManagerModal.tsx: TemplateManagerModal()<br>components/modals/TimeBlockTemplateModal.tsx: TimeBlockTemplateModal()<br>components/modals/TimelineEditorModal.tsx: TimelineEditorModal()<br>components/modals/WeeklyReviewModal.tsx: WeeklyReviewModal()<br>components/settings/DisconnectDialog.module.css: .backdrop<br>components/settings/DisconnectDialog.tsx: DisconnectDialog()<br>components/shell/JumpToDate.module.css: .backdrop, .dialog<br>components/shell/ShortcutSheet.module.css: .backdrop, .sheet<br>components/shell/ShortcutSheet.tsx: ShortcutSheet()<br>contexts/ModalContext.tsx: ModalContext(), ModalProvider() |
| toast | 7 | 8 | components/calendar/ProcrastinationToast.tsx: ProcrastinationToast()<br>components/calendar/TakeawayToast.module.css: .toast<br>components/calendar/TakeawayToast.tsx: TakeawayToast()<br>components/calendar/WellnessToast.module.css: .toast<br>components/calendar/WellnessToast.tsx: WellnessToast()<br>components/shell/Toaster.module.css: .toast<br>components/shell/Toaster.tsx: Toaster(), Toast() |
| spinner / skeleton | 15 | 22 | components/courses/courses.module.css: .skeletonRow<br>components/home/UpNextWidget.module.css: .skeletonRow<br>components/home/WeeklyReviewWidget.module.css: .skeleton<br>components/inbox/InboxPanel.module.css: .skeletonRow<br>components/shared/DurationStatsPanel.module.css: .skeleton<br>components/tasks/HabitsPanel.module.css: .skeleton<br>components/tasks/TaskTemplatesPanel.module.css: .skeleton<br>pages/AccountSettingsPage.module.css: .skeletonRows<br>pages/CoursesPage.module.css: .detailSkeleton, .detailSkeletonHead, .panelSkeletonRow<br>pages/FocusPage.module.css: .skeleton, .skeletonCol<br>pages/HomePage.module.css: .statSkeleton<br>pages/InboxPage.module.css: .skeletonRow, .skeletonText<br>pages/JournalPage.module.css: .skeletonMeta, .skeletonRow<br>pages/SyncReviewPage.module.css: .detailSkeleton, .skeletonList, .skeletonRow<br>pages/TaskBoardPage.module.css: .skeletonCol |
| tooltip | 0 | 0 | - |

## 5. Raw form elements outside the kit

Command: `components_inventory.py --raw`. It counts native tags in non-test `.tsx` files, with comments removed [measured].

| Element | Total | Files | Inside components/ui | Outside: tags in files |
|---|---|---|---|---|
| `<button>` | 53 | 40 | 6 | 47 in 36 |
| `<input>` | 16 | 13 | 3 | 13 in 11 |
| `<select>` | 1 | 1 | 1 | 0 in 0 |
| `<textarea>` | 2 | 2 | 2 | 0 in 0 |

Every `<select>` and `<textarea>` already goes through the kit [measured]. Raw buttons are the largest gap [measured].
