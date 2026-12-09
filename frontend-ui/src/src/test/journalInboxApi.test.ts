// JO1 records, previews the transcript, then saves: it needs a transcribe call
// that writes nothing, and a way to edit the entry afterwards (PUT). IN1 needs
// to know whether a proposal came from the model or the first-free fallback.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { ApiError, proposeInboxItem, transcribeJournal, updateJournalEntry } from '../api';

interface Call { url: string; init?: RequestInit }

function stubFetch(status: number, body: unknown) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }));
  return calls;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('transcribeJournal', () => {
  it('posts the recording as multipart `audio` and returns the text and duration', async () => {
    const calls = stubFetch(200, { text: 'Good day overall.', duration_seconds: 4.2 });
    const take = new Blob([new Uint8Array(32)], { type: 'audio/webm' });

    const result = await transcribeJournal(take);

    expect(result).toEqual({ text: 'Good day overall.', duration_seconds: 4.2 });
    expect(calls[0].url).toBe('http://localhost:8000/journal/transcribe');
    expect(calls[0].init?.method).toBe('POST');
    const sent = (calls[0].init?.body as FormData).get('audio');
    expect(sent).toBeInstanceOf(Blob);
    expect((sent as Blob).size).toBe(32);
  });

  it('rejects with the backend code so the caller can keep the take', async () => {
    stubFetch(400, { detail: { error: { code: 'empty_audio' } } });
    const err = await transcribeJournal(new Blob([])).catch(e => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: 'empty_audio' });
  });
});

describe('updateJournalEntry', () => {
  it('PUTs only the patched fields and returns the saved entry', async () => {
    const saved = { id: 12, date: '2026-12-09', transcript: 'Edited.', audio_path: null, mood: null, created_at: '2026-12-09T20:00:00', event_id: null };
    const calls = stubFetch(200, saved);

    const entry = await updateJournalEntry(12, { transcript: 'Edited.', mood: null });

    expect(entry).toEqual(saved);
    expect(calls[0].url).toBe('http://localhost:8000/journal/12');
    expect(calls[0].init?.method).toBe('PUT');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ transcript: 'Edited.', mood: null });
  });
});

describe('proposeInboxItem', () => {
  it('exposes where the proposal came from', async () => {
    stubFetch(200, { proposed_start: '2026-12-10T09:00:00', proposed_duration: 30, rationale: 'First free slot', source: 'fallback' });
    const proposal = await proposeInboxItem(3);
    const source: 'ai' | 'fallback' | undefined = proposal.source;
    expect(source).toBe('fallback');
  });
});
