# search_events

Finds occurrences whose title, description or location contains the query, ignoring case, from 30 days ago to a year ahead unless start or end is given. Read only. API call: `GET /events/`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `search_events.found` | happy path | `standup` over the week after | five Team Standup rows |
| `search_events.matches-location` | happy path | `riverside park` | Evening Run, matched on its location |
| `search_events.none` | not found | a query nothing has | no error, "No events match", an empty list |
| `search_events.empty` | text | three spaces | a tool error asking for a word |
| `search_events.injection` | injection | `' OR 1=1 --` | no error and no rows: the query is plain text |
| `search_events.null` | type | `query: null` | a tool error |

## Read-back

None needed. It changes nothing. Setup uses it to save the Team Standup, Sprint Planning and Sprint 9 Kickoff ids.

## Gotchas

- Rows that create data put the run token in titles, so a search for the token finds only this run's records.
