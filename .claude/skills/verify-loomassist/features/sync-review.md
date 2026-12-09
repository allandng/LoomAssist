# Sync review

The queue at /calendar/sync-review where incoming duplicates and conflicts from cloud connections wait for a decision: approve as new, merge, replace local, or reject (and remember).

## Sub-features

- Replace local and Reject and remember ask first, from the buttons and from the l and Shift+R keys (`SR1`).
- A failed load shows an alert with Retry and no empty state beside it (`SR2`).
- The merge dialog's own Replace local is in sheets.md as MO3.

## How to get to it (user POV)

- The review count in the sync center, or /calendar/sync-review. The page is a sub-route of Calendar.

## Driving it with verify-loomassist

- case `sync-review` mocks one item (`rv-verify`) and its POST routes, presses each destructive control and expects a confirm with no POST.
- case `sync-merge` opens the merge dialog on the same mock.
- case `sync-review-error` answers 500. case `sync-review-empty` answers an empty list.

## Gotchas

- A fresh temp database has no connections, so the queue only has items through mocks.
- Every POST under `/sync/review/rv-verify/` is mocked, so a missing confirm shows up as a counted request, not a database change.
