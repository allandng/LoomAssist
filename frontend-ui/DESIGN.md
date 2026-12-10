# LoomAssist UI: the design contract (Notebook)

This is the contract every page and component follows. Read it in full before you touch a `.tsx` or `.module.css` file. Paths are relative to the source root, `frontend-ui/src/src/`, unless they start with `frontend-ui/` or `.claude/`.

The code is the source of truth. Every value below is read from `styles/tokens.css`, `styles/fonts.css`, `styles/global.css` or `styles/primitives.css`. When this file and the code disagree, the code wins, and this file is wrong until someone fixes it.

## 1. Direction

A planner is read and written in, so dates, titles, big figures and long text are set in a serif at regular weight on warm paper surfaces. Everything you operate (buttons, fields, the week grid, times) stays in a humanist sans with tabular figures, and the one hue the chrome owns is a bottle-green ink.

It is not any of these:

- No terracotta or orange anywhere in the chrome. The accent is a dark green in light mode and a sage in dark mode.
- No ruled broadsheet. Layers separate by tint steps and one hairline, with rounded 4 to 12 px forms, not by a grid of rules.
- No accent as paint. Green marks an action, a checked control, focus or today. Selection and the current item are neutral.

These conventions carry over from the v3 shell and still hold:

- **Labeled navigation.** A left sidebar with icon and label, grouped, collapsible to an icon rail. Search and **New event** sit at the top, settings and the account at the bottom.
- **Big date, quiet chrome.** The calendar header is a serif date title, Today and chevrons, and a segmented view switcher. No decorative gradients.
- **Edit beside, not over.** Event editing happens in a right-side sheet so the grid stays visible. Centered dialogs are for short, focused flows.
- **Cards for dashboards, rows for settings, lists for everything else.**
- **Every empty state teaches.** Icon, a one-line title, a one-line description, a primary action and the keyboard hint.
- **Every destructive action confirms** through the shared dialog, never `window.confirm` or `window.prompt`.
- **Feedback is visible where you are.** Success, error and undo render as toasts at the bottom right. The bell keeps history.

## 2. Type

### Roles

Every `font-family` in a module names a role token, never a family.

| Role token | Family | Sets |
|---|---|---|
| `--font-sans` | Reddit Sans | Chrome: buttons, fields, labels, menus, rows, the week grid, body text |
| `--font-numeric` | `var(--font-sans)` | Every number at text size: times, dates, durations, counts, scores, percentages, key hints (`Kbd`) |
| `--font-display` | Newsreader | Page, section, sheet and dialog titles, the top bar date title, empty-state titles, stat figures, the focus timer, the day numeral in the week header, the sidebar wordmark |
| `--font-reading` | Newsreader | Long text a person reads or writes: journal entries and the reflection field, the weekly review, the quick peek description |
| `--font-mono` | JetBrains Mono | Strings a machine reads only: URLs, the share link, log lines, the pairing code, token names on the specimen |

Each token carries a fallback stack in `tokens.css`. `--font-numeric` is declared in the `:root, body` block, so it follows `--font-sans` into OpenDyslexic mode.

### Scale

| Token | Size | Face | Used for |
|---|---|---|---|
| `--text-2xs` | 11px | sans | Badge counts, key hints, the event pill time and chips |
| `--text-xs` | 12px | sans | Group labels, hints, gutter hours |
| `--text-sm` | 13px | sans | Secondary rows, descriptions, the event pill title at 600 |
| `--text-base` | 14px | sans | Body, controls, sidebar items. The body rule sets this size |
| `--text-md` | 15px | sans | Card titles, the `PageHeader` description |
| `--text-lg` | 17px | serif | Reading text, day numerals, small serif titles, the sidebar wordmark |
| `--text-xl` | 22px | serif | The top bar date title and page title, section, sheet, dialog and empty-state titles |
| `--text-2xl` | 28px | serif | The event editor title input, `.loom-page-title` |
| `--text-3xl` | 36px | serif | The `PageHeader` title, stat figures. The mono pairing code also uses this size |
| `--text-display` | 60px | serif | Reserved for the focus timer |

| Token | Value | Use |
|---|---|---|
| `--leading-tight` | 1.2 | Titles and big figures |
| `--leading-snug` | 1.35 | Labels and secondary rows |
| `--leading-body` | 1.5 | Body text. The body rule sets it |
| `--leading-reading` | 1.6 | Reading text |
| `--measure-reading` | 27em | The line cap for reading text, about 66 characters of Newsreader at `--text-lg` |

### Rules

1. **Weights.** The sans uses 400, 500 and 600. Nothing in the sans goes above 600. The serif is always 400. It has no bold and no italic, because the Newsreader italic is not loaded. Text that needs an italic stays in the sans italic.
2. **Figures.** The body rule in `global.css` sets `font-variant-numeric: tabular-nums lining-nums`, so every figure lines up without a class. A rule that sets a number in `--font-display` or `--font-numeric` repeats `tabular-nums lining-nums`, so the countdown, a stat or a column of times never changes width.
3. **Mono means a machine string.** A time, date, duration, count or score is never mono. `Kbd` draws key hints in `--font-numeric`. `usage.md` section 2 lists every `var(--font-mono)` and classes it, and its `--check` fails on a use that has no class.
4. **Sentence case labels.** No uppercase and no letter-spaced labels. A group label is `--text-xs`, weight 500, in `--text-muted` or `--text-dim`, as the sidebar's "Plan", "Do" and "Learn" are. `Section small` is the same voice one step up, at `--text-sm`.
5. **Reading text.** Use `--font-reading` at `--text-lg` with `--leading-reading`, and cap the line at `max-width: var(--measure-reading)`.
6. **Tracking.** Serif titles and figures at `--text-2xl` and up take `letter-spacing: -0.01em`, as the `PageHeader` title and the stat figure do. The 22px top bar date title takes `-0.005em`.

## 3. Color

### Tokens

Every color in a module is a token. Light mode and high contrast override the same names, so a component **never** branches on `body.light-mode` or `body.high-contrast`. High contrast sets only its surfaces, borders, text, accent and semantic hues. A token built with `var()` recomputes from those hues, and every other token, such as the shadows and the scrim, keeps its dark value.

| Surface | Dark | Light | High contrast | Role |
|---|---|---|---|---|
| `--bg-app` | `#121110` | `#F0EDE5` | `#000000` | The desk: sidebar and window chrome |
| `--bg-main` | `#181715` | `#FCFBF8` | `#000000` | The page: main content canvas |
| `--bg-panel` | `#1D1C19` | `#F6F4EE` | `#0A0A0A` | Context panels, cards, sheets, table headers |
| `--bg-elevated` | `#242220` | `#FFFEFC` | `#161616` | Popovers, menus, dialogs, inputs on a panel |
| `--bg-subtle` | `#292724` | `#EFECE5` | `#1F1F1F` | Chips, key hints, input fills on main |
| `--bg-inset` | `#0E0D0C` | `#E9E5DC` | `#000000` | Wells, code, the timer track |
| `--bg-hover` | `#FFF4E0` at 4% | `#2A2518` at 5% | `#FFFFFF` at 8% | A hovered row |
| `--bg-active` | `#FFF4E0` at 8% | `#2A2518` at 9% | `#FFFFFF` at 14% | Pressed, and the neutral current-item pill |
| `--bg-knob` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | The switch thumb |
| `--ink-on-light` | `#000000` | `#000000` | `#000000` | Ink on a caller-picked light fill |
| `--ink-on-dark` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | Ink on a caller-picked dark fill |

Pick `--ink-on-light` or `--ink-on-dark` by the fill's luminance, as `Checkbox color` does.

| Border | Dark | Light | High contrast | Role |
|---|---|---|---|---|
| `--border` | `#2D2B27` | `#E4E0D6` | `#4A4A4A` | Hairlines |
| `--border-strong` | `#3F3C36` | `#CCC6B8` | `#8A8A8A` | Field and popover edges |
| `--border-control` | `#7A746A` | `#857E71` | `#767676` | The 3:1 edge of a checkbox, an off switch and a hovered field |

| Text | Dark | Light | High contrast |
|---|---|---|---|
| `--text-main` | `#ECE8DF` | `#1E1C18` | `#FFFFFF` |
| `--text-muted` | `#BBB5A9` | `#514D45` | `#E0E0E0` |
| `--text-dim` | `#A8A296` | `#5F5A50` | `#C4C4C4` |
| `--text-on-accent` | `#10201A` | `#FCFBF8` | `#000000` |

| Accent | Dark | Light | High contrast | Role |
|---|---|---|---|---|
| `--accent` | `#8DB59B` | `#1F5C46` | `#A6E3BE` | Fills: the primary button, checked controls, progress |
| `--accent-hover` | `#A2C6AF` | `#184A39` | `#C0EDD1` | The hovered accent fill |
| `--accent-strong` | `#7AA389` | `#123A2C` | `#8CD6A9` | The pressed accent fill |
| `--accent-text` | `#A3CBB1` | `#1D5742` | `#C0EDD1` | The accent as ink: links, the today numeral |
| `--switch-on` | `#3F8A6C` | `#1F5C46` | `#1F7A54` | The switch track when on. The white knob reads on it |
| `--accent-soft` | `--accent` at 13% | at 11% | at 22% | Tints, such as the field focus halo, the avatar and the drag highlight |
| `--accent-softer` | `--accent` at 7% | at 6% | at 7% | The today column tint, a drop target |

| Semantic | Dark | Light | High contrast |
|---|---|---|---|
| `--success` | `#A6D06A` | `#2F6417` | `#B7E67A` |
| `--warning` | `#E6B15A` | `#7C4A00` | `#FFC466` |
| `--error` | `#F48480` | `#AB1F18` | `#FF8A8A` |
| `--info` | `#86B4EA` | `#22548F` | `#7DBBFF` |

Each semantic hue has a `-soft` tint. It is the hue at 14% in dark and high contrast. In light it is 12% for success and warning and 10% for error and info. `--drag-free` (success at 14%, 12% in light) and `--drag-conflict` (error at 18%, 12% in light) tint a drag in progress. `--overlay-scrim` darkens the page under a dialog: `rgba(10, 9, 7, 0.62)` in dark and `rgba(38, 33, 22, 0.36)` in light.

`--focus-ring` is `2px solid var(--accent)`. The global `:focus-visible` rule draws it with a 2px offset. A module that sets `outline: none` must draw its own `:focus-visible` ring.

In `tokens.css`, a token whose value uses `var()` goes in the `:root, body` block. The theme class sits on `<body>`, so a `:root`-only declaration resolves against the dark values and every theme inherits that result. `styles/__tests__/tokens.test.ts` fails when a derived token keeps another theme's value.

### Accent is ink, selection is neutral

Green marks an action, focus, a checked state, a link, progress or today. These are its places:

- The primary button fill, with `--text-on-accent` on it.
- The focus ring, and the `--accent-soft` halo around a focused field.
- The selected tab underline.
- Checked controls, such as a checked checkbox and the on switch track (`--switch-on`).
- Links, and progress fills (`ProgressRing`, `ProgressBar`, the sync progress bar).
- Today, as the day header numeral fill, the mini calendar ring and the today column tint.
- The avatar tint, and the drag highlight on the grid.

Green never marks selection or the current item. Everything that means "current" or "selected" is neutral:

- The current sidebar item, the settings nav item, the selected menu or palette row and a selected list row use `--bg-active`.
- The active segment is a raised chip: `--bg-elevated` with a `--border-strong` ring.
- A selected day is a `--text-main` disc with the numeral knocked out in the surface under it. The mini calendar, `JumpToDate` and the availability calendar use the same marks: today is an accent ring, and a selected today is an accent disc. The visible-range band is `--bg-active`.
- A selected calendar event has a `--text-main` outline at the focus ring's width. The focus ring replaces it while the event has keyboard focus.
- An on weekday toggle fills with `--text-main` and knocks the letter out in the sheet's surface.
- The current round dot in the focus timer has a `--text-main` edge.
- An unread notification is a `--text-main` dot. Count badges use the neutral `Badge` tone. A tab's count stays `--bg-subtle` with `--text-muted` when its tab is selected.

Never use `--accent-soft` as a selected-row fill, and never use `--accent` to show that an item is selected or current. A selected today stays green because it is today.

Timeline hues are the only saturated color in the grid. They are user data, stored per row, with presets in `lib/colors.ts` and `components/modals/TimelineEditorModal.tsx`. They are not tokens.

### Contrast floor

Every pair below meets its minimum in dark, light and high contrast:

- 4.5:1 for each text token (`--text-main`, `--text-muted`, `--text-dim`, `--accent-text` and the four semantic hues) on each of the six `--bg-*` surfaces, on `--bg-hover` and `--bg-active` over each surface, and on its own soft tint over each surface.
- 4.5:1 for `--text-on-accent` on `--accent`, `--accent-hover`, `--accent-strong`, `--error` and `--warning`.
- 3:1 for the focus ring, `--border-control` and `--switch-on` on each surface, and for `--bg-knob` on `--switch-on` and on `--border-control`.

That is 205 pairs per theme. The pairs live in `styles/__tests__/contrastPairs.ts`. Two runners read them: Vitest (`tokens.test.ts`) and the standalone gate.

```bash
cd frontend-ui/src && npm run check:contrast   # Node 22.18 or later
```

It prints one table per theme and exits 1 when any pair is under its minimum. On this head the lowest text pair is 4.64 in dark (`--text-dim` on `--bg-active` over `--bg-subtle`), 4.62 in light (`--text-dim` on `--bg-active` over `--bg-inset`) and 4.69 in high contrast (`--error` on `--bg-active` over `--bg-subtle`).

## 4. Radius, elevation, density and motion

### Radius

| Token | Value | Used for |
|---|---|---|
| `--radius-xs` | 4px | Event pills, badges, chips, checkboxes, key hints |
| `--radius-sm` | 6px | Small controls, menu items |
| `--radius-md` | 8px | Buttons, fields, menus, icon tiles |
| `--radius-lg` | 10px | Cards, dialogs, popovers, toasts, the command palette |
| `--radius-xl` | 12px | The sign-in and onboarding cards, the calendar selection bar |
| `--radius-full` | 999px | Avatars, the switch, round checkboxes, count badges |

The editor sheet has no radius. It sits flush against the right edge of the window.

The Notebook direction document asked for 12 on sheets, dialogs and popovers, and the built system departs from it with 10 on dialogs and popovers, 8 on menus and none on the sheet.

### Elevation

The system is flat. Layers separate by three warm tint steps (`--bg-app`, `--bg-main`, `--bg-panel`) and one hairline. A shadow exists only under a layer that floats over content.

| Token | Value (dark) | Used for |
|---|---|---|
| `--shadow-card` | `0 0 0 1px var(--border)` | Cards. A hairline ring, no drop |
| `--shadow-popover` | `0 10px 28px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--border-strong)` | Menus and popovers |
| `--shadow-modal` | `0 24px 64px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--border-strong)` | Dialogs, sheets, the command palette |
| `--shadow-toast` | `0 10px 28px rgba(0, 0, 0, 0.5)` | Toasts |
| `--shadow-knob` | `0 1px 2px rgba(0, 0, 0, 0.35)` | The switch knob |
| `--shadow-sm` | `0 1px 1px rgba(0, 0, 0, 0.28)` | Nothing. The token is set and read by no file |

Light mode keeps the same shapes in a warm brown, `rgba(46, 38, 20)` at a lower alpha, and its popover and modal rings use `--border`. Buttons and cards have no drop shadow. No scrim uses a backdrop blur.

### Density

| Token | Value | Used for |
|---|---|---|
| `--control-h-sm` | 28px | Small buttons, inputs and icon buttons |
| `--control-h-md` | 32px | Default buttons, inputs, icon buttons and sidebar items |
| `--control-h-lg` | 40px | Large buttons, the command palette input |
| `--row-h` | 34px | List, search and shortcut rows |
| `--space-1` to `--space-8` | 2, 4, 8, 12, 16, 24, 32, 48px | Every gap, padding and margin |
| `--sidebar-w`, `--rail-w` | 228px, 64px | The expanded sidebar and the collapsed rail |
| `--topbar-h` | 56px | The top bar, sized for the 22px serif title |
| `--panel-w` | 272px | A page's left context panel |
| `--sheet-w` | 440px | The right-side editor sheet |
| `--content-max` | 1120px | Dashboard width (`Page narrow="lg"`) |

Base text is 14px at 1.5, and reading text is 17px at 1.6. A week grid slot is `--space-6` tall. Never hard-code a height that only fits one font size. A control takes its height from `--control-h-*` and a row from `--row-h`.

### Motion

Every motion value is inferred. None was timed against a running interaction, and none comes from a Mobbin reference, because still screens carry no motion.

| Token | Value | Used for |
|---|---|---|
| `--motion-fast` | 160ms | Hover, press, menu entry |
| `--motion-base` | 200ms | Popovers, toasts |
| `--motion-modal` | 280ms | Sheets and dialogs |
| `--motion-slow` | 360ms | The progress ring, the key-capture pulse in Settings |
| `--ease-standard` | `cubic-bezier(.3, 0, .2, 1)` | Most transitions |
| `--ease-decel` | `cubic-bezier(.1, .6, .2, 1)` | Entries |
| `--ease-accel` | `cubic-bezier(.4, 0, 1, 1)` | Exits, such as a toast leaving |
| `--ease-spring` | `cubic-bezier(.2, .8, .2, 1)` | The switch knob. It settles with no overshoot |
| `--ease-in-out` | `cubic-bezier(.42, 0, .58, 1)` | Loops: the skeleton breath and the calendar pulses |
| `--motion-spin`, `--motion-pulse`, `--motion-shimmer` | 800, 1200, 1400ms | One cycle of a spinner (with `linear`), a pulse, a skeleton shimmer |

1. Transition `transform`, `opacity` and color properties (`color`, `background`, `border-color`, `fill`) only. Never transition `width`, `height` or another layout property. Panels snap open and shut.
2. Two kit transitions fall outside rule 1, and they stay. A focused field transitions `box-shadow` for its halo (`Field`, `.loom-field`, the top bar search, `JumpToDate`, `ShortcutSheet`). `ProgressRing` transitions `stroke-dashoffset`.
3. An entry is an opacity fade plus a short slide of `--space-2` to `--space-6`. Nothing scales: not an entry, a hover, a press or a pulse. A hover changes a color, an edge or the opacity, and a pulse changes the opacity. No overshoot.
4. The global `prefers-reduced-motion` rule in `global.css` collapses every duration. Do not override it.

## 5. Fonts

Every face ships in `styles/fonts/` and loads from there. Nothing is fetched from a network at run time. `styles/fonts.css` declares one `@font-face` per file with `font-display: swap` and the `unicode-range` from the package's own CSS, so a Latin Extended file loads only when a page uses one of its glyphs.

| Family | Package | Axes | Files | License |
|---|---|---|---|---|
| Newsreader | `@fontsource-variable/newsreader` 5.3.1 | opsz 6 to 72 (automatic), wght 200 to 800 | `newsreader-latin-standard-normal.woff2`, `newsreader-latin-ext-standard-normal.woff2` | OFL-1.1 |
| Reddit Sans | `@fontsource-variable/reddit-sans` 5.3.1 | wght 200 to 900, normal and italic | `reddit-sans-latin-wght-normal.woff2`, `reddit-sans-latin-ext-wght-normal.woff2`, `reddit-sans-latin-wght-italic.woff2`, `reddit-sans-latin-ext-wght-italic.woff2` | OFL-1.1 |
| JetBrains Mono | `@fontsource-variable/jetbrains-mono` 5.3.1 | wght 100 to 800 | `jetbrains-mono-latin-wght-normal.woff2`, `jetbrains-mono-latin-ext-wght-normal.woff2` | OFL-1.1 |
| OpenDyslexic | `@fontsource/opendyslexic` 5.3.1 | Static 400 and 700, normal and italic, Latin only | `opendyslexic-latin-400-normal.woff2`, `opendyslexic-latin-400-italic.woff2`, `opendyslexic-latin-700-normal.woff2`, `opendyslexic-latin-700-italic.woff2` | OFL-1.1 |

- `styles/fonts/LICENSES.md` records each file, its package, version and copyright line. The full OFL text of each family is in `styles/fonts/licenses/`.
- `styles/__tests__/fonts.test.ts` fails when a declared file is missing, when a shipped file is not declared, or when a file is missing from `LICENSES.md`.
- To add a face, copy the woff2 from its npm package into `styles/fonts/`, declare it in `fonts.css` with the package's `unicode-range`, and add its row and license text. Do not link a font CDN.

**OpenDyslexic mode.** Settings, Appearance, **Dyslexia-friendly font** stores `loom_font_dyslexic` and puts `font-dyslexic` on `<body>`. The class moves `--font-sans`, `--font-display` and `--font-reading` to OpenDyslexic, and `--font-numeric` follows `--font-sans`. `--font-mono` stays on JetBrains Mono for machine strings. OpenDyslexic has only 400 and 700, so a rule that asks for 500 or 600 gets the nearest face. Its files report a 1.82em glyph box, which one-line boxes at the leading tokens cut, so each OpenDyslexic `@font-face` in `fonts.css` declares `ascent-override: 100%`, `descent-override: 30%` and `line-gap-override: 0%`. That is the 1.30em box Reddit Sans reports, and the Latin ink still fits it.

## 6. Primitives (`components/ui/`): use these, do not re-implement

```ts
import { Button, IconButton, Field, Input, Textarea, Select, Switch, Checkbox,
         Card, CardHeader, CardBody, CardFooter,
         Page, PageHeader, Section, EmptyState, Toolbar, ToolbarSpacer, ToolbarDivider, StatTile, Row,
         Segmented, Tabs, Badge, Avatar, ProgressRing, ProgressBar, Spinner, Skeleton, Tooltip,
         Menu, Popover, confirm, prompt, DialogHost, Icon, Icons, Kbd, Chip, TLDot, SectionLabel } from '../components/ui';
```

- **Button** `variant="primary|secondary|ghost|subtle|danger"` `size="sm|md|lg"` (28, 32, 40px) `icon` `iconRight` `kbd` `loading` `block`. One primary per surface. The `kbd` hint is visible but not part of the accessible name.
- **IconButton** `icon` `label` `active` `size` (28, 32, 40px square). `label` is required, because it is the accessible name and the tooltip.
- **Field** wraps a control with `label`, `hint` and `error`, and `inline` for settings rows. **Input** (`icon`, `size="sm"`), **Textarea**, **Select** (native, styled), **Switch** (`label`, `description`), **Checkbox** (`round` for task-done circles, `color` for a timeline hue).
- **Card** with **CardHeader** (`title`, `description`, `actions`, `icon`, `compact`), **CardBody** and **CardFooter**. `flush` for edge-to-edge lists.
- **Page** (`narrow` for a 760px column, `narrow="lg"` for `--content-max`, `bare` for full-bleed layouts), **PageHeader** (`title`, `description`, `eyebrow`, `actions`, children for tabs and filters), **Section** (`small` for a sentence-case label at `--text-sm`, weight 500, `--text-dim`), **Toolbar**, **StatTile** (label in sentence case, figure in the serif), **Row** for a settings row (label and description on the left, control on the right).
- **EmptyState** takes `action` and `actionVariant="primary|secondary"`, with primary as the default. Pass `secondary` when the surface already shows a primary button.
- **Segmented** for view switchers and group-by. An option's `kbd` becomes `aria-keyshortcuts`, so the name stays "Month", not "Month1". **Tabs** for sub-views with counts, **Badge** (`tone` or `color`, `dot`, `outline`), **Avatar**, **ProgressRing** (children such as an icon are centered over the ring), **ProgressBar**, **Spinner**, **Skeleton**, **Tooltip**.
- **Menu** is a dropdown with keyboard navigation: `trigger={({toggle, ref, ...a}) => <IconButton ref={ref} onClick={toggle} {...a} />}`. **Popover** is an anchored panel. Both portal to `<body>` at `--z-modal`, so the surface opened last is on top, including over the sheet or dialog it opened from. `--z-popover` is for surfaces anchored in the page.
- **confirm()** and **prompt()**: `await confirm({ title, description, destructive, confirmLabel })`. `DialogHost` is mounted once in `App.tsx`.
- Shared atoms: `Icon` and `Icons` (103 glyphs, so check before you add one), `Kbd`, `Chip`, `TLDot`, `SectionLabel`.
- Global classes in `styles/primitives.css` give plain elements the same look: `loom-btn-primary|secondary|ghost|subtle|danger`, `loom-btn-sm|lg`, `loom-btn-icon`, `loom-field`, `loom-label`, `loom-hint`, `loom-card`, `loom-page`, `loom-page-title`, `loom-divider`, `loom-mono`. Only three uses exist, in two files (`frontend-ui/docs/design/components.md` section 2). Prefer the components.

Do not edit files in `components/ui/`, because every screen shares them. If you need a primitive that is missing, build it inside your own folder and note it in your report. Do not add inline `style={{}}` for anything a class can express. Inline style is only for dynamic values, such as a timeline color or a computed width.

## 7. Layout grammar

```
┌ Sidebar (228 / 64) ─┬─ TopBar (56) ──────────────────────────────────────┐
│ brand · search · New│ [page title | date title + nav + view switcher]    │
│ Plan  Home          │                  search · AI · bell · sync · avatar│
│       Calendar      ├────────────────────────────────────────────────────┤
│       Tasks         │ optional context panel (272) │ content             │
│       Inbox   (3)   │                              │                     │
│ Do    Focus         │                              │                     │
│ Learn Courses       │                              │                     │
│       Journal       │                              │                     │
│ ───────────────     │                              │                     │
│ Settings · account  │                              │                     │
└─────────────────────┴──────────────────────────────┴─────────────────────┘
```

- Page content sits in `<Page>` (padding `--space-6` top, `--space-7` sides, `--space-8` bottom) with `<PageHeader>` at the top. Home uses `narrow="lg"`. Inbox, Journal and the settings content use `narrow`.
- A page that has its own left panel (Calendar, Tasks, Focus, Courses, Settings) renders `<Page bare>` with a `--panel-w` aside on the left. The panel collapses, and its state is stored under `loom:panel:<page>`.
- Show `Kbd` on primary buttons and in tooltips, never in body copy.
- Icon-only controls always have a `label`.

## 8. Copy

- Sentence case everywhere: "New event", not "New Event". Group labels too: "Plan", not "PLAN".
- Titles are nouns. Buttons are verbs.
- An empty state's title says what is missing. Its description says how to fix it.
- No emoji in UI chrome (use icons). No "coming soon", phase or version strings in product copy.
- The app is cross-platform (Windows, macOS, Linux), so copy names no single OS. Show `Ctrl` on Windows and Linux and `⌘` on a Mac through `lib/platform.ts` (`isMac`, `modKey`, `modLabel`).

## 9. The Mobbin reference set

The set is dated 9 December 2026. Its screens are saved to the Mobbin collection at https://mobbin.com/collections/ed4c82d9-8227-46e8-bd43-736090348c4b/mobile/screens.

This set replaces the September 2026 set (Amie, Rise, Motion, Proton Calendar, Superlist, Linear, Asana, Todoist, Cal.com, Toggl), which was the starting point for this one. A row marked "kept" carries a convention forward unchanged. This file holds links only. No Mobbin image is committed.

| App | Screen | Link | What we take | What we reject |
|---|---|---|---|---|
| Midday | Home | https://mobbin.com/screens/647eb31b-b5b8-4af5-bc99-0dab7dfc5d03 | Serif display at 400 over a sans UI, for greetings and page titles | Its near-monochrome palette with no accent |
| Midday | Invoices | https://mobbin.com/screens/ea0c4763-b65e-4f66-8a1e-642c2d3faa35 | Big figures in the serif, table text in the sans | Serif inside table cells |
| Matter | Reader | https://mobbin.com/screens/0fc8ad13-047f-42ed-a2ad-64be71f81f6d | 17px serif reading text at about 1.6 on a warm page | A sepia page tint as the default |
| Substack | Post | https://mobbin.com/screens/ead3cbe7-4562-452b-a96c-69c20066bae7 | A reading measure capped near 66 characters | Centered single-column chrome |
| mymind | Reader | https://mobbin.com/screens/828ff7d0-0ef0-4900-95be-7a40310008f4 | Off-white paper with warm grey text | Its soft multi-color gradients |
| Tana | Capture | https://mobbin.com/screens/7aa13832-fea7-4c41-8c32-7cdce634ec96 | A borderless title input set in display type | Outliner bullets |
| Luma | Create event | https://mobbin.com/screens/bea5ca98-f589-468f-b6d9-8808e07004ca | The event name typed in a large serif, fields as tinted rows | The gradient glass background |
| Etsy | Registry details sheet | https://mobbin.com/screens/5d6706fe-6b51-4172-bed2-672de8479a6d | A serif sheet title at 400, sans labels at 500 above fields with a visible edge | Black pill buttons, a full-width save |
| Rox | Home, dark | https://mobbin.com/screens/ac3c5128-08d9-485f-b264-c034728c61c8 | A brown-leaning near-black with tint steps instead of shadows | Its amber accent |
| Todoist | Upcoming | https://mobbin.com/screens/e563a772-95ea-4aea-abff-dabc5887026b | 32 to 36px rows split by hairlines | The red accent on dates |
| Langdock | Profile | https://mobbin.com/screens/e0aacd16-a2b9-47f3-9869-794dda9be14c | Sentence-case labels at medium weight | A wide empty right column |
| Gumloop | Changelog | https://mobbin.com/screens/48782b0a-881f-44cf-81cf-c4bcbc6b8e30 | Dated entries with a display heading and a reading body | The pink accent |
| Fibery | Preferences | https://mobbin.com/screens/87904a7a-e216-408a-9e6b-a2c6200a4052 | Label and hint on the left, control on the right, a hairline between rows (kept) | Nothing |
| Babbel | Streak | https://mobbin.com/screens/ad647d91-f092-4ed4-a039-85a60844534a | One calm figure carries the tile | Illustration and celebration color |
| Tiimo | Timer (iOS) | https://mobbin.com/screens/6d2012cd-7b18-45db-9822-eb66f5e0b02b | A single large figure with tabular digits | Pastel fills |
| Givingli | Month | https://mobbin.com/screens/01787c6e-d49d-42c9-bf7e-b336c4dfa5f0 | A serif month name over a plain grid | Decorative stickers |
| Clockwise | Hero section | https://mobbin.com/screens/d94c4c93-e28c-49e3-bd53-ab248c10a036 | A serif headline and a calendar grid on one screen while the grid stays sans | Marketing scale |
| Calendly | Review bulk email | https://mobbin.com/screens/7dc3324a-098a-43c1-b160-a3b0cc7782fb | A banner as tint, a full 1px border and an icon that carries the tone | A saturated yellow fill |
| Mercury | Import transactions | https://mobbin.com/screens/6549160e-18e2-4268-a1ad-0ddd00788b15 | A quiet full-width tinted notice with an icon | A strip glued edge to edge to the card top |
| Amie | Week | https://mobbin.com/screens/deabf595-6a23-4fdf-8d9f-fc8153dcb565 | A red now line with a dot, a tint plus a left bar for events (kept) | Nothing |
| Proton Calendar | Peek | https://mobbin.com/screens/46a7f681-3db4-4285-a50a-ba469acf7399 | The calendar color as a bar (kept) | Nothing |
| Todoist | Command palette | https://mobbin.com/screens/4121eb20-aa88-4eef-9cc2-dfa7c4ccb4fa | The palette shape (kept) | Nothing |
| Attio | Home | https://mobbin.com/screens/444ddd90-f4b0-444f-b606-91d6d0090133 | A neutral pill for the current item, no accent bar, sentence-case group labels | Its cool grey |
| Coda | Toast | https://mobbin.com/screens/580abcac-fdb0-4c72-b6ea-b529d42bfa1e | The toast shape, with a shadow only because it floats (kept) | Nothing |
| Oura | Session timer (iOS) | https://mobbin.com/screens/08366dca-8bef-401f-a5d2-2514448fdf7d | A regular-weight figure inside a progress ring, with a short label above it | The photograph behind the timer and the hairline arc. Ours is a 10px ring on an inset track |
| Confluence | Whiteboard timer | https://mobbin.com/screens/6adf6cd0-f143-44e1-bcc9-81ecfe480ac4 | A regular-weight figure with its controls in one row under it | The magenta half arc. Ours is a full ring, `--accent` for focus and `--success` for a break |
| Linear | Settings, Preferences | https://mobbin.com/screens/8720abc2-c855-44ee-911d-bc15fc1707eb | A neutral pill for the selected section, sentence-case group labels in muted text | A settings nav that replaces the app sidebar behind a "Back to app" link. Ours sits beside the app sidebar |
| Notion | Settings, Preferences | https://mobbin.com/screens/a535975a-c988-47a1-89fd-a5bf46a0123a | The same neutral pill and muted group labels, a label and hint to the left of each control | Settings as a dialog over the page. Ours is a page under `/settings` |
| n8n | Command palette | https://mobbin.com/screens/28338d7a-25d5-4fd0-8357-9a770b30ac00 | Sentence-case group labels and a neutral fill on the highlighted row | Rows with no key hints. Ours shows a command's keys at the end of its row |
| Mintlify | Search palette | https://mobbin.com/screens/7c7ad31f-9dfe-4be7-83d7-6002fe31d4d0 | Key hints in the palette's footer, a neutral fill on the highlighted result | A result's context on a second line. Ours puts the hint at the end of the row |
| Slite | Notifications | https://mobbin.com/screens/5da0de72-bedb-4c86-9cc9-905eb129b95d | A small dot on each unread row, and a muted time on every row | Red dots and an uppercase "Previous" label. Ours is a `--text-main` dot and sentence case |
| Frame.io | Notifications drawer, dark | https://mobbin.com/screens/7f3a896a-8d50-4a80-9831-d94ca2ab21f8 | A small dot as the unread mark, a sentence-case "Today" group label | The blue dot. Ours is `--text-main`, so the accent never means unread |
| Pi | Empty chat | https://mobbin.com/screens/5bfcfb82-ea1d-4ea3-b451-1cf41d1b491a | A serif line at regular weight on a warm page | A centered chat layout |
| Mistral AI (Le Chat) | Memories | https://mobbin.com/screens/b2c011be-a7e2-4b9d-a63b-86908762ef26 | Saved text listed inside the app shell | The sans for text a person reads. Ours is the reading serif |
| Liven | Mood breakdown (iOS) | https://mobbin.com/screens/0ad7efd5-81e5-45b3-9c28-2793dc792eac | One hue per mood. Ours maps great, ok and rough to `--success`, `--info` and `--warning` | Its own palette. Ours comes from the semantic tokens |
| Superhuman Mail | Calendar week | https://mobbin.com/screens/f0dd8a67-ca62-4a64-beac-2841f0003db4 | A neutral disc for the selected day in the mini month, sans numerals | A grey chip for today. Ours keeps today in the accent |
| Adobe Express | Month calendar | https://mobbin.com/screens/7340a3fb-4287-4110-8f09-c46d19b293cf | A solid ink disc for a selected day, sans numerals | An ink disc for today. Ours keeps today in the accent |
| Rise | Week, dark | https://mobbin.com/screens/6b7a7320-1747-4fe1-b90a-71edc70767eb | Sans month numerals and a marked week row. Ours is the neutral `--bg-active` band | The purple accent square on the selected day and the accent day chip |
| Midday | Month | https://mobbin.com/screens/bdc3624f-a939-4dda-8822-adbeb53ba96c | Today as a flat neutral cell, sans numerals | Today with no accent at all |
| Amie | Repeat popover | https://mobbin.com/screens/1c7e609d-71a1-4cb9-b179-043d6b2f4d55 | Selected weekdays filled with ink, letters knocked out | Grey fills on the unselected days. Ours are outlined |
| Posh | Recurring series dialog, dark | https://mobbin.com/screens/189b8716-c548-4120-b321-c5b561dde52d | A filled selected day among outlined day buttons | A fill too faint to read as selected |
| Sweatpals | Date and time drawer, dark | https://mobbin.com/screens/756ab6a0-6724-4b94-9ef8-4b700d7a937a | Weekday toggles inside the date and time form | Selection by outline only |

The last 18 rows were added by the screen lanes after the direction was chosen. Five of them back their decision only in part. Mistral sets its list in the sans, Rise marks the selected day in its accent, and Sweatpals marks selected days with an outline. Slite's unread dots are red and Frame.io's is blue. Their reject column says so.

Looked at and rejected. These screens are in the collection, and we take nothing from them.

- Waking Up, meditation timer (iOS), https://mobbin.com/screens/c07eb338-1b01-402f-9819-95e86a9cc377. Its figure is heavy and condensed, on a sky gradient. Ours stays at regular weight on the panel.
- 5 Minute Journal, mood over time (iOS), https://mobbin.com/screens/f2f7eeeb-598f-4a84-aaec-033cfa68dbfa. One grey ink draws every mood, with color only in the emoji markers. Ours gives each mood its own semantic color, as in the Liven row.

## 10. Guards

Run these before you commit a change to a token, a font, the kit or a module.

- **Contrast.** `npm run check:contrast` from `frontend-ui/src` (Node 22.18 or later). Section 3 lists the pairs.
- **Style tests.** `npm run test` runs `styles/__tests__/tokens.test.ts` (the same pairs, and the theme cascade) and `fonts.test.ts`.
- **The design record** in `frontend-ui/docs/design/`. Each file is generated by the script beside it, and each script's `--check` exits 1 when its file no longer matches the code. Regenerate in the same commit as the change. From the repo root:

  ```bash
  python -I -X utf8 frontend-ui/docs/design/export_tokens.py --check         # tokens.json
  python -I -X utf8 frontend-ui/docs/design/components_inventory.py --check  # components.md
  python -I -X utf8 frontend-ui/docs/design/usage_report.py --check          # usage.md
  python -I -X utf8 frontend-ui/docs/design/drift_measure.py --check         # drift-baseline.md, drift-scan.txt
  ```

- **Codemods.** `node frontend-ui/scripts/css-codemod.mjs <name> --check` exits 1 when a file still holds a match. `size-tokens` fails when an old `--space-control-*` or `--space-row` name comes back, and `weight-650` fails when a weight of 650 comes back.
- **One command for all of it.** `npm run check:design` from `frontend-ui/src` runs the drift scan (`frontend-ui/scripts/drift_scan.py`, which fails on any raw color, static inline style or unset variable outside its documented allow rules), the four record checks, both codemod checks and the contrast check. `.githooks/pre-commit` runs it when a staged file is under `frontend-ui/src/src/`. Turn the hook on once per clone with `git config core.hooksPath .githooks`.
- **The specimen page.** `npm run dev` in `frontend-ui/src`, then open `http://localhost:5173/specimen.html`. It renders every token and every kit export from the real components.

  | Parameter | Values | Effect |
  |---|---|---|
  | `sheet` | `type`, `color`, `form`, `controls`, `display`, `overlays` | Picks a sheet. No parameter shows the index |
  | `open` | `menu`, `popover` | On the overlays sheet, opens that surface on load |
  | `theme` | `dark`, `light`, `high-contrast` | Sets the theme without storing it |
  | `dyslexic` | `1` | Turns on OpenDyslexic mode without storing it |

- **The running app.** The verify-loomassist skill drives the app in Chrome. Its six `specimen-*` cases photograph each sheet in three themes. Its `notClipped` check (punch-list X9) fails when text is cut by more than 1px by its own box or a clipping ancestor. Eleven checks in `.claude/skills/verify-loomassist/plans/screens.json` cover week, day and month pills, the event sheet's date and time fields, Home Up next and Grades, and task cards. When a screen changes, change its case in the same commit.

## 11. Quality bar for every file you touch

1. Zero literal colors, sizes, radii, shadows or durations in CSS modules. The one exception is a 1px hairline.
2. Control heights come from `--control-h-sm|md|lg` and rows from `--row-h`.
3. Each text takes its role from section 2. Titles and big figures use `--font-display` at 400. Reading text uses `--font-reading`. Numbers use `--font-numeric` with `tabular-nums lining-nums`. Mono is for machine strings only.
4. No uppercase labels. No weight above 600.
5. Selection and the current item are neutral. Green marks only what section 3 lists.
6. Transitions follow section 4: transform, opacity and color properties, no scale on entry, no overshoot.
7. Zero `window.confirm`, `window.prompt` or `alert`.
8. Every clickable is a `<button>` or an `<a>`. An icon-only one has a `label`.
9. Loading shows `Skeleton` or `Spinner`. Empty shows `EmptyState`. An error shows an inline `Badge tone="error"` row or a toast, never nothing.
10. It works in light mode and high contrast. Tokens alone make that automatic.
11. From `frontend-ui/src`: `npm run lint` shows no new warning for your files, `npx tsc -b` passes, `npm run test` passes and `npm run check:contrast` exits 0. The four record checks in section 10 exit 0.
