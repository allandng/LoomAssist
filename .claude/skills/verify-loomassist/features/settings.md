# Settings

Settings at /settings (appearance, keybindings, data and backup, cloud sync, LAN sync), Account at /settings/account, Connections at /settings/connections and one connection at /settings/connections/:id.

## Sub-features

- A deep link like /settings#data scrolls the page, not the window, and the top bar stays (`SE1`).
- Reset to defaults asks first, and cancelling keeps custom shortcuts (`SE2`).
- Connections show a loading state while loading and an error with Retry when the load fails, never "No connections yet" in either case (`SE3`).
- At 960 the settings nav starts as a narrow icon rail (`SE4`).
- Download is not another filled primary (`SE5`).

## How to get to it (user POV)

- Sidebar Settings, or /settings. The settings nav groups Device, Account and Connections.
- Theme is the first control under Appearance.

## Driving it with verify-loomassist

- case `settings-device` (layout sizes), case `settings-deep-link`, case `settings-reset-shortcuts` (seeds `loom-keybinds`).
- case `settings-account` types into Display name to enable Save, then reads it. Nothing is saved.
- case `settings-connections-loading` holds `/connections`. case `settings-connections-error` answers 500.
- case `settings-connection-detail` mocks a Google connection, its calendars and `/sync/status`, opens it, then the disconnect dialog, the subscribe sheet, the provider picker and the iCloud dialog.
- case `flow-theme` switches Light, High contrast, reloads, then Dark.

## Gotchas

- A disabled button has opacity 0.5 and fails contrast by design, so the account case makes a change first.
- The connection mocks never reach Google or iCloud. No credentials are typed.
- `loom-theme` is the theme key. The driver seeds it once per case, so a theme picked in a flow survives a reload.
