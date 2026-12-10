---
name: verify-loomassist
description: Launch LoomAssist on a seeded temp database and drive it in Chrome like a user, then report pass or fail per check with screenshots. Use to verify a UI change or a punch-list fix in the real app (every screen in dark, light and high contrast, layout at 960x640 and 1600x900, and the create, edit, delete, undo, task, focus, inbox, theme and journal flows), or to doctor and clean up a verification run. Never touches the real loom.sqlite3.
---

# verify-loomassist

Starts the backend and Vite against a throwaway database seeded with `seed_demo.py`, drives the app through Chrome's DevTools protocol, and writes evidence. No npm packages: Node 24's built-in WebSocket talks to an installed Chrome.

Everything here runs from the repo root in PowerShell. The same commands work in bash with `/` paths.

## Launch

```powershell
node .claude/skills/verify-loomassist/scripts/verify.mjs up
```

- Makes a run folder under `$env:TEMP\loom-verify\run-<stamp>` and records it in `current.json` beside it, which is how `run` and `down` find the stack. `LOOM_VERIFY_DIR` moves that home. The unit tests set it to a temp folder of their own, so they never touch a running stack. It points `LOOM_DB_PATH`, `LOOM_DATA_DIR`, `LOOM_LOG_DIR` and `LOOM_SECRETS_DIR` into it.
- Seeds it with `LOOM_SEED_TODAY` set to the seed day: today, or Saturday when today is a Sunday (the calendar week starts on Sunday). Pass `--seed-today 2026-12-09` to pin it. A malformed date exits 2 before anything starts.
- Starts uvicorn on 127.0.0.1:8000 and Vite on 127.0.0.1:5173 with `--strictPort`, waits for both (the backend loads Whisper, up to 3 minutes), then opens the app once in Chrome.
- Hashes the real `backend-api/loom.sqlite3` without opening it.
- `--backend-only` starts just the API, for verify-loomassist-mcp.

A good start ends with:

```
seed today 2026-12-09 (week 2026-12-07 to 2026-12-13)
...
app        http://localhost:5173 renders the shell
UP: ready  api http://127.0.0.1:8000  app http://localhost:5173
```

`up` refuses to start when port 8000 or 5173 is taken, and names the process that holds it.

## Doctor

```powershell
node .claude/skills/verify-loomassist/scripts/verify.mjs doctor
```

Before `up` it checks Node 22 or later, Chrome, the backend Python, frontend `node_modules`, and that both ports are free. After `up` it checks the started processes, both HTTP endpoints, that the seed landed on the seeded week, and that the real database hash has not moved. It ends with `DOCTOR: PASS  9/9 ok` (the count depends on the stage).

## Drive

```powershell
node .claude/skills/verify-loomassist/scripts/verify.mjs run
node .claude/skills/verify-loomassist/scripts/verify.mjs run --plans screens --only calendar-week
node .claude/skills/verify-loomassist/scripts/verify.mjs run --plans flows --variants dark@1280x820 --headed
node .claude/skills/verify-loomassist/scripts/verify.mjs run --plans screens --storage loom_font_dyslexic=true
```

- With no `--plans`, every plan under `plans/` runs in its `order`: `screens` (read-only) then `flows` (writes to the temp database).
- `--only` keeps cases whose id contains the text. A case id is `name@theme@WxH`.
- `--storage k=v,k=v` (on `run` and `all`) adds localStorage to every case, applied after the plan's storage, its theme key and the case's storage. The last line above runs every screen in OpenDyslexic. It refuses to set a plan's `themeKey` (use `--variants`), and a pair with no `=` or an empty key exits 2. `report.json` (`storage`) and `summary.txt` (`extra storage:`) record it.
- Each case gets a fresh browser context, its own storage seed, and the page clock moved to the seed day.
- Each line prints PASS, FAIL or ERROR with the failing checks under it. FAIL is a product problem. ERROR is a plan or locator problem (a step could not run). The last lines are:

```
failing ids: CA4 MO1
unchecked ids (their case stopped early): CA2
RESULT: FAIL  cases 140/155 passed (12 failed, 3 errors)  checks 1210/1260 passed
```

Exit code 0 means every case passed.

`all` runs up, doctor, run and down in one go, and always runs down:

```powershell
node .claude/skills/verify-loomassist/scripts/verify.mjs all --seed-today 2026-12-09
```

## Evidence

All under `<run>\evidence\`:

- `run-<stamp>\report.json`: every case, step and check with status, detail, punch-list ids, console and network findings.
- `run-<stamp>\summary.txt`: the printed summary.
- `run-<stamp>\shots\`: one screenshot per case at its end (`<case>@<variant>.png`), one per `screenshot` step (`<case>@<variant>--<name>.png`, so every sheet, dialog, menu and confirm a case opens is photographed while open), plus one at every failing check.
- `logs\`: backend, Vite and seed output. `doctor-<stamp>.txt` for each doctor run.

## Cleanup

```powershell
node .claude/skills/verify-loomassist/scripts/verify.mjs down
```

Stops only the process trees `up` started (by recorded pid, `taskkill /T /F` on Windows), deletes the temp database and Chrome profile, keeps the evidence, and compares the real database hash. It prints `real db    unchanged` and `DOWN: done`. Running it twice is safe. Run down then up before a second full run, because the flows leave rows behind.

## Lint

```powershell
node .claude/skills/verify-loomassist/scripts/verify.mjs lint
node --test ".claude/skills/verify-loomassist/test/*.test.mjs"
```

`lint` checks every plan (keys, variables, locators, labels, ids) and the feature map without launching anything, and ends with `LINT: PASS  71 cases, 175 case runs across variants, 75 punch-list ids checked`. The tests prove the driver against a static fixture page in their own Chrome profile on a free port, including assertions that must fail.

## Writing plans

A plan is JSON under `plans/`:

- Plan keys: `order`, `base` (keep `http://localhost:5173`, the API's CORS allows only that origin), `themeKey`, `storage`, `reducedMotion`, `settle`, `expectTimeout`, `locale` (default `en-US`), `allow` (`console` and `requests` patterns), `variants` (named sets such as `"themes": ["dark@1280x820", "light@1280x820", "high-contrast@1280x820"]`), `cases`.
- Case keys: `name`, `path` (prepends a goto), `variants` (a set name or a list), `storage`, `session`, `routes`, `allow`, `steps`.
- Variables: `{{TODAY}}` and `{{MON}}` to `{{SUN}}`, the dates of the seeded Monday-to-Sunday week. Name events by their weekday in that week, never by "today".
- Locators: `{"role": "button", "name": "Save"}` (exact accessible name, or `"/regex/"`), `{"text": ...}`, `{"css": ...}`, `{"label": ...}`, `{"placeholder": ...}`, `{"testid": ...}`, with `within`, `nth`, and `level` for headings.
- Actions: `goto` (with `after` to stop waiting for held requests), `click` (with `all: true` it clicks every visible match in turn until none is left, and none is fine), `dblclick`, `rightclick` (`through: true` clicks whatever covers the target), `hover`, `type` (`into`, `clear`; each character is pressed as its key on a US keyboard, with Shift where that keyboard needs it, so key handlers and single-key shortcuts see it, and a newline presses Enter; a character with no US key, such as é or an emoji, is inserted as text with no key event), `press` (`Ctrl+K`, `Shift+?`, `Mod+Z`, with `repeat`), `drag` (`to` a locator or `{dx, dy}`), `scroll` (a locator or null for the page, `dx`, `dy`), `wait`, `route`, `screenshot` (`{"screenshot": "sheet"}` photographs the window as it is now; name it with a short noun for what is open, place it after the checks that prove the overlay is open, and before the step that closes it. `lint` fails a `press: Escape` that follows an `expect: visible` on a dialog or alertdialog with no `screenshot` step between them).
- Pointer actions (`click`, `dblclick`, `rightclick`, `hover`, `drag`) scroll a target outside the window into view. When something that is not the target covers its point, they scroll the target once to the middle of the nearest box a user can scroll (overflow `auto` or `scroll`, else the page) and look again, the way a user scrolls a sheet to reach a control under its footer. If it is still covered the step fails with `covered by <element>`, so a modal scrim still blocks the click. A `through` click never scrolls.
- Expects (each needs a `label`): `visible`, `hidden`, `inViewport`, `notCovered`, `notClipped` (below), `contrast` (`min`, default WCAG AA by text size), `text` (`equals`, `contains`, `notContains`, `matches`), `url`, `focusWithin`, `js` (`expr` must return a truthy value, and the value goes into the detail. A check that always returns a non-empty string records a fact without judging it; say "report only" in its label), `request` (`url`, `method`, `count` or `min`/`max`), `style` (`prop` with `equals`, `notEquals` or `matches`; values may be `var(--token)`), `box` (`minWidth`, `maxWidth`, `minHeight`, `maxHeight`). `all: true` checks every match. `timeout: 0` checks once.
- `notClipped` checks every visible match and fails when one has content cut by more than 1px on a side. An element that hides overflow (`hidden` or `clip`) cuts what its scroll size exceeds its box by, and any text or child box past its edges; a child that clips or scrolls owns what lies inside it and is judged by its own box only. Then each ancestor that hides overflow cuts the element's box and content past its edges. The walk up stops at `boundary` (a CSS selector, inclusive, and a failure when nothing at or above the element matches it) and, per axis, at the first box a user can scroll. A date or time field draws its value in Chrome's shadow tree, where scrollWidth never grows, so the check reads those boxes over CDP. A one-line `text-overflow: ellipsis` passes only with `allowEllipsis: true` (default false); a line clamp does not count as one. The detail names each offender's text and the pixels it loses, like `"9:00 AM Design Review" cut 11.2px at the bottom by its own box`.
- Step keys: `only` (a theme, size or variant), `ids` (punch-list ids this check proves), `stop` (end the case when the check fails).
- Routes: `route` (URL regex), `method`, `json`, `body`, `status`, `fail`, `delay` (with no body, the real response arrives after the delay). Routed URLs are left out of the failed-request check.

After a plan change, update the matching `features/<screen>.md` and run `lint`.

## Helpers

- `scripts/verify.mjs`: the CLI.
- `scripts/lib/stack.mjs`: launch, doctor, down, the real database hash, the seeded-week reader.
- `scripts/lib/cdp.mjs`: Chrome launch and the CDP connection. The launch and every command wait at most 30s, then fail with the file or command they waited for, so a stuck Chrome fails the case instead of hanging the run.
- `scripts/lib/driver.mjs`: locators, actions, assertions, the report.
- `scripts/lib/lint.mjs`: plan and feature-map checks.
- `features/`: one file per screen with its checks by punch-list id. Start at `features/README.md`.

## Gotchas

- The backend reads the Python `keyring` package. `up` sets `PYTHON_KEYRING_BACKEND=keyring.backends.fail.Keyring` so secrets fall back to files in the run folder, never the Windows Credential Locker.
- The backend advertises itself over mDNS (zeroconf) on the LAN and has no switch to turn that off. Run on a trusted network.
- The app calls `http://localhost:8000`, and the API allows only `http://localhost:5173`. Keep plan bases on localhost.
- Names with key hints include the hint ("New event N"). Times carry a narrow no-break space before AM and PM. Use regex names for both.
- A plan must seed `"storage": { "loom:onboarded": "1" }`. Without it the app sends `/`, `/home` and `/calendar` to onboarding. The launch check in `up` reuses the screens plan's storage.
- The page clock is moved to the seed day. The backend clock is not.
- A `seed_demo.py` from before 40900b9 ignores `LOOM_SEED_TODAY`. Doctor flags it.
