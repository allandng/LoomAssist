import { transcribeJournal } from '../../api';
import { serviceError } from '../../lib/serviceError';
import type { Mood } from './moods';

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
const STORAGE_KEY = 'loom:journal:draft';
const MOODS: readonly Mood[] = ['great', 'ok', 'rough'];

function restore(): JournalDraft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as { text?: unknown; mood?: unknown } | null;
    if (!saved) return EMPTY;
    return {
      text: typeof saved.text === 'string' ? saved.text : '',
      mood: MOODS.includes(saved.mood as Mood) ? saved.mood as Mood : null,
      take: null,
    };
  } catch {
    return EMPTY;
  }
}

function persist({ text, mood }: JournalDraft) {
  try {
    if (!text && !mood) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ text, mood }));
  } catch { /* storage unavailable */ }
}

let draft: JournalDraft = restore();
const listeners = new Set<() => void>();

function update(patch: Partial<JournalDraft>) {
  draft = { ...draft, ...patch };
  if ('text' in patch || 'mood' in patch) persist(draft);
  listeners.forEach(l => l());
}

export const journalDraft = {
  get: (): JournalDraft => draft,

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },

  setText(text: string) { update({ text }); },
  setMood(mood: Mood | null) { update({ mood }); },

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

  dropTake() { update({ take: null }); },

  clear() { update(EMPTY); },
};
