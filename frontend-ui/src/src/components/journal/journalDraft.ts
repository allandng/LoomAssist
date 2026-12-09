import { transcribeJournal } from '../../api';
import { serviceError } from '../inbox/serviceError';
import type { Mood } from './moods';

/** A recording that is not saved yet. It stays until the entry is saved or discarded. */
export type Take =
  | { status: 'transcribing'; blob: Blob }
  | { status: 'transcribed'; blob: Blob; heardNothing: boolean }
  | { status: 'failed'; blob: Blob; error: string };

export interface JournalDraft {
  text: string;
  mood: Mood | null;
  take: Take | null;
}

const EMPTY: JournalDraft = { text: '', mood: null, take: null };

let draft: JournalDraft = EMPTY;
const listeners = new Set<() => void>();

function update(patch: Partial<JournalDraft>) {
  draft = { ...draft, ...patch };
  listeners.forEach(l => l());
}

/**
 * The unsaved reflection: text, mood and the last recording. Module state, so
 * a transcription that finishes after the recorder unmounts still lands here.
 */
export const journalDraft = {
  get: (): JournalDraft => draft,

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },

  setText(text: string) { update({ text }); },
  setMood(mood: Mood | null) { update({ mood }); },

  /** Transcribe a recording and append the words to the text for review. A newer take replaces this one. */
  async transcribe(blob: Blob): Promise<void> {
    update({ take: { status: 'transcribing', blob } });
    try {
      const { text } = await transcribeJournal(blob);
      if (draft.take?.blob !== blob) return;
      const heard = text.trim();
      update({
        text: heard ? [draft.text.trim(), heard].filter(Boolean).join(' ') : draft.text,
        take: { status: 'transcribed', blob, heardNothing: !heard },
      });
    } catch (err) {
      if (draft.take?.blob !== blob) return;
      update({ take: { status: 'failed', blob, error: serviceError('Could not transcribe the recording.', err) } });
    }
  },

  /** Forget the recording but keep the text. */
  dropTake() { update({ take: null }); },

  clear() { update(EMPTY); },
};
