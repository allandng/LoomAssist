# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This App Is

LoomAssist (v2.4) is a **local-first desktop calendar app** (Tauri 2 + React 19 + FastAPI). All data and AI inference run on-device. The architecture is two processes that must both be running during development:

- **Backend** — FastAPI on `localhost:8000`, SQLite at `backend-api/loom.sqlite3`
- **Frontend** — Tauri/Vite app, communicates with backend via plain HTTP

**v2.2 cloud-sync rules:**
- Identity (Supabase Auth) is **opt-in**. Local mode is a first-class state — `GET /auth/me` returns 204, the app is fully functional with no Account row.
- Calendar/event data **never traverses a LoomAssist server**. Sync runs direct device ↔ provider.
- OAuth tokens and CalDAV passwords live in the macOS Keychain via Tauri commands; **never in SQLite**.
- The `external_uid` column stays ICS-only. Cloud sync uses the new `external_id` / `connection_calendar_id` columns. Don't conflate.

## Tech Stack

### Backend (`backend-api/`)
| Layer | Technology |
|-------|-----------|
| Framework | FastAPI 0.135 |
| ORM / DB | SQLModel 0.0.37 (Pydantic + SQLAlchemy) |
| Database | SQLite (`loom.sqlite3`) |
| Speech-to-Text | Faster-Whisper 1.2 (base.en, int8, CPU) |
| Local LLM | Ollama + Llama 3.2 |
| Embeddings | sentence-transformers (all-MiniLM-L6-v2) |
| PDF parsing | PyPDF 6.9 |
| HTTP client | httpx 0.28 |
| Encryption | cryptography 47 (AES-256-GCM + scrypt) |
| mDNS | zeroconf 0.148 |
| Cloud auth (v2.2) | Supabase Auth REST via httpx — no SDK |
| CalDAV (v2.2) | caldav 2 + vobject |
| Fuzzy matching (v2.2) | rapidfuzz 4 (token_set_ratio) |
| Python | 3.13 |

### Frontend (`frontend-ui/`)
| Layer | Technology |
|-------|-----------|
| Desktop shell | Tauri v2 (Rust) |
| UI Framework | React 19 + TypeScript 6 |
| Build tool | Vite 8 |
| Calendar UI | FullCalendar v6 (`@fullcalendar/react`) |
| Styling | CSS Modules + CSS custom properties (`styles/tokens.css`, contract in `frontend-ui/DESIGN.md`) |
| Type | Reddit Sans (UI and numbers), Newsreader (display and reading), JetBrains Mono (machine strings), OpenDyslexic (opt-in). Self-hosted woff2 from Fontsource 5.3.1, OFL-1.1 |
| Routing | React Router v7 |
| Testing | Vitest + @testing-library/react |

## Running the App

The app is cross-platform (Windows, macOS, Linux). The backend launchers create the venv, install
requirements and start uvicorn on `127.0.0.1:8000`:

```bash
# Terminal 1 — backend (macOS / Linux)
cd backend-api && ./run.sh --reload

# Terminal 1 — backend (Windows PowerShell)
cd backend-api; .\run.ps1 -Reload

# Terminal 2 — frontend (Tauri window)
cd frontend-ui/src && npm install && npm run tauri dev

# Frontend in a plain browser (Vite only, no Tauri) — what the .claude/launch.json preview uses
cd frontend-ui/src && npm run dev      # http://localhost:5173

# Optional: load demo data (idempotent; --reset wipes first)
cd backend-api && venv/bin/python seed_demo.py          # Windows: venv\Scripts\python.exe seed_demo.py
```

`requirements.txt` uses platform markers (`uvloop` is skipped on Windows). If a pinned version has
no wheel for your Python, install with the pins relaxed — the launchers do this for you.

Optional env vars (all have sensible defaults; see `backend-api/core/paths.py`): `LOOM_DB_PATH`,
`LOOM_DATA_DIR`, `LOOM_JOURNAL_AUDIO_DIR`, `LOOM_CERTS_DIR`, `LOOM_LOG_DIR`
(Windows `%LOCALAPPDATA%\LoomAssist\logs`, macOS `~/Library/Logs/LoomAssist`, Linux
`~/.local/state/loomassist`), `LOOM_SECRETS_DIR` (keyring fallback), `SUPABASE_REDIRECT_URL`,
`GOOGLE_OAUTH_REDIRECT`.

## Testing & Linting

```bash
# Backend tests (pytest) — run each file in isolation (cross-file DB engine patching conflicts)
cd backend-api && pytest tests/test_journal.py -v
cd backend-api && pytest tests/test_backup.py -v
cd backend-api && pytest tests/test_sync.py -v
cd backend-api && pytest tests/test_duration.py -v
cd backend-api && pytest tests/test_find_free_quantized.py -v
cd backend-api && pytest tests/test_location_travel_time.py -v
cd backend-api && pytest tests/test_lifespan_stage0.py -v
```

Additional test files (not exhaustive): test_autopilot.py, test_conflict_resolver.py, test_courses.py, test_dependencies.py, test_exam_cluster.py, test_inbox.py, test_journal_text.py, test_missed.py, test_pomodoro.py, test_prep.py, test_projects_schema.py, test_reminder.py, test_scheduling.py, test_semantic_search.py, test_study_blocks.py, test_subscriptions.py, test_time_block_templates.py, test_voice_edit.py, test_weekly_review.py.

```bash
# Frontend lint
cd frontend-ui/src && npm run lint

# Frontend type check + build
cd frontend-ui/src && npm run build

# Frontend unit tests (Vitest)
cd frontend-ui/src && npm run test
cd frontend-ui/src && npm run test:watch

# Frontend contrast gate: every token pair in dark, light and high contrast (Node 22.18 or later)
cd frontend-ui/src && npm run check:contrast

# Design guard: drift scan, design record checks, codemod checks and contrast in one command.
# .githooks/pre-commit runs it for staged frontend files (enable once: git config core.hooksPath .githooks)
cd frontend-ui/src && npm run check:design
```

```bash
# iOS (v3.0 Stage 3) — LoomKit package tests run on macOS, no simulator needed
cd ios-app/LoomKit && swift test

# iOS app build (requires the iOS 26 simulator runtime)
cd ios-app && xcodebuild -project LoomAssist.xcodeproj -scheme LoomAssist \
  -destination 'platform=iOS Simulator,name=iPhone 17' build
```

**Important:** Never run `pytest tests/` together — each test file patches the DB engine before importing `main`, and cross-file ordering causes conflicts. Always run one file at a time with `-v` (a shell loop over `tests/test_*.py` is the full-suite equivalent; 38 files / 392 tests as of the v3 redesign branch). Frontend baseline on the design-system refresh branch (`feat/design-system-refresh`): `npm run lint` 0 errors (1 warning, `components/ui/Menu.tsx`), `npx tsc -b` clean, Vitest 135 files / 1454 tests, `npm run check:contrast` exit 0 (205 pairs in each of 3 themes). MCP server: `uv run pytest` 605 tests.

## Verification Skills (drive the real app)

Two project skills under `.claude/skills/` drive the app the way a user or an MCP client does. Both run against a seeded temp database through `LOOM_DB_PATH` and never open `backend-api/loom.sqlite3`.

```bash
# Desktop UI: starts backend (8000) + Vite (5173) on a temp DB, drives Chrome over CDP
node .claude/skills/verify-loomassist/scripts/verify.mjs doctor
node .claude/skills/verify-loomassist/scripts/verify.mjs up --seed-today 2026-12-09
node .claude/skills/verify-loomassist/scripts/verify.mjs run                      # every screen and flow
node .claude/skills/verify-loomassist/scripts/verify.mjs run --only calendar-week # one case
node .claude/skills/verify-loomassist/scripts/verify.mjs run --plans screens --storage loom_font_dyslexic=true  # every screen in OpenDyslexic
node .claude/skills/verify-loomassist/scripts/verify.mjs down
node .claude/skills/verify-loomassist/scripts/verify.mjs lint                     # plans only, no app

# MCP server: needs `up --backend-only`, then speaks stdio to `python -m loom_mcp`
python .claude/skills/verify-loomassist-mcp/scripts/mcp_probe.py --server $server check --call-tools
python .claude/skills/verify-loomassist-mcp/scripts/tool_lint.py <tools.json>
python .claude/skills/verify-loomassist-mcp/scripts/run_matrix.py --era modern
```

- Cases live in `.claude/skills/verify-loomassist/plans/screens.json` and `flows.json`. Each check carries the punch-list ids it proves (`.claude/skills/verify-loomassist/punch-list.md`). When a screen changes, change its case in the same commit. `verify.mjs lint` prints the counts: 71 cases (59 screens, 12 flows), 175 case runs across variants, 75 punch-list ids.
- Six `specimen-*` cases in `screens.json` open the design system specimen (`/specimen.html?sheet=type|color|form|controls|display|overlays`) in dark, light and high contrast.
- A `screenshot` step (`{"screenshot": "sheet"}`) photographs the window mid-case as `<case>@<variant>--<name>.png`, so every sheet, dialog, menu and confirm a case opens is photographed while open. The plans hold 45. `lint` fails a `press: Escape` that follows an `expect: visible` on a dialog with no `screenshot` step between them.
- The `notClipped` check fails when a match has content cut by more than 1px, by its own box or by a clipping ancestor (`boundary` stops the walk up, `allowEllipsis` passes a one-line ellipsis). Its 11 checks carry punch-list id X9 and cover week, day and month pills, the event sheet's date and time fields, Home Up next and Grades, and task cards.
- `--storage k=v,k=v` (on `run` and `all`) adds localStorage to every case, after the plan's and the case's own storage. It refuses a plan's `themeKey`, so use `--variants` for themes.
- The stack uses ports 8000 and 5173 with `strictPort`, because the backend's CORS list allows only `http://localhost:5173`. Stop your own dev servers first.
- Exit code 0 is a pass, 1 a failed check, 2 a usage error. Evidence (screenshots, `report.json`, logs) lands under `%TEMP%\loom-verify\`.
- The runner types each printable ASCII character as its US-keyboard key (`scripts/lib/driver.mjs`, `US_KEYS`), and scrolls a covered click target into the middle of its scroll box once before it fails the click.
- The skill's own unit tests: `node --test ".claude/skills/verify-loomassist/test/*.test.mjs"`. They launch headless Chrome; run one file at a time if a run hangs under load.

## MCP Server (`mcp-server/`)

A stdio MCP server that lets Claude read and edit the calendar. It is a thin adapter over the HTTP API on `127.0.0.1:8000`: it never opens SQLite and adds no backend routes. It is off unless a client registers it (`.mcp.json` registers it for Claude Code; `mcp-server/README.md` has the Claude Desktop block). What the tools return is sent to Claude.

```bash
cd mcp-server && uv run pytest          # whole suite in one command is fine here (no DB engine patching)
uv run --directory mcp-server python -m loom_mcp   # what a client launches
```

| Module | Owns |
|---|---|
| `loom_mcp/backend.py` | `HttpBackend`, the **only** module that talks to the API. A move to another store replaces this one class |
| `loom_mcp/server.py` | The 12 tools and their argument validation |
| `loom_mcp/calendar_ops.py` | Pure logic: search, free-time math, idempotent create, conflict report |
| `loom_mcp/recurrence.py` | Port of `lib/eventUtils.ts:toFCEvents` expansion. Divergence from the frontend is a bug |
| `loom_mcp/timeutil.py` | Naive-local timestamp parsing. Offset or `Z` input is converted to local before it is sent |
| `loom_mcp/locking.py` | A cross-process lock file, keyed by the API port, so MCP writes run one at a time |
| `loom_mcp/models.py` | The typed tool results (`Event`, `Occurrence`, `EventWrite`, `EventRemoval`, …) that become each tool's output schema |
| `loom_mcp/transport.py` | Wraps the SDK's stdio read stream so a request the server cannot read gets a JSON-RPC error instead of silence. It leans on SDK internals; recheck it on an SDK upgrade |
| `loom_mcp/__main__.py` | Settings and startup. A bad setting stops the server with exit code 2 |

Tools: `list_calendars`, `list_events`, `search_events`, `get_event`, `find_free_time`, `list_tasks`, `create_event`, `update_event`, `delete_event`, `cancel_occurrence`, `create_task`, `complete_task`. Writes take the UI's validation path: `POST /events/check-conflicts` first, then the same `POST`/`PUT` the frontend uses. `update_event` reads the row and sends it back whole with the changed fields, because `PUT /events/{id}` replaces the row.

- Settings (environment): `LOOM_API_URL` (default `http://127.0.0.1:8000`, loopback addresses only), `LOOM_MCP_TIMEOUT` (seconds, default 10, at most 3600) and `LOOM_MCP_LOG` (level, default `WARNING`; logs go to stderr, never stdout).
- SQLite hands a deleted event's id to the next event. After `delete_event`, the server refuses changes to that id until one of its own tool results shows an event with that id again (`server.py:_events_in`), so a repeated call cannot land on a different event.
- A change that outlives its wait answers that it may still be applied and tells Claude to read before calling again; the write lock stays held until the change finishes. A change that was made but could not be read back answers as made, with what could not be read.
- The server reads the computer's time zone, not a `TZ` variable (Windows would read `TZ` in place of the system zone).

## Backend Architecture

**Routers, not a single file** — `backend-api/main.py` (~215 lines) is the thin entry point: it registers routers via `app.include_router()` and owns the lifespan context manager. Every route lives in `backend-api/routers/<domain>.py` (25 routers, ~150 routes); each router file owns its own Pydantic models. Cross-platform path anchors live in `backend-api/core/paths.py` — never use CWD-relative paths (`./loom.sqlite3`, `./certs`) in new code.

**Service modules** live in `backend-api/services/`:
- `scraper.py` — PDF/syllabus scraper
- `ai/embedder.py` — lazy-loads all-MiniLM-L6-v2; `embed()`, `upsert_event_embedding()`, `search()` (cosine similarity in-memory)
- `event_resolver.py` — `resolve_event_by_query()` for fuzzy voice-edit event matching within ±30-day window
- `auth/supabase.py` (v2.2) — Supabase Auth REST client. Pure functions; called by `/auth/*` routes. Reads `SUPABASE_URL` / `SUPABASE_ANON_KEY` env vars; falls back to a structured 503 when unset.
- `sync/dedup.py` (v2.2) — pure-function fuzzy matcher. Constants `TITLE_SIMILARITY_THRESHOLD = 0.85`, `START_WINDOW_MIN = 15`, `DURATION_WINDOW_MIN = 15`. The only place fuzzy thresholds live.
- `sync/google.py` (v2.2) — Google Calendar REST + OAuth via httpx (no `google-api-python-client`). `incremental_pull()` accepts mutually-exclusive `sync_token` or `page_token`.
- `sync/caldav.py` (v2.2) — iCloud / generic CalDAV via the `caldav` Python library. Raises `CalDAVAuthError` on 401/403 and `CalDAVConflict` on 412.
- `sync/ics_normalize.py` (v2.2) — iCal ↔ event-payload conversion. Reused by both CalDAV and the existing ICS importer path.
- `sync/runner.py` (v2.2) — single asyncio task started in FastAPI `lifespan`. Iterates enabled connections every 5 min; broadcasts `{conn_id, phase, review_count}` over the SSE stream. The **only place** that creates `SyncReviewItem` rows. Uses `_pull_google_paginated` (8 pages × 250 events per cycle).
- `sync/keychain_bridge.py` (v3.0) — token cache populated by the frontend via `POST /connections/{id}/token`, persisted through the cross-platform `keyring` package (Windows Credential Locker / macOS Keychain / Linux Secret Service) under service `com.loomassist`, account `connection.{id}` — the same slot the Tauri `keyring` crate writes — with an AES-GCM file fallback in `LOOM_SECRETS_DIR`. Connections survive a backend restart on every OS.
- `core/oauth_page.py` (v3.0) — the self-contained HTML served by `GET /auth/oauth/callback` and `GET /connections/google/callback`; it reads tokens from the query or fragment, POSTs them to the matching `/complete` route and tells the user to return to the app. The frontend then polls `GET /auth/oauth/status` / `GET /connections/google/status`.
- `exam_cluster.py` (Feature 3) — pure-function exam-window detector. `detect_exam_clusters()` + `is_exam_like(title)`. Folds into `_exam_cluster_warnings` consumed by `/schedule/analyze`.
- `crypto/vault.py` (v3.0 Stage 2) — pure KEK/DEK primitives: scrypt-derived KEK (`n=2^17, r=8, p=1`) wraps a random DEK; per-record AES-256-GCM. No DB/transport coupling.
- `cloudsync/session.py` (v3.0 Stage 2) — in-memory Cognito session + vault keys singleton (`current`). **Keys never touch SQLite or disk**; backend restart requires re-unlock (correct E2E behavior). Holds the deployed API/pool coordinates (env-overridable).
- `cloudsync/aws_client.py` (v3.0 Stage 2) — thin httpx transport for the AWS sync API. Raises `VersionConflict` on 409. No crypto, no DB.
- `cloudsync/engine.py` (v3.0 Stage 2, protocol schema_version **2**) — `run_sync(db, client, dek, device_id)`: pull-decrypt-apply then encrypt-push. Whole-record LWW by `last_modified` (same semantics as LAN sync). Payloads carry **no local PKs**; FKs travel as `<col>__ref` keys holding the target's `record_id`, translated at the edges — devices keep independent autoincrement ids. Synced types (dict order = push order, referenced before referrers): `calendar`, `event`, `task` — extend via `SYNCED_TYPES` + `FK_REFS`. Out-of-order pulls defer-and-retry within the run. NOT NULL integrity: events with an unresolvable calendar ref land on a fallback ("Synced") calendar; tasks with an unresolvable event ref are dropped. Hard-deleted rows (calendars) get server tombstones via the orphan pass. Records with a different `schema_version` are skipped, never guessed at.

**Database session pattern** — all routes use `db: Session = Depends(get_db)` where `get_db` yields a SQLAlchemy `SessionLocal`. Use `db.query(Model).filter(...).first()` — the codebase uses SQLAlchemy ORM style throughout, not SQLModel's `db.exec(select(...))`.

**Migrations** — `database/database.py:run_migrations()` runs on every boot. To add a column to an existing table, add it to the `new_columns` dict inside the PRAGMA-check block for that table. New tables use `CREATE TABLE IF NOT EXISTS`. All migrations are idempotent.

Each router module defines its own Pydantic request/response models above its route functions.

**AI integration:**
- Ollama (`llama3.2`) for NLP — called via the `ollama` library inside route handlers
- `faster_whisper` for STT — `WhisperModel("base.en")` instantiated at module level (~line 167); nulled out in lifespan shutdown to release CTranslate2's worker pool
- `sentence-transformers` for embeddings — lazy-loaded on first search call in `services/ai/embedder.py`
- Embedding failures never block event writes (`_try_upsert_embedding` wraps in try/except + `db.rollback()`)

**Backend lifecycle (v2.4):** All startup and shutdown logic lives in the single `@asynccontextmanager lifespan(app)` in `main.py`. Do **not** add `@app.on_event` decorators — they are deprecated and bypass shutdown. Long-running asyncio tasks (subscription refresher, LAN auto-sync, sync runner) must store their `Task` handle at module scope and be cancelled in the lifespan `finally` block. Zeroconf, `embedder._model`, and `model` (WhisperModel) are also released on shutdown. Without this, fire-and-forget tasks accumulate across uvicorn `--reload` cycles and trigger leaked-semaphore warnings on quit. `_runtime_env.py` is imported as `main.py` line 1 and sets `OMP_NUM_THREADS`, `MKL_NUM_THREADS`, `TOKENIZERS_PARALLELISM` before any heavy import.

## Database Schema

29 SQLModel tables in `backend-api/database/models.py`:

### `Event`
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | auto |
| `title` | str | indexed |
| `start_time` | str | ISO datetime |
| `end_time` | str | ISO datetime |
| `calendar_id` | int FK → Calendar | |
| `is_recurring` | bool | |
| `recurrence_days` | str | comma-sep day nums e.g. `"1,3"` |
| `recurrence_end` | str | ISO date |
| `description` | str | |
| `unique_description` | str | per-occurrence override |
| `reminder_minutes` | int | |
| `reminder_source` | str | `"user"` \| `"inferred"` \| `"none"` |
| `external_uid` | str | duplicate prevention (ICS imports / subscriptions) |
| `timezone` | str | default `'local'` |
| `is_all_day` | bool | |
| `skipped_dates` | str | comma-sep YYYY-MM-DD exceptions |
| `per_day_times` | str | JSON `{"1":["09:00","11:00"],...}` |
| `checklist` | str | JSON `[{"text":"...","done":false},...]` |
| `actual_start` | str | ISO datetime — clock-in timestamp |
| `actual_end` | str | ISO datetime — clock-out timestamp |
| `location` | str | free-text venue/address |
| `travel_time_minutes` | int | commute buffer; subtracted from event start in free-slot search |
| `depends_on_event_id` | int | Phase 10: parent event id |
| `depends_offset_minutes` | int | Phase 10: offset from parent end |
| `last_modified` | str | Phase 14c: ISO datetime, updated on every write |
| `deleted_at` | str | Phase 14c: tombstone — set instead of hard DELETE for sync |
| `connection_calendar_id` | str | v2.2: FK → `ConnectionCalendar.id`. Null = local-only event |
| `external_id` | str | v2.2: provider's stable id (Google: `event.id`; CalDAV: resource href). UNIQUE INDEX `(connection_calendar_id, external_id) WHERE external_id IS NOT NULL` |
| `external_etag` | str | v2.2: provider concurrency token; sent as `If-Match` on PUT |
| `last_synced_at` | str | v2.2: drives the QuickPeek/EventEditor freshness label |
| `event_type` | str | Feature 4: nullable. `"lecture"` \| `"lab"` \| `"office_hours"` \| `"other"`. Drives prep-block expansion |
| `prep_minutes` | int | Feature 4: nullable lecture-only prep buffer; expands busy windows backward in free-slot search |
| `missed_at` | str | Feature 7: nullable ISO datetime; opt-in marker set from EventEditor footer. Auto-cleared on regular Save |

### `Calendar` (Timeline)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `name` | str | indexed |
| `description` | str | |
| `color` | str | hex, default `#6366f1` |
| `created_via_sync` | bool | v2.2: true for timelines auto-created during connection setup. Drives the disconnect-confirm copy |
| `last_modified` | str | v3.0 protocol v2: stamped by the calendars router on create/update; calendars are a cloud-synced type |
| `deleted_at` | str | v3.0 protocol v2: tombstone set by cloud-sync pull. Local deletes stay hard DELETEs; the engine's orphan pass tombstones them server-side. `GET /calendars/` filters these out |

### `EventTemplate`
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `name` | str | user label e.g. "Weekly Standup" |
| `title` | str | pre-filled event title |
| `description` | str | |
| `duration_minutes` | int | default 60 |
| `is_recurring` | bool | |
| `recurrence_days` | str | |
| `calendar_id` | int | optional default timeline |

### `Task` (Task Board + Focus Kanban)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `event_id` | int | indexed; no FK (avoids cascade on event delete) |
| `is_complete` | bool | |
| `note` | str | |
| `added_at` | str | ISO datetime |
| `status` | str | `backlog` \| `doing` \| `done` |
| `priority` | str | `high` \| `med` \| `low` |
| `due_date` | str | ISO date, nullable |
| `estimated_minutes` | int | Phase 7: autopilot duration estimate |
| `deadline` | str | Phase 7: ISO date, for autopilot ordering |
| `last_modified` | str | Phase 14c: sync watermark |
| `deleted_at` | str | Phase 14c: tombstone |

### `AvailabilityRequest`
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `token` | str | unique, indexed — used in share URL |
| `sender_name` | str | |
| `duration_minutes` | int | default 60 |
| `slots` | str | JSON `[{"date":"YYYY-MM-DD","start":"HH:MM","end":"HH:MM"},...]` |
| `status` | str | `pending` \| `confirmed` \| `amended` \| `declined` |
| `confirmed_slot` | str | JSON object, null until confirmed |
| `amendment_slot` | str | JSON object, null until proposed |
| `receiver_name` | str | set when recipient responds |
| `created_at` | str | ISO datetime |
| `expires_at` | str | ISO datetime — link expiry |
| `recipients_json` | str | Feature 10: optional JSON `[{person_id, name, email}]` for project-driven pre-fill. Receivers still self-identify. |

### `JournalEntry` (Phase 12)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `date` | str | ISO date YYYY-MM-DD |
| `transcript` | str | Whisper output |
| `audio_path` | str | local file path, null if audio not saved |
| `mood` | str | `"great"` \| `"ok"` \| `"rough"` \| null |
| `created_at` | str | ISO datetime |
| `event_id` | int | Feature 8: nullable indexed FK to the originating event for class-day takeaways |

### `Subscription` (Phase 9)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `name` | str | |
| `url` | str | .ics feed URL |
| `timeline_id` | int | target Calendar id |
| `refresh_minutes` | int | default 360 |
| `last_synced` | str | ISO datetime, null until first sync |
| `last_error` | str | last error message, null on success |
| `enabled` | bool | |

### `Course` (Phase 8)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `name` | str | |
| `code` | str | e.g. "CS107" |
| `instructor` | str | |
| `syllabus_path` | str | local file path |
| `timeline_id` | int | default Calendar for this course |
| `grade_weights` | str | JSON `[{"name":"Midterm","weight":30},...]` |
| `color` | str | hex |
| `kind` | str | Feature 10: `'course'` (default) \| `'independent'`. Singleton 'independent' row is the catch-all for uncourseed group projects. |

### `Assignment` (Phase 8)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `course_id` | int | indexed |
| `title` | str | |
| `due_date` | str | ISO date |
| `weight_category` | str | references `grade_weights[].name` |
| `score` | float | null until graded |
| `max_score` | float | |
| `event_id` | int | if scheduled on calendar |
| `project_id` | int | Feature 10: nullable FK → Project. NULL = personal-only. Indexed. |
| `assignee_person_id` | int | Feature 10: nullable FK → Person. Drives "My Deliverables" widget when matched against the `is_self` Person. Indexed. |

### `EventEmbedding` (Phase 6)
| Field | Type | Notes |
|-------|------|-------|
| `event_id` | int PK | |
| `vector` | bytes | numpy float32 via `tobytes()` |
| `model` | str | default `"all-MiniLM-L6-v2"` |
| `updated_at` | str | ISO datetime |

### `InboxItem` (Phase 4)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `text` | str | |
| `created_at` | str | ISO datetime |
| `proposed_start` | str | ISO datetime, null until proposed |
| `proposed_duration` | int | minutes, null until proposed |
| `scheduled_event_id` | int | set after scheduling |
| `archived` | bool | soft-delete / scheduled flag |

### `Peer` (Phase 14a)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `name` | str | user-given device name |
| `cert_fingerprint` | str | SHA-256 hex of peer's TLS cert |
| `last_seen` | str | ISO datetime of last successful sync |
| `created_at` | str | ISO datetime |

### `DeviceConfig` (Phase 14c)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | single-row table |
| `device_id` | str | UUID assigned at first boot |

### `Account` (v2.2 — identity-only mirror of Supabase user)
| Field | Type | Notes |
|-------|------|-------|
| `id` | str PK | always literal `"me"` — enforces single row |
| `supabase_user_id` | str | UUID from Supabase. Foreign reference only — no token data |
| `email` | str | display email; not used as a join key elsewhere |
| `display_name` | str | editable from Settings → Account |
| `auth_provider` | str | `google` \| `apple` \| `microsoft` \| `email` (never `caldav` — those are connections) |
| `created_at` | str | ISO datetime |
| `last_login_at` | str | updated on every successful Supabase token refresh |

### `Connection` (v2.2 — provider link, e.g. Google / iCloud)
| Field | Type | Notes |
|-------|------|-------|
| `id` | str PK | UUID. Keychain slot suffix: `connection.{id}` |
| `kind` | str | `google` \| `caldav_icloud` \| `caldav_generic` |
| `display_name` | str | e.g. "Google — sam@workspace.com" |
| `account_email` | str | provider-side email |
| `caldav_base_url` | str | null for Google |
| `status` | str | `connected` \| `paused` \| `auth_expired` \| `error` |
| `last_synced_at` | str | UTC of last successful cycle |
| `last_error` | str | cleared on next successful cycle |
| `created_at` | str | |

### `ConnectionCalendar` (v2.2 — M:N join with per-pair sync state)
| Field | Type | Notes |
|-------|------|-------|
| `id` | str PK | UUID |
| `connection_id` | str FK | → `Connection.id`. CASCADE on delete |
| `local_calendar_id` | int | → `Calendar.id`. Nulled on disconnect (events become local-only) |
| `remote_calendar_id` | str | Google: calendarId. CalDAV: collection href |
| `remote_display_name` | str | cached for the disconnect screen + Sync Center |
| `sync_direction` | str | `both` \| `pull` \| `push`. Default `both` |
| `sync_token` | str | Google incremental cursor; null forces full resync |
| `caldav_ctag` | str | CalDAV collection-level cursor |
| `last_full_sync_at` | str | |
| `created_at` | str | |
| | | UNIQUE INDEX `(connection_id, remote_calendar_id)` — a remote calendar can only sync to one local timeline |

### `SyncReviewItem` (v2.2 — the queue surfaced at /calendar/sync-review)
| Field | Type | Notes |
|-------|------|-------|
| `id` | str PK | UUID |
| `connection_calendar_id` | str FK | |
| `kind` | str | `incoming_duplicate` \| `bidirectional_conflict` \| `push_rejected` |
| `local_event_id` | int | null on push_rejected of a deleted local |
| `incoming_payload` | str | JSON — provider event normalized to LoomAssist shape |
| `match_score` | float | 0.0–1.0; null for non-duplicate kinds |
| `match_reasons` | str | JSON array of `{field, similarity, value_local, value_incoming}` — drives the merge UI |
| `created_at` | str | |
| `resolved_at` | str | null = pending. The Sync Review page is `WHERE resolved_at IS NULL` |
| `resolution` | str | `approved_new` \| `merged` \| `rejected` \| `replaced_local` \| `ignored_forever` |
| `resolution_payload` | str | JSON — what we actually wrote (audit log + undo) |

### `SyncIgnoreRule` (v2.2 — per-connection denylist for "Reject & remember")
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | autoincrement |
| `connection_id` | str FK | per-connection scope |
| `incoming_hash` | str | SHA-256 of `(remote_calendar_id + external_id + start_iso + title)` |
| `created_at` | str | |
| | | INDEX `(connection_id, incoming_hash)` |

### `CloudSyncState` (v3.0 Stage 2 — local row ↔ server record map)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `record_type` | str | `"calendar"` \| `"event"` \| `"task"` — indexed |
| `local_id` | int | PK of the local row; indexed |
| `record_id` | str | server record id e.g. `evt_<uuid>`; unique |
| `server_version` | int | last version seen/written on the server |
| `synced_local_modified` | str | local `last_modified` at last successful push/pull-apply; row needs pushing iff it differs |
| `deleted` | bool | server tombstone already written |

### `CloudSyncConfig` (v3.0 Stage 2 — single-row, `"me"` pattern like Account)
| Field | Type | Notes |
|-------|------|-------|
| `id` | str PK | always `"me"` |
| `email` | str | Cognito sign-in email |
| `user_sub` | str | Cognito sub |
| `pull_cursor` | int | ms-epoch delta-query watermark |
| `last_synced_at` | str | ISO datetime of last successful cycle |

### `Project` (Feature 10 — group project tracker)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `course_id` | int FK | → Course.id (required). Points to the singleton `kind='independent'` row for uncourseed projects. Indexed. |
| `name` | str | |
| `description` | str | nullable |
| `color` | str | hex; default `#6366f1` |
| `archived_at` | str | nullable ISO datetime; archived projects hide by default |
| `created_at` | str | |

### `Person` (Feature 10 — local-only contact)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `name` | str | required |
| `email` | str | nullable; only required for availability use |
| `phone` | str | nullable |
| `notes` | str | nullable |
| `archived_at` | str | nullable |
| `is_self` | bool | exactly one row may be true; enforced at the route layer (`POST /people/{id}/set-self` clears all other rows). Drives the "My Deliverables" widget. **Never linked to `Account`** — this is a local-only contact list. |
| `created_at` | str | |

### `ProjectMember` (Feature 10 — Project ↔ Person M:N join)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `project_id` | int FK | → Project.id. Indexed. |
| `person_id` | int FK | → Person.id. Indexed. |
| `role` | str | nullable; free-form (`"lead"`, `"writer"`, …) |
| `created_at` | str | |

### `PomodoroSession` (Feature 5 — energy-mapping source)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `completed_at` | str | indexed ISO datetime, local tz |
| `duration_minutes` | int | actual elapsed work duration |
| `mode` | str | `"work"` \| `"short-break"` \| `"long-break"` |
| `task_id` | int | indexed; no FK (Task pattern) |
| `task_note` | str | denormalized snapshot of the task title at completion |
| `round_num` | int | nullable position within a Pomodoro cycle |

### `Habit`
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `name` | str | |
| `color` | str | hex, default `#6366f1` |
| `target_per_week` | int | default 7 |
| `created_at` | str | ISO datetime |

### `HabitEntry`
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `habit_id` | int | indexed |
| `date` | str | ISO date YYYY-MM-DD |
| `count` | int | default 1 |

### `TaskTemplate` (Phase 4C)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `name` | str | user label |
| `title` | str | pre-filled task title |
| `description` | str | nullable |
| `default_priority` | str | default `"low"` |
| `recurrence_days` | str | nullable, comma-sep day nums |
| `calendar_id` | int | nullable default timeline |
| `created_at` | str | ISO datetime |

### `WeeklyReview` (cached Mon–Sun review)
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | |
| `week_start` | str | indexed ISO date (Monday) |
| `markdown` | str | rendered review text |
| `metrics` | str | JSON: `total_hours`, `busiest_day`, `completion_rate`, `hours_per_timeline` |
| `generated_at` | str | ISO datetime |

### `TimeBlockTemplate`
| Field | Type | Notes |
|-------|------|-------|
| `id` | int PK | table name `timeblockstemplate` |
| `name` | str | indexed |
| `description` | str | default `""` |
| `created_at` | str | |
| `blocks_json` | str | JSON `[{title, day_of_week (1=Mon…7=Sun), start_time, end_time, calendar_id}]` |

## Backend API Routes

### Events
| Method | Path | Description |
|--------|------|-------------|
| GET | `/events/` | List all events |
| POST | `/events/` | Create event; auto-infers reminder if not set; returns `{ event, conflicts }` |
| PUT | `/events/{id}` | Update event; returns `{ event, conflicts, dependents[] }` |
| DELETE | `/events/{id}` | Delete event; nullifies dependents' `depends_on_event_id` |
| POST | `/events/check-conflicts` | Dry-run conflict check; returns `{ conflicts }` |
| POST | `/events/{id}/cascade-dependents` | Recompute and apply times for all dependent events |
| GET | `/events/missed` | Feature 7: list events flagged via `missed_at`; truncated flag at 20 |

### Smart Scheduling
| Method | Path | Description |
|--------|------|-------------|
| POST | `/schedule/find-free` | Find up to 5 free slots on 15-min boundaries |
| POST | `/schedule/analyze` | Wellness analysis; returns `{ warnings: string[] }` |
| POST | `/schedule/resolve-conflict` | AI suggests up to 3 rescheduling alternatives |
| POST | `/schedule/autopilot` | Auto-schedule tasks into free slots; returns `{ proposals, overflow }` |
| GET | `/schedule/procrastination-radar` | Feature 2: assignments due within 7 days that have no linked study/focus blocks; returns warning list |

### NLP / AI
| Method | Path | Description |
|--------|------|-------------|
| POST | `/parse/datetime` | Natural language → ISO datetime via Ollama |
| POST | `/ai/voice` | Transcribe audio → intent + event |
| POST | `/ai/intent` | Parse intent from text |
| POST | `/intent/apply` | Apply a voice intent (move/cancel/resize) after confirmation |
| POST | `/ai/infer-reminder` | Suggest reminder minutes for an event title |
| POST | `/ai/weekly-review` | Ollama narrative of past week + journal reflections |

### Semantic Search (Phase 6)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/search/semantic?q=...&k=10` | Cosine similarity search; returns `{ results: [{event, score}] }` |
| POST | `/search/reindex` | Re-embed all events (first-run / model upgrade) |

### Journal (Phase 12)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/journal` | Multipart: audio → Whisper transcription → saved entry |
| GET | `/journal?from_date=...&to_date=...` | List entries with optional date filter |
| DELETE | `/journal/{id}` | Delete entry |
| POST | `/journal/text` | Feature 8: text-mode journal entry; accepts optional `event_id` for class-day takeaways |

### Pomodoro Sessions (Feature 5)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/pomodoro-sessions` | Persist a completed Pomodoro session; returns the saved row |
| GET | `/pomodoro-sessions/energy-map?weeks=12&proxy=true` | Aggregate completion rate by hour-of-day × day-of-week for the EnergyMappingWidget |

### Inbox (Phase 4)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/inbox` | List non-archived items, newest first |
| POST | `/inbox` | Create item |
| POST | `/inbox/{id}/propose` | AI proposes a time slot |
| POST | `/inbox/{id}/schedule` | Create event and archive item |
| DELETE | `/inbox/{id}` | Soft-delete (set `archived=True`) |

### Courses & Assignments (Phase 8)
| Method | Path | Description |
|--------|------|-------------|
| GET/POST | `/courses` | List / create courses |
| GET/PUT/DELETE | `/courses/{id}` | Read / update / delete course |
| GET | `/courses/{id}/grade` | Weighted grade calculation |
| GET/POST | `/assignments` | List / create assignments |
| GET/PUT/DELETE | `/assignments/{id}` | Read / update / delete assignment |

### iCal Subscriptions (Phase 9)
| Method | Path | Description |
|--------|------|-------------|
| GET/POST | `/subscriptions` | List / create |
| GET/PUT/DELETE | `/subscriptions/{id}` | Read / update / delete |
| POST | `/subscriptions/{id}/refresh` | Fetch URL, upsert events, update `last_synced` |

### Backup (Phase 13)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/backup/export` | AES-256-GCM encrypted `.loombackup` download |
| POST | `/backup/import` | Decrypt, validate, atomic DB swap (pre-restore safety copy) |
| GET | `/admin/backup` | Plain SQLite file download (legacy) |
| POST | `/admin/restore` | Plain file restore (legacy) |

### LAN Sync (Phase 14)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/pair/start` | Generate self-signed cert + 6-digit OTP (5-min TTL) |
| POST | `/pair/complete` | Validate code, store peer |
| GET | `/pair/peers` | List paired devices |
| DELETE | `/pair/peers/{id}` | Remove peer |
| GET | `/discovery/peers` | mDNS-discovered peers not yet paired |
| POST | `/sync/exchange` | Return records modified after `since` watermark |
| POST | `/sync/apply` | Inbound sync — last-write-wins by `last_modified` |
| POST | `/sync/now/{peer_id}` | Manual sync trigger |

### Cloud Auth (v2.2 — identity-only)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/oauth/{provider}/start` | Begin OAuth via Supabase. Returns `{auth_url}`; provider ∈ google · apple · microsoft |
| POST | `/auth/oauth/complete` | Frontend forwards Supabase access_token from URL fragment; backend upserts `Account` |
| POST | `/auth/email/signup` | Email + password signup via Supabase |
| POST | `/auth/email/login` | Email + password login |
| POST | `/auth/email/reset` | Trigger Supabase password-reset email |
| GET  | `/auth/me` | Read current `Account`. **204** in local-only mode |
| PATCH | `/auth/me` | Edit `display_name` only (email is read-only at the provider) |
| POST | `/auth/logout` | Clear `Account` row. Connections + Events untouched (§11 R5) |

### Cloud Connections (v2.2)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/connections` | List all connections with status + last_error |
| POST | `/connections/google/start` | Returns `{auth_url}` for Google Calendar OAuth |
| POST | `/connections/google/complete` | Exchange the auth code; insert `Connection`; stash refresh_token in keychain bridge |
| POST | `/connections/caldav/test` | PROPFIND validate creds without saving (used by the inline Test button) |
| POST | `/connections/caldav` | Create a CalDAV connection (kind: `caldav_icloud` \| `caldav_generic`) |
| POST | `/connections/{id}/token` | Frontend pushes a Keychain-stored token into the runner's bridge cache |
| GET | `/connections/{id}/calendars` | List remote calendars on the connection (used by SubscribeDrawer) |
| POST | `/connections/{id}/subscribe` | Create a `ConnectionCalendar`; auto-creates a local timeline if `local_calendar_id` omitted |
| DELETE | `/connections/{id}/calendars/{cc_id}` | Unsubscribe from one remote calendar; nulls out events bound to this cc |
| PATCH | `/connections/{id}/calendars/{cc_id}` | Edit `sync_direction` or swap `local_calendar_id` |
| POST | `/connections/{id}/pause` | Set `status=paused`. Runner skips paused connections |
| POST | `/connections/{id}/resume` | Set `status=connected`; trigger an immediate cycle |
| DELETE | `/connections/{id}` | Full disconnect. Body: `{timelines: [{local_calendar_id, strategy: keep|move|delete, target_id?}]}`. **Non-destructive locally** |

### Cloud Sync (v2.2 — distinct namespace from LAN sync)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/sync/run` | Run all enabled connections now. Returns `{started: [conn_id]}` |
| POST | `/sync/run/{connection_id}` | Single-connection trigger (used by Sync Center 'Sync now') |
| GET | `/sync/status` | Per-connection `{status, last_synced_at, last_error, pending_review_count}` |
| GET | `/sync/events` | **SSE stream** of `{conn_id, phase, review_count?, last_synced_at?}`. SyncCenter subscribes once on mount; reconnects with backoff |

### AWS Cloud Sync (v3.0 Stage 2 — E2E-encrypted device↔device sync)
Distinct from `/sync/*` (v2.2 provider sync) and `/auth/*` (Supabase identity — untouched; Cognito runs side-by-side per the v0 coexistence decision). Server-side infra lives in `infra/` (CDK: DynamoDB `loomassist-sync`, Cognito SRP-only pool, HTTP API + Lambda). The server only stores ciphertext.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/cloud/signup` | Cognito sign-up; sends email confirmation code |
| POST | `/cloud/confirm` | Confirm with emailed code |
| POST | `/cloud/unlock` | SRP sign-in + vault init-or-unwrap. One password: authenticates AND derives the KEK on-device. 409 = password can't unwrap vault (changed elsewhere without rotate) |
| POST | `/cloud/lock` | Drop keys from memory |
| GET | `/cloud/status` | `{unlocked, email, last_synced_at}` |
| POST | `/cloud/sync/run` | One pull+push cycle; returns the engine summary. 503 when locked |

### Sync Review (v2.2 — the queue)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/sync/review?connection_id=&kind=&limit=&cursor=` | List pending items joined with connection display name |
| GET | `/sync/review/{id}` | Single item with full `incoming_payload` + `match_reasons` for the merge modal |
| POST | `/sync/review/{id}/approve` | Apply incoming as a NEW local event ("these are different events") |
| POST | `/sync/review/{id}/merge` | Body `{merged_payload}`; writes user-chosen field values to the candidate |
| POST | `/sync/review/{id}/replace-local` | Use incoming wholesale; overwrite local |
| POST | `/sync/review/{id}/reject` | Body `{remember: bool}`. If remember, writes `SyncIgnoreRule` |
| POST | `/sync/review/bulk` | Body `{item_ids: [], action: 'approve'|'reject'|'merge_default'}`. Used sparingly |

### Logs
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/logs` | Receive a frontend log batch |
| GET | `/api/logs/crash-flag` | Check if a crash was detected; clears flag on read |
| GET | `/api/logs/export` | Download last 500 log lines |
| DELETE | `/api/logs` | Clear the log file |

### Availability
| Method | Path | Description |
|--------|------|-------------|
| POST | `/availability` | Create availability request, returns share URL |
| GET | `/availability/{token}` | Fetch request by token |
| POST | `/availability/{token}/confirm` | Recipient confirms slot → auto-creates Event |
| POST | `/availability/{token}/amend` | Recipient proposes different slot |
| POST | `/availability/{token}/respond-amendment` | Sender accepts/declines/counters |
| GET | `/availability/{token}/view` | Serves `availability_receiver.html` to recipient |

### v3.0 additions (cross-platform + feature fixes)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/auth/oauth/callback` | HTML page that completes Supabase OAuth (reads query/fragment, POSTs to `/auth/oauth/complete`) |
| GET | `/auth/oauth/status` | `{completed_at, provider, email}` — the frontend polls this after opening the browser |
| GET | `/connections/google/callback` | Same pattern for Google Calendar (→ `POST /connections/google/complete`) |
| GET | `/connections/google/status` | `{completed_at, connection_id, email}` |
| GET | `/connections/{id}/subscriptions` | Subscribed `ConnectionCalendar` rows (alias: `/connections/{id}/calendars?subscribed=true`) |
| PATCH | `/connections/{id}/calendars/{cc_id}` | Now also accepts `enabled` (runner skips disabled pairs) |
| GET | `/admin/backup` | `FileResponse` snapshot download (`loom-backup.sqlite3`) |
| POST | `/admin/restore` | Multipart upload, field `file`; Windows-safe replace with retries, `409 db_locked` if held |
| PATCH | `/pair/peers/{id}` | `{host, port}` — LAN peer address; `/sync/now/{id}` pulls **and** pushes to `http://host:port` |
| POST | `/sync/review/bulk` | `approve` implemented → `{resolved, skipped, event_ids}` |
| POST | `/events/{id}/restore` | Clears the `deleted_at` tombstone set by a soft voice `cancel_event` (`GET /events/?include_deleted=true` shows them) |
| GET | `/journal/{id}/audio` | Streams a saved recording (path confined to the audio dir) |
| POST | `/journal/transcribe` | Whisper-only transcription (`audio`/`file` field) → `{text, duration_seconds}`; no intents |
| PUT | `/journal/{id}` | Edit transcript / mood / event_id (`exclude_unset`; explicit null clears) |
| PATCH | `/inbox/{id}` | `{text?, archived?}`; `GET /inbox?include_archived=true` lists archived items |
| PUT | `/templates/{id}`, `/task-templates/{id}` | Edit event / task templates |
| PUT | `/assignments/{id}` | Now `exclude_unset` so score / max_score / category can be cleared |

## Frontend Architecture

**Source root** is `frontend-ui/src/src/` (double `src/` — the outer one is the Tauri project root).

**Design system (Notebook)** — read [frontend-ui/DESIGN.md](frontend-ui/DESIGN.md) before touching any `.tsx`/`.module.css`. It is the contract, and the code wins where they differ. Semantic tokens only (`styles/tokens.css`; dark default, `body.light-mode` and `body.high-contrast` override the same names, so components never branch on theme). Four type roles: `--font-sans` (Reddit Sans) for chrome, `--font-numeric` (the sans with `tabular-nums lining-nums`) for every number, `--font-display` (Newsreader at 400) for titles and big figures, `--font-reading` (Newsreader, `--text-lg`, `--leading-reading`, `--measure-reading`) for long text. `--font-mono` (JetBrains Mono) is for machine strings only. Sentence-case labels, no weight above 600, accent as ink with neutral selection, control heights from `--control-h-sm|md|lg` and `--row-h`. The shared primitive kit lives in `components/ui/` (`Button`, `IconButton`, `Field`/`Input`/`Select`/`Switch`/`Checkbox`, `Card`, `Page`/`PageHeader`/`Section`/`EmptyState`/`StatTile`/`Row`, `Segmented`/`Tabs`/`Badge`/`Avatar`/`ProgressRing`, `Menu`/`Popover`, `Tooltip`/`Skeleton`/`Spinner`), with the imperative `confirm()` / `prompt()` dialogs (`components/ui/dialogStore.ts`, host mounted once in `App.tsx`) that replace every `window.confirm` / `window.prompt`. Global class equivalents (`loom-btn-*`, `loom-field`, `loom-card`, …) live in `styles/primitives.css`. Fonts ship in `styles/fonts/` (licenses in `styles/fonts/LICENSES.md`) and load from `styles/fonts.css`, never from a network. The specimen page (`npm run dev`, then `http://localhost:5173/specimen.html?sheet=type|color|form|controls|display|overlays`, with `&theme=dark|light|high-contrast` and `&dyslexic=1`) renders every token and kit export from the real components. The design record in `frontend-ui/docs/design/` (`tokens.json`, `components.md`, `usage.md`, `drift-baseline.md`) is generated by the script beside each file. Run each script with `--check` after a token or kit change. Rules of thumb: no literal colors/sizes/radii/durations in modules, no inline `style` except dynamic values, every icon-only button has a `label`, no emoji in chrome, cross-platform copy (`lib/platform.ts` → `isMac`, `modKey`; `lib/time.ts` → `relativeTime`).

**Layout grammar (v3.0)** — `components/shell/Sidebar.tsx` (labeled groups Plan / Do / Learn, collapses to a rail; state `loom:sidebar:collapsed`) + `components/shared/TopBar.tsx` (calendar routes: date-title button → JumpToDate, Today/chevrons, `Segmented` view switcher; every other route: page title) + page content. Pages with their own left panel (Calendar, Tasks, Focus, Courses, Settings) render `<Page bare>` with a `--panel-w` aside persisted under `loom:panel:<page>`; `B` toggles the sidebar and dispatches `loom-panel-toggle` for the page panel. Editors open as right-side sheets (`<ModalShell variant="sheet">`), not centered modals.

**Window events (v3.0)** — `loom-panel-toggle` (`detail.page?`), `loom-inbox-changed` (refresh the sidebar badge), `loom-open-inbox` (cancelable; App claims it and opens the capture panel), `loom-export-ics` (`detail.timelineId?`), `loom-focus-changed`, `loom-theme-changed`, plus the calendar ones (`loom-jump-date`, `loom-delete-selected`, `loom-snooze-selected`, `loom-event-nav`, `loom-event-edit`). Focus/Tasks localStorage: `loom:tasks:groupBy`, `loom:tasks:view`, `loom:focus:view` (list or board; list is the default), `loom:focus:activeTaskId`, `loom:focus:activeTaskNote`, `loom:focus:pinned`, `loom:focus:doneAt`, `loom:focus:sessions`, `loom:focus:pomodoro` (settings), `loom:focus:timer` (running countdown). Last-used timeline pickers: `loom:autopilot:timeline`, `loom:inbox:timeline`. The unsaved journal draft is in sessionStorage under `loom:journal:draft`.

**Visibility-aware polling (v2.4):** Polling intervals (`setInterval` callbacks that call `setState`) must early-return when `document.hidden`. Use `useIsVisibleRef()` from [hooks/usePageVisibility.ts](frontend-ui/src/src/hooks/usePageVisibility.ts). Currently applied at TodayLineFreshness (30s freshness label), PomodoroPanel (1s wall-clock display), CalendarPage (30s sync-label refresh). **Do not gate active timers** (Pomodoro countdown, recording auto-stop) — those must keep advancing in the background. SyncContext's `onFocus` handler is debounced + in-flight-guarded for the same reason: rapid tab-out/tab-in flicker used to stack pending `runAllSync` calls.

**Pages** — `HomePage`, `CalendarPage`, `TaskBoardPage`, `FocusPage`, `InboxPage`, `CoursesPage`, `JournalPage`, `SettingsPage` (+ `AccountSettingsPage`, `ConnectionsSettingsPage`, `ConnectionDetailPage` under `/settings/*`, all wrapped by `components/settings/SettingsLayout` with its own grouped nav), `SyncReviewPage`, and the full-bleed `SignInPage` / `OnboardingPage`. Pages own their left panels; the shell no longer mounts a `ContextSidebar` for them (`ContextSidebar` is still the shared collapsible panel component pages use internally).

**v2.2 routing layout:** `<App/>` mounts an outer `<Routes>` with two full-bleed routes (`/auth/sign-in`, `/onboarding`) that bypass `<Shell/>` entirely (no app drawer / no top bar). Everything else routes through `<Shell/>`. Inside Shell:
- `/calendar/sync-review` → `<SyncReviewPage/>` — sub-route of Calendar (drawer + sidebar still visible).
- `/settings/account` → `<AccountSettingsPage/>`.
- `/settings/connections` → `<ConnectionsSettingsPage/>`.
- `/settings/connections/:id` → `<ConnectionDetailPage/>`.
- `/settings#appearance|keybindings|data|lan-sync` — flat Settings with anchor scroll-to. A section's element id is `settings-<name>`, never the bare hash (`components/settings/settingsHash.ts`): an element whose id equals the hash makes the browser scroll the whole document on a fresh load and hides the top bar.

The `pathRoot` lookup in `Shell` strips sub-routes (`/calendar/sync-review` → `/calendar`) so the destination context (drawer highlight + sidebar content) stays correct.

**API client** — `api.ts` exports typed functions using a shared `req<T>()` helper. All calls go to `http://localhost:8000`. Add new API functions here using the same pattern:
```ts
export const myFn = (arg: string): Promise<MyType> =>
  req('POST', '/my-route', { arg });
```
For multipart or binary responses (backup export, journal audio), use raw `fetch()` — `req()` only handles JSON.

**State is split across six systems:**

| System | File | Purpose |
|--------|------|---------|
| AccountContext (v2.2) | `contexts/AccountContext.tsx` | `{account?, status: 'loading'|'signedIn'|'local'|'error', signIn*, signOut, refresh}`. Reads `GET /auth/me` on boot. Local mode is a first-class state, not an error |
| SyncContext (v2.2) | `contexts/SyncContext.tsx` | `{connections, statuses, reviewCount, runAll, runOne, pause, resume}`. Owns the `EventSource` on `/sync/events`; reconnects with backoff. Window-focus listener fires `/sync/run` if any connection is stale > 60s (§11 R8) |
| ModalContext | `contexts/ModalContext.tsx` | Controls which modal is open + its props |
| UndoContext | `contexts/UndoContext.tsx` | 50-step undo/redo stack |
| CalendarNavContext | `contexts/CalendarNavContext.tsx` | Active view + date; bridges TopBar ↔ FullCalendar |
| Notifications | `store/notifications.tsx` | Pub/sub store (not React context). v2.2 adds `collapseKey` aggregation: ≥3 notifications sharing a key collapse into a single summary row |

**Provider order in `App.tsx`** (outer → inner): `BrowserRouter > AccountProvider > NotificationsProvider > SyncProvider > UndoProvider > ModalProvider > CalendarNavProvider`. SyncContext consumes notifications, so it must be inside NotificationsProvider.

**Modal system** — `ModalContext` holds `{ name: ModalName; props: Record<string, unknown> }`. `ModalRoot.tsx` switches on `modal.name` and renders the component. To add a new modal:
1. Add its name to the `ModalName` union in `ModalContext.tsx`
2. Add an opener function to `ModalContextValue` and implement it in the provider
3. Register it in `ModalRoot.tsx`
4. Wrap the component in `<ModalShell>` and `<ModalFooter>` from `./ModalShell`. `ModalShell` takes `variant='dialog'|'sheet'` and `size='sm'|'md'|'lg'|'xl'` (400/520/680/880); sheets slide in from the right at `--sheet-w` and keep the same focus trap, escape stack, invoker restore and discard bar. Every modal (including the connections ones) renders through it — there is no second shell.

Current modal names: `event-editor` (sheet), `timeline-editor` (sheet), `subscribe-drawer` (sheet), `template-manager` (v3.0 — apply, create, edit and delete saved event templates), `availability`, `availability-response`, `ics-import`, `syllabus`, `weekly-review`, `study-block`, `time-block-template`, `autopilot-review`, `sync-merge`, `provider-picker`, `caldav-credentials`, `missed-events`.

**Notification system** — non-React pub/sub in `store/notifications.tsx`. Call `addNotification({ type, title, message, autoRemoveMs?, collapseKey? })` from anywhere — no hook needed. Types: `info` | `success` | `warning` | `error` | `progress`. Actionable notifications accept `actionLabel` + `actionFn`. Pass `collapseKey` (e.g. the connection's display name) to coalesce noisy sources — three or more sharing a key collapse into a single summary row. **v3.0 toasts:** `components/shell/Toaster.tsx` renders transient notifications bottom-right (rule in `isToast()`: has `autoRemoveMs`, has an undo/action, or is `success`/`error`); hover pauses the timer; the bell panel (`NotifPanel`, a `Popover` under the bell) keeps history. Ambient notifications still auto-remove.

**Undo system** — `useUndo().push({ label, undo, redo })` where both functions are `async () => void`. Trim any existing redoable future entries when pushing. Wired to Cmd+Z / Shift+Z globally. `contexts/UndoContext.tsx` keeps the stack in a ref and runs `push`, `undo` and `redo` through one queue, so each step sees the stack as it is when it runs and a fast double Ctrl+Z never runs one entry twice. The three functions keep one identity for the life of the provider. An undo or redo step that writes must also reload what it changed: the event editor wraps every entry it pushes so `onSaved()` runs after the write. A redo that creates a row gets a new id, so the matching undo must delete the live id, not the first one (`TimelineEditorModal.tsx`).

**Keyboard shortcuts** — `hooks/useShortcuts.ts` registers shell and page shortcuts on the window. A shortcut is skipped when the focused control uses its key (every key in a text field, Space on a checkbox, Enter and Space on a button, an arrow that the view switcher's own handler cancelled) or while any `[aria-modal="true"]` surface is open. `force: true` bypasses both guards (Ctrl+Z, Ctrl+K). A binding that toggles a modal surface passes `ownModalOpen` with that surface's open state (`?` for the shortcut sheet, `I` for the inbox panel), so its key closes the surface while it is the only modal open; the focus rule still applies, so the key types its character in the panel's text field. The command palette is the exception to "force runs everywhere": `App.tsx:openPalette` opens it only when no modal surface is open, so it never sits over a sheet or a confirm. Every modal surface must set `aria-modal="true"`, or page shortcuts act behind it. A page with a left panel listens for `loom-panel-toggle` and never binds `B` itself: a second binding toggles the panel twice.

**Stacked modal layers** — a sheet and a confirm opened over it are both modal. `components/ui/modalLayers.ts` holds the open layers (`pushModalLayer`, `isTopModalLayer`); only the newest one moves focus on Tab. `ModalShell` and the `confirm()` / `prompt()` dialog register there. A sheet's root carries `data-sheet`, and `Toaster.module.css` moves the toast stack beside an open sheet so a toast never covers the sheet's footer buttons.

**App destinations** — the `Destination` type is exported from `components/shell/Sidebar.tsx` (re-exported by `components/shared/index.ts`; `AppDrawer` is gone). Current destinations: `home`, `calendar`, `tasks`, `focus`, `inbox`, `courses`, `journal`, `settings`. Sub-routes (Sync Review under Calendar; Account / Connections / Connection Detail under Settings) don't change the sidebar geometry; the path-root lookup keeps the destination context unchanged, and `TopBar` has a title for every destination plus `sync-review`.

**Voice intent flow** — `App.tsx:handleMic()` records via `MediaRecorder`, calls `transcribeAudio()`, then iterates `execution_results`. Non-create intents (`move_event`, `cancel_event`, `resize_event`) that return `status: "pending_confirm"` trigger actionable notification toasts. Confirmed intents call `applyVoiceIntent()` then reload the calendar via `setReloadKey`.

**Semantic search** — toggled by `semanticEnabled` state in `App.tsx` (the sparkles `IconButton` next to the search field). When on, `TopBar`'s search routes queries to `/search/semantic`; results render in `components/topbar/SearchDropdown.tsx` under the input with similarity percentages.

**Editing one date of a repeating event (v3.0)** — a repeating event is one row, so every change to it goes through one path. `pages/CalendarPage.tsx:changeOccurrence` serves drag, resize and keyboard move: `pickScope` asks "this date or every date" through `components/calendar/useScopeDialog.tsx` (`ScopeDialog`, an `alertdialog` with Cancel / All events / This event), then a pure planner in `components/calendar/recurrenceEdit.ts` returns a list of `EventOp`s, and `components/calendar/eventOps.ts:applyOps` runs them as one undo step. "This event" adds the date to `skipped_dates` and creates a one-off copy (`detachOccurrence`). "All events" shifts the series by the same delta (`shiftSeries`), and is refused when a date would cross into another day. Delete, snooze and duplicate use the same planners (`planDelete`, `planSnooze`, `planDuplicate`). Keep new edit paths on the planners: do not `updateEvent` a repeating row from a handler. `components/calendar/occurrences.ts` turns expanded FullCalendar inputs into `Occurrence`s and feeds every count, dot and filter (`filterCounts`, `densityByDay`, `keepThisWeek`). Selection is keyed by occurrence id (`selection.ts`), so one click selects one date, not the series.

**Placeholder events** — FullCalendar renders events that are not LoomAssist rows: the `selectMirror` placeholder during a slot drag and the keyboard-move phantom. Their `extendedProps` are empty. No render hook (`eventContent`, `eventDidMount`, `eventClassNames`) may assume `extendedProps.event` exists. Read the row through `rowOf(event)` in `pages/CalendarPage.tsx`, which returns `undefined` for a placeholder; `eventContent` returns `true` for one so FullCalendar draws its plain block.

**Stable calendar options** — every prop passed to `<FullCalendar>` must keep its identity across re-renders. FullCalendar compares its option context at drag start and at drop. If an option changed in between, it treats the drop as coming from another calendar and never fires `eventDrop`, so the move is drawn but not saved. Constants live at module scope (`FC_PLUGINS`, `FC_BUTTON_HINTS`); handlers go through `hooks/useStableHandler.ts`, which returns one function for the life of the component and calls the latest closure. `pages/__tests__/calendarInteractions.test.tsx` fails when an option changes identity.

**Event elements outlive their data** — FullCalendar keeps an event's element mounted through an in-place move and a data reload, so `eventDidMount` runs once per element. Read anything that depends on an event's current title, times or timeline from FullCalendar when it is used, not at mount: `eventLabel()` in `pages/CalendarPage.tsx` writes the `aria-label` at mount and again from the stable `eventsSet` handler, and `hooks/useEventKeyNav.ts` keeps only elements in its registry and reads the row and times through `getEventById`.

**Event fields can be null** — `GET /events/` sends `null` for a string field that was never set (`skipped_dates`, `per_day_times`, `recurrence_days`, `checklist`, …), and `types.ts` declares those fields `string | null` on `Event` and `EventTemplate`. Handle null at each reader. Tests that plan a change to an event use the wire-shaped rows in `components/calendar/__tests__/fixtures.ts` (`wireStandup`, `wireSprintPlanning`).

**Date and time fields report every key** — a date field reports a value on each key press, so a typed year passes through `0002`, `0020` and `0202`, and a narrow field can report a five-digit year. In `components/modals/EventEditorModal.tsx` every field handler writes the start and end through `changeRange`, which stores both or neither and refuses a value that is not `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`. A `Date` written back into a field needs a four-digit year (`toLocalDT`). A handler for a new date or time field must hold the same shape for every value the field can report, not only the finished one. `components/modals/__tests__/editorTypedDate.test.tsx` replays the values Chrome reports, and the skill case `flow-new-event-typed-date` types them in the real app.

**Render errors** — `components/shell/ErrorBoundary.tsx` is mounted twice in `App.tsx`: around the shell's routes (`scope="page"`, reset on a path change, so the sidebar and top bar stay usable) and around the whole app (`scope="app"`). It logs through `lib/logger` and offers Reload. An error inside a modal reaches the app-level boundary.

**Shared helpers (v3.0)** — `lib/serviceError.ts:serviceError(failed, err)` turns a failed request into one sentence that says what failed and whether the local service is unreachable; use it for every user-facing request error. `components/shell/useFocusTrap.ts` is the focus trap for anything that is not a `ModalShell`. `components/shell/LocalAvatar.tsx` is the person-glyph avatar for local mode (sidebar and top bar). `Menu` (`components/ui/Menu.tsx`) paints at `--z-modal`, above sheets, so a menu opened inside a sheet is never hidden behind it.

**DragShader** — `components/calendar/DragShader.tsx` injects a `<style>` tag that tints `.fc-event-mirror` and `.fc-highlight` based on whether the dragged slot overlaps existing events (red = conflict, green = free). v2.2 adds a second mode keyed off `selectRange` for drag-to-create: overlapping selections render with a 2px `--warning` left edge.

**TodayLineFreshness** (v2.2) — `components/calendar/TodayLineFreshness.tsx` renders a small monochrome "synced 3m ago" pill in the top-right of the calendar surface. Only shown in `Day`/`Week` views and only when at least one connection has a `last_synced_at`. Refreshes every 30s. Hidden in local-only mode.

**SyncCenter** (v2.2) — `components/topbar/SyncCenter.tsx` is the popover that **replaces the static sync indicator** in the top bar's right cluster. Per-connection rows with status pill, last-synced relative time, sync-now / pause / resume buttons, and a thin animated progress bar (`progressShimmer`) — the only ambient animation v2.2 introduces. Tab-trapped; Esc + click-outside close it.

**AccountAvatar** (v2.2) — `components/topbar/AccountAvatar.tsx`, rightmost element in the top bar. Shows the person-glyph `LocalAvatar` in local mode and an initials `Avatar` on the accent tint when signed in. Click → `/settings/account`.

**SourceBadge** (v2.2) — `components/shared/SourceBadge.tsx`. Renders a single monochrome glyph + connection display name + "synced 2m ago". Mounts in two places only: (a) the bottom of `QuickPeek` (variant `inline`), (b) the metadata cluster in `EventEditorModal` (variant `editor`, with an inline link to the connection's settings page). **Never** on the event pill — the pill anatomy is sacred per the Guardrail.

**CloudSyncSection** (v3.0 Stage 2) — `components/settings/CloudSyncSection.tsx`, mounted in `SettingsPage` under `#cloud-sync` (above LAN Sync). Sign-up/confirm/unlock/lock/sync-now against the `/cloud/*` routes. Unlock is deliberately slow (~1s scrypt on-device). Locking or restarting the backend drops the keys — that's correct E2E behavior, surfaced in the section copy.

**MissedEventsModal** (Feature 7) — `components/modals/MissedEventsModal.tsx` walks events flagged via `Event.missed_at` and offers per-row reschedule via the existing `findFreeSlots` flow. Modal name is `'missed-events'`. Companion helper `lib/missedEvents.ts:getMissedButtonState` powers the EventEditor mark/unmark footer button.

**ExamClusterBanner** (Feature 3) — `components/calendar/ExamClusterBanner.tsx` surfaces the wellness warning when three or more exam-type events fall within a 5-day window. Detection lives backend-side in `services/exam_cluster.py` and arrives via existing `/schedule/analyze` warnings; classification helper is `lib/eventClassification.ts`.

**ProcrastinationToast** (Feature 2) — `components/calendar/ProcrastinationToast.tsx` renders the wellness toast for assignments due within 7 days that have no linked study/focus block. Polled from `GET /schedule/procrastination-radar` via `getProcrastinationRadar` in `api.ts`.

**TakeawayToast** (Feature 8) — `components/calendar/TakeawayToast.tsx` mounts on `CalendarPage` and prompts a two-line takeaway when a lecture event ends. Per-event dismissal state lives in `lib/takeawayDismissals.ts` (one prompt per event, no re-prompt after explicit dismiss). Submits via `POST /journal/text` with `event_id`.

**EnergyMappingWidget** (Feature 5) — `components/home/EnergyMappingWidget.tsx`, a read-only widget on `pages/HomePage.tsx`. Reads `GET /pomodoro-sessions/energy-map` and renders a hour-of-day × day-of-week heatmap of completion rate. No scheduling action.

**GradeWidget / GPA Projection** (Feature 1) — `components/home/GradeWidget.tsx` and the `lib/gradeProjection.ts:projectCourseGrade` helper. CoursesPage exposes the per-course slider; the home widget aggregates current weighted grades across courses. Reuses the existing `GET /courses/{id}/grade` route — no new endpoint.

**Sleep Window** (Feature 6) — `lib/sleepWindow.ts:checkSleepWindow` + `loadSleepWindowPrefs` (localStorage-backed, no schema change). Settings UI lives in `pages/SettingsPage.tsx`; the EventEditor and CalendarPage drag/resize hooks consume the helper to surface a soft warning notification when an event ends past the configured wind-down time.

**Keychain bridge** — `lib/keychain.ts` wraps the Tauri commands defined in `src-tauri/src/lib.rs` (`keychain_set`, `keychain_get`, `keychain_delete`) using the `keyring = "3"` crate. Slot format: `com.loomassist.{kind}` where kind is `supabase` or `connection.{uuid}`. In the Vite browser preview (no Tauri), the wrapper falls back to `sessionStorage` so flows still work end-to-end during dev.

**Year view** — custom React component at `components/calendar/YearView.tsx`. Not rendered by FullCalendar. Scroll-wheel on the root div navigates years.

**DensityHeatmap** — shared component at `components/shared/DensityHeatmap.tsx`. Used on the Home page only (`HomePage` and `EnergyMappingWidget`). The Task Board panel no longer has one.

**Calendar sidebar filters** — collapsible via chevron toggle (`filtersOpen` state). Default open. A filter and its count use one rule: `lib/eventUtils.ts:hasChecklist` decides "Has checklist" for both `buildFCEvents` and `occurrences.ts:filterCounts`.

**Calendar loads settle one list at a time** — `CalendarPage.tsx:loadAll` uses `Promise.allSettled` over events, timelines, templates and time-block templates. The grid waits on events only. A list that fails leaves the others on screen, and the panel says which one is missing in `serviceError` words ("Timelines did not load. …"). "No timelines yet." shows only when timelines loaded and are empty.

**Scroll-wheel navigation** — `CalendarPage.tsx`: Ctrl/Cmd+scroll zooms granularity; plain scroll on `dayGridMonth`/`listWeek` navigates periods. Time-grid views let native scrolling pass through.

**Pomodoro ↔ Tray** — `components/focus/PomodoroPanel.tsx` emits a Tauri event `pomodoro-state-change` on phase transitions via a dynamic `import('@tauri-apps/api/event')` wrapped in try/catch (so the browser preview keeps working); the Rust tray listener updates the menu item label. Session state lives in `components/focus/focusStore.ts` (localStorage ledger that also feeds the Home "Focus this week" tile). The countdown itself lives in `components/focus/pomodoroTimer.ts`, a module-level store (`getTimer`, `useTimer`, `toggleTimer`, `resetTimer`, `switchTimerMode`, `secondsLeft`) persisted under `loom:focus:timer` as an end timestamp, so the timer keeps running when the Focus page unmounts and survives a reload. `PomodoroPanel` only renders it.

**Tauri commands (v2.2)** — `src-tauri/src/lib.rs` registers three new commands via the `keyring` crate:
- `keychain_set(slot, value)` / `keychain_get(slot)` / `keychain_delete(slot)` — all scoped to service `com.loomassist` so iCloud / Google tokens live alongside other LoomAssist secrets and survive backend restarts. The `keyring` crate is built with the `windows-native`, `apple-native` and `sync-secret-service` features (v3.0) so it is a real store on every OS, and `services/sync/keychain_bridge.py` reads the same slots through the Python `keyring` package. Other v3.0 Tauri changes: `speak_briefing` uses PowerShell SAPI on Windows / `say` on macOS / `spd-say` or `espeak` on Linux; panic logs go to Tauri's `app_log_dir()`; the tray parses naive event times as local; `productName` / window title are "LoomAssist" (1280×820, min 960×640).

**Timestamps are naive local ISO.** Every `start_time` / `end_time` written by the frontend is `YYYY-MM-DDTHH:mm:ss` in the machine's local zone (no `Z`, no offset) — the same shape as the seed data, ICS import and the tray/iOS clients. `services/scheduling/conflicts.py:parse_local()` tolerates offset-aware input by converting it to local naive; new comparisons should go through it rather than raw `datetime.fromisoformat`.

## iOS App (v3.0 Stage 3 — read + light edits + voice)

**Layout** — `ios-app/` holds a thin SwiftUI app target (`LoomAssist/`, iOS 26, iPhone-only) and a local Swift package **LoomKit** (`LoomKit/`) with all non-UI logic. The pbxproj is hand-written (objectVersion 77, filesystem-synchronized groups) — new source files need NO pbxproj edits; new dependencies go in `LoomKit/Package.swift` only. No code is shared with the desktop; the wire protocol is the contract.

**LoomKit modules** (each mirrors a desktop counterpart — behavior divergence is a bug):
- `Store/` — GRDB 7. `AppDatabase` (migrations) + records `LoomCalendar`/`LoomEvent`/`LoomTask`/`CloudSyncState`/`CloudSyncConfig`. **Column names are byte-identical to the desktop schema (snake_case)**; Swift properties are camelCase via GRDB's column strategies. No FK constraints (desktop SQLite doesn't enforce them; the sync engine is the integrity layer). `LocalEdits` is the write path — every mutation stamps `last_modified`, which is what queues a row for push; deletes are tombstones.
- `Vault/` — scrypt via libsodium's `crypto_pwhash_scryptsalsa208sha256_ll` (CryptoKit has no scrypt) + CryptoKit AES-256-GCM. GCM tag is APPENDED to ciphertext (Python `cryptography` layout). Wire format of `wrapped_dek`: `nonce(12) || ciphertext+tag`. Interop proven by `Tests/LoomKitTests/Fixtures/vault_vectors.json`, generated from the desktop's vault.py.
- `Auth/` — `CloudAuth`, Amplify Swift (Auth category only), USER_SRP_AUTH against the Stage 2 Cognito pool; tokens persist in the device Keychain with transparent refresh.
- `Sync/` — `CloudAPIClient` (URLSession, 8 endpoints) + `SyncEngine`, a semantic port of `services/cloudsync/engine.py` (schema_version 2): push order calendar→event→task, pass-0 record_id assignment, `__ref` defer-and-retry, kept_local LWW guard, 409→refetch→LWW→retry-once, orphan tombstones. GRDB access goes through synchronous helper methods — in async contexts the compiler picks DatabaseWriter's @Sendable async overloads, which break the engine's mutable bookkeeping.
- `Calendar/` — `EventExpander`, port of eventUtils.ts:toFCEvents (recurrence days 0=Sun…6=Sat, skipped_dates, per_day_times, prep blocks, +1-year cap). Note: live `per_day_times` values are `{"start","end"}` objects keyed by day number (the array shape documented elsewhere is legacy; the expander tolerates both).
- `Voice/` — `WhisperTranscriber` (WhisperKit base.en, ~150 MB model downloads on first use) + `VoiceEventParser`: FoundationModels guided generation when Apple Intelligence is available (the prompt embeds a weekday→date lookup table — small models misresolve bare weekday names), falling back to NSDataDetector. All on-device.

**App target** — `DesignTokens.swift` + UI per `~/Downloads/design_handoff_ios_swiftui/README.md` (warm-linen/espresso dynamic tokens, sacred EventPill anatomy, borders-not-shadows). Known handoff gaps: the icon sprite in the package only has social glyphs, so SF Symbols are used with `// FLAGGED:` comments; Inter/JetBrains Mono TTFs not yet bundled (SF fallbacks, flagged). DEBUG env presets for screenshot/verification harnesses: `LOOM_SEED_DEMO`, `LOOM_START_MODE`, `LOOM_START_TAB`, `LOOM_OPEN_EDITOR`, plus the live-probe vars.

**Not yet built (deliberate Stage 3 scope cuts, for the §7 checkpoint):** user-facing sign-in/vault-unlock/sync UI (the engine is complete and live-verified via probes, but the app has no Settings surface to enter credentials yet); recurring-event time edits (title-only); Home/Focus/More tabs; iPad layouts (Stage 6).

**Simulator env quirk:** if simulators look installed but xcodebuild/actool/simctl report no runtimes, the runtime disk image isn't mounted — `xcrun simctl runtime scan-and-mount`, and pin SDK↔runtime with `xcrun simctl runtime match set iphoneos26.5 23F77` (Apple shipped runtime 23F77 against SDK build 23F73).

## Event Expansion (Non-Obvious)

Recurring events are **stored as a single DB row** but expanded client-side by `lib/eventUtils.ts:toFCEvents()`:
- Iterates cursor from `start_time` to `recurrence_end` (falls back to +1 year)
- Checks `recurrence_days` (comma-sep 0–6) for weekday inclusion
- Applies per-day times from `per_day_times` JSON
- Skips dates in `skipped_dates`
- Each occurrence gets id `"${event.id}_${dateStr}"` and carries `instanceDate` in `extendedProps`

The full `Event` object lives at `info.event.extendedProps.event` inside FullCalendar's `eventContent` renderer.

## CSS Conventions

- CSS Modules per component. The global classes in `styles/primitives.css` (`loom-btn-*`, `loom-field`, `loom-card`, …) mirror the kit, and only three uses remain, in two files. Prefer the `components/ui` primitives.
- Design tokens in `styles/tokens.css`: surfaces `--bg-app`, `--bg-main`, `--bg-panel`, `--bg-elevated`, `--bg-subtle`, `--bg-inset`, `--bg-hover`, `--bg-active`; borders `--border`, `--border-strong`, `--border-control`; text `--text-main`, `--text-muted`, `--text-dim`, `--text-on-accent`; accent `--accent` (bottle green: `#8DB59B` dark, `#1F5C46` light, `#A6E3BE` high contrast), `--accent-text`, `--accent-soft`, `--switch-on`; semantic `--success`, `--warning`, `--error`, `--info`. Type `--text-2xs` 11px to `--text-display` 60px, base `--text-base` 14px; control heights `--control-h-sm|md|lg` (28, 32, 40px) and `--row-h` (34px); radius `--radius-xs` 4px to `--radius-xl` 12px. `frontend-ui/DESIGN.md` lists every token with its value in each theme.
- Dark mode is default; light mode toggled via `body.light-mode` class + localStorage `loom-theme`. High contrast is `body.high-contrast`, stored under the same key with the value `high-contrast`, and `body.font-dyslexic` (localStorage `loom_font_dyslexic`) moves the sans, display and reading roles to OpenDyslexic

## Backend Test Setup Pattern

Because `main.py` calls `run_migrations()` and instantiates `WhisperModel` at module level, tests must patch the DB engine and stub heavy imports **before** importing `main`:

```python
import sys
from unittest.mock import MagicMock
from sqlmodel import create_engine, Session, SQLModel
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker

import database.database as _db
_TEST_ENGINE = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
_db.engine = _TEST_ENGINE
_db.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_TEST_ENGINE)

sys.modules.setdefault("faster_whisper", MagicMock())
sys.modules["faster_whisper"].WhisperModel = MagicMock(return_value=MagicMock())
sys.modules.setdefault("ollama", MagicMock())
sys.modules.setdefault("pypdf", MagicMock())
sys.modules["pypdf"].PdfReader = MagicMock()
sys.modules.setdefault("sentence_transformers", MagicMock())
sys.modules.setdefault("zeroconf", MagicMock())

from main import app, get_db
from fastapi.testclient import TestClient

app.dependency_overrides[get_db] = lambda: (yield Session(_TEST_ENGINE))
client = TestClient(app)
```

Always use `@pytest.fixture(autouse=True)` to call `SQLModel.metadata.create_all` / `drop_all` around each test. See `tests/test_duration.py` for the full reference implementation.

**Run each test file in isolation** — never `pytest tests/` together:
```bash
cd backend-api && pytest tests/test_journal.py -v
cd backend-api && pytest tests/test_backup.py -v
cd backend-api && pytest tests/test_sync.py -v        # LAN sync (Phase 14)
cd backend-api && pytest tests/test_auth.py -v        # v2.2 cloud identity
cd backend-api && pytest tests/test_dedup.py -v       # v2.2 fuzzy matcher
cd backend-api && pytest tests/test_ics_normalize.py -v # v2.2 iCal roundtrip
cd backend-api && pytest tests/test_connections.py -v # v2.2 connection CRUD + non-destructive disconnect
cd backend-api && pytest tests/test_sync_review.py -v # v2.2 review item lifecycle
cd backend-api && pytest tests/test_cloud_sync.py -v  # v3.0 Stage 2 engine (no main import — needs no stubs)
```

**v3.0 Stage 2 verification scripts** (live, need AWS env from `backend-api/.env`):
- `infra/lambda/sync_api/test_handler.py` — Lambda unit tests vs mocked DynamoDB (moto)
- `infra/smoke_test.py` — 12 checks against the deployed API with real vault crypto
- `infra/two_clone_test.py` — the Stage 2 exit gate: two local DBs converge via AWS (create/edit/conflict/delete/task)

**v3.0 Stage 3 verification** (live):
- `infra/three_clone_test.py` — the Stage 3 exit gate: desktop ↔ AWS ↔ iOS bidirectional convergence + tombstone hygiene. Desktop phases run there; iOS phases run the app's `LiveSyncProbe` in the simulator (orchestration commands in the script docstring).
- In-app live probes (DEBUG builds, env-gated, print `RESULT: PASS|FAIL` and exit): `LOOM_LIVE_AUTH=1` (Cognito SRP), `LOOM_LIVE_SYNC=1` (vault unlock + sync round-trip), `LOOM_LIVE_VOICE=1` (WhisperKit + intent parse). Launch via `SIMCTL_CHILD_<VAR>=1 xcrun simctl launch --console booted com.loomassist.ios`. These live in the app target because Amplify's keychain store needs an app identity — bare `swift test`/xctest runners can't exercise them.

**v2.2 test setup additions** — when the test stubs heavy modules, also stub `caldav` so importing `services/sync/caldav.py` doesn't pull the real library:

```python
sys.modules.setdefault("caldav", MagicMock())
```

The dedup tests (`test_dedup.py`) need the real `rapidfuzz` package because the matcher's pure-function fallback uses simple Jaccard which doesn't match `token_set_ratio`'s output. Install via `pip install rapidfuzz`.
