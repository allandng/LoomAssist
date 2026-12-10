# Sheets and modals

Every editor and dialog that opens over a page: the event editor and timeline editor sheets, the template manager, availability, import, syllabus scan, time-block template, missed events, the draft week (autopilot) review and the sync merge dialog.

## Sub-features

- The sheet footer sits outside the scrolling body, on screen without scrolling. In a short sheet it sits at the bottom (`MO1`).
- The start time input is wide enough for AM and PM, and every date and time field shows its whole value (`MO2`, `X9`).
- Replace local in the merge dialog asks first (`MO3`).
- Per-day times are reachable in the editor (`MO4`).
- A failed delete from the editor says so (`MO5`).
- Undo and redo of a quick create both work (`MO6`).
- A template's Edit opens a form that renames it. The new name is saved, survives a reload and leaves the rest of the template alone (`MO7`).
- After a link is sent, the availability hint does not promise the link stays open (`MO8`).
- Escape on a dirty timeline sheet asks before discarding (`MO9`).
- A failed slot lookup is not reported as no free slot (`MO10`).
- An empty draft week offers an action (`MO11`) and the draft lets you pick the timeline (`MO12`).
- The editor reached from an occurrence shows that occurrence's date and says it edits the series (`MO21`).
- A date typed into the editor key by key keeps End time, and Create event saves that date with the typed times (`MO22`).

## How to get to it (user POV)

- n on the calendar opens New event. A double click on an event opens Edit event.
- The calendar panel holds New timeline, Manage event templates and a New template menu (New time-block template, Save this week as a template). Its footer is one Import and share menu: Import an .ics file, Scan a syllabus, Share availability.
- Review N missed appears on the calendar when events are flagged missed.
- Plan week on the Tasks page opens the draft week review.
- Merge on a sync review item opens the merge dialog.

## Driving it with verify-loomassist

- case `sheet-event-new` and case `sheet-event-existing` (layout sizes) for footer, inputs and the occurrence subtitle.
- case `sheet-event-delete-fails` fails `DELETE /events/{id}`.
- case `modal-templates` opens Edit on the seeded Gym Session template, reads its Name field and cancels. case `flow-template-rename` renames it, checks the list, the API and a reload, then puts the seeded name back.
- case `sheet-timeline`, case `modals-panel` (import and syllabus through the Import and share menu, a time-block template through the New template menu).
- case `modal-availability` opens Share availability from the Import and share menu, picks the first open date, mocks `POST /availability` and the status poll, then reads the hint.
- case `modal-missed` mocks `/events/missed` and fails find-free.
- case `modal-draft-week` and case `modal-draft-week-empty` (mocked empty autopilot).
- case `sync-merge` mocks one review item and watches for a POST.
- case `flow-undo-redo` for the undo and redo keys.
- case `flow-new-event-typed-date` types the date, start and end with the keyboard, creates the event, reads it back from the API and deletes it there.

## Gotchas

- case `sheet-event-existing` and case `sheet-event-delete-fails` close the calendar dock's warnings before the double click, as in calendar.md.
- Escape first blurs a text field. The second Escape reaches the sheet, so checks press it twice.
- The discard prompt is an alertdialog named "Discard changes?". Every confirm() is an alertdialog under body.
- Every dialog's accessible name is its title, from ModalShell.
- Chrome draws a date or time field's value in a shadow tree that page scripts cannot read, and the field's scrollWidth stays equal to its width when AM is cut. `notClipped` reads those boxes over CDP instead.
- The template manager has no Rename button. Edit template <name> opens an inline form with Name, Event title, Length and Timeline.
- The availability dialog polls every 10 seconds. Its mock answers `pending`.
- A click on a date or time field focuses the part under the pointer, which is the year or AM/PM in a narrow field. ArrowLeft twice reaches the first part. A date field reports a value on every key, so 12112026 passes through years 0002, 0020 and 0202.
