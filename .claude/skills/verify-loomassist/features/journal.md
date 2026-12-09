# Journal

The journal at /journal: a voice or typed reflection with a mood, a mood timeline, and the list of entries.

## Sub-features

- A recording is transcribed into the text box for review and saved only on Save entry. A failed transcription shows an alert with Retry (`JO1`).
- The mic icon is centred in the record button (`JO2`).
- The Save entry label meets contrast (`JO3`).
- Entry times and the N/600 counter use the muted text color (`JO4`).
- The Mood and Entries headings are sentence case (`JO5`).

## How to get to it (user POV)

- Sidebar Journal, or /journal. Start recording, speak, Stop recording, then Save entry. Or type in the text box.

## Driving it with verify-loomassist

- case `journal` for layout, contrast and colors.
- case `flow-journal-voice` records 2.5 seconds from Chrome's fake microphone, with `/journal/transcribe` mocked.
- case `flow-journal-voice-fails` fails both transcription routes.

## Gotchas

- Chrome runs with a fake microphone (a tone), so real Whisper would hear no speech. The flows mock the transcription.
- The flows also mock `POST /journal`, so a build that still saves on stop never writes to the temp database.
