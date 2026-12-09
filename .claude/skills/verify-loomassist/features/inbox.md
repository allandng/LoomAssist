# Inbox

Quick capture and triage: the capture panel opened with i from anywhere, and the Inbox page at /inbox with Open, Scheduled and Archived filters, Propose time, Schedule, Adjust and Archive.

## Sub-features

- A proposal from the fallback finder says First free slot, whatever its rationale text (`IN1`).
- The target timeline shows as a menu before Schedule (`IN2`).
- Adjust, then create in the editor, makes one event and moves the item out of Open (`IN3`).
- Propose time and Schedule are not filled primary buttons on every row (`IN4`).

## How to get to it (user POV)

- Press i, type, Enter. The item lands in the inbox.
- Sidebar Inbox, or /inbox. Propose time on a row, then Schedule or Adjust.

## Driving it with verify-loomassist

- case `inbox` mocks the propose call with source fallback and a rationale that is not "First free slot".
- case `flow-inbox` captures through the panel, opens /inbox, proposes (mocked), adjusts and creates the event.

## Gotchas

- The API lists items newest first, so the newly captured item is the first row.
- The propose call needs Ollama. Both cases mock it, so no model is needed.
- The flow leaves its item and event in the temp database.
