# Shell

The frame around every page: the sidebar with the Plan, Do and Learn groups, the top bar (date title, view switcher, search, Ask AI, sync, bell), the command palette, the shortcut sheet, jump to date and the notification panel.

## Sub-features

- Sidebar items are named by their label alone, with no key hint read as a count (`SH6`). Its New event label meets contrast on the accent fill (`SH2`). The group labels meet AA (`SH7`).
- In local mode with no connections, the account row never says Synced (`SH3`).
- The calendar date title keeps a 120px floor and is not cut off. At 960 the view switcher fits or folds into a menu (`SH1`).
- Ask AI is a plain mic button or a real text field, not a fake input (`SH8`).
- Tab stays inside every dialog: shortcut sheet, jump to date, the disconnect dialog (`SH4`).
- Off a Mac, the shortcut sheet writes the mod key as Ctrl and prints no Mac glyphs (`SH5`).

## How to get to it (user POV)

- The sidebar and top bar are on every page except onboarding and sign-in.
- Ctrl+K opens the palette. Shift+? opens the shortcut sheet. On the calendar, g opens jump to date.
- The bell in the top bar opens the notification panel.

## Driving it with verify-loomassist

- case `shell-sidebar` (layout sizes): item names, label contrast, the toggle on screen.
- case `shell-local-mode`: mocks `/connections` and `/sync/status` as empty, then reads the account row.
- case `shell-topbar` (layout sizes): title width at 1280 and 1600, switcher fit at 960, Ask AI shape.
- case `shell-palette`, case `shell-shortcut-sheet`, case `shell-jump-to-date`, case `shell-notifications`: open, focus, Tab 15 times, Escape.
- case `settings-connection-detail` holds the disconnect dialog's focus trap.

## Gotchas

- Buttons that show a key hint carry it in their name ("New event N"). Match those with a regex such as `/^New event/`.
- The search field folds to width 0 when the top bar is 1100px or narrower. It still counts as present to the accessibility tree.
- The shortcut sheet is named by its heading (`aria-labelledby`), not `aria-label`. Checks that look it up in the DOM resolve the name both ways.
- The account row reads Local mode only while `/auth/me` returns 204, which is the default on a fresh temp database.
