import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import styles from './journal.module.css';
import { Button, Card, CardBody, CardFooter, CardHeader, Field, Icon, Icons, ProgressRing, Spinner, Textarea } from '../ui';
import { createJournalEntry, createJournalText, updateJournalEntry } from '../../api';
import type { JournalEntry } from '../../types';
import { isMac, modLabel } from '../../lib/platform';
import { serviceError } from '../../lib/serviceError';
import { MoodPicker } from './MoodPicker';
import { journalDraft, type Take } from './journalDraft';

interface Props {
  onSaved: (entry: JournalEntry) => void;
  saveAudio?: boolean;
}

export const RECORD_BUTTON_ID = 'journal-record-button';
const MAX_SECONDS = 60;
/** The backend keeps the first 600 characters of a text entry. */
const MAX_CHARS = 600;
const SAVE_KBD = modLabel({ key: 'Enter', meta: true });

function statusLine(recording: boolean, secondsLeft: number, take: Take | null): string {
  if (recording) return `Recording · ${secondsLeft}s left`;
  switch (take?.status) {
    case 'transcribing': return 'Transcribing on this device';
    case 'transcribed': return take.heardNothing ? 'No speech was detected' : 'Transcript added below';
    case 'failed': return 'Recording kept';
    default: return 'Record up to 60 seconds';
  }
}

function hintLine(recording: boolean, take: Take | null, saveAudio: boolean): string {
  if (recording) return 'Tap the button again to stop early.';
  switch (take?.status) {
    case 'transcribing': return 'The words appear in the text box when it is done.';
    case 'transcribed': return take.heardNothing ? 'Record again, or write it down below.' : 'Review and edit the text, then save.';
    case 'failed': return 'It stays here until you save or discard the entry.';
    default: return saveAudio ? 'The audio file is kept with the entry.' : 'Only the text is kept; audio is discarded.';
  }
}

/**
 * Voice + text capture. A recording (up to 60 s) is transcribed on this
 * device and its words land in the text box, so nothing is saved until the
 * user reviews the text and presses Save. A failed transcription keeps the
 * recording for Retry.
 */
export function JournalRecorder({ onSaved, saveAudio = false }: Props) {
  const { text, mood, take } = useSyncExternalStore(journalDraft.subscribe, journalDraft.get);
  const [recording, setRecording] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      // Leaving mid-recording stops it; onstop hands the take to the draft store.
      const r = recorderRef.current;
      if (r && r.state !== 'inactive') r.stop();
    };
  }, []);

  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (alive.current) {
          setRecording(false);
          setSecondsLeft(MAX_SECONDS);
          if (blob.size === 0) setError('Nothing was recorded.');
        }
        if (blob.size > 0) journalDraft.transcribe(blob);
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      setSecondsLeft(MAX_SECONDS);
      // An active timer: it keeps counting while the window is hidden.
      timerRef.current = window.setInterval(() => {
        setSecondsLeft(prev => {
          if (prev <= 1) { recorder.stop(); return 0; }
          return prev - 1;
        });
      }, 1000);
    } catch {
      setError('Microphone unavailable. Check the app’s microphone permission.');
    }
  }

  const value = text.trim();
  const tooLong = value.length > MAX_CHARS;
  const transcribing = take?.status === 'transcribing';
  const canSave = !!value && !tooLong && !recording && !transcribing && !saving;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      if (take && saveAudio) {
        const created = await createJournalEntry(take.blob, undefined, mood, true);
        let saved = created;
        if (created.transcript.trim() !== value) {
          try {
            saved = await updateJournalEntry(created.id, { transcript: value });
          } catch (err) {
            journalDraft.dropTake();
            onSaved(created);
            setError(serviceError('Saved the recording with its first transcript, but not your edited text.', err));
            return;
          }
        }
        journalDraft.clear();
        onSaved(saved);
      } else {
        const saved = await createJournalText(value, { mood });
        journalDraft.clear();
        onSaved(saved);
      }
    } catch (err) {
      setError(serviceError('Could not save the entry.', err));
    } finally {
      if (alive.current) setSaving(false);
    }
  }

  const elapsed = recording ? (MAX_SECONDS - secondsLeft) / MAX_SECONDS : 0;

  return (
    <Card as="section" aria-label="New reflection">
      <CardHeader
        title="New reflection"
        description="Pick a mood, then talk it through or write it down."
      />
      <CardBody className={styles.recorderBody}>
        <MoodPicker value={mood} onChange={journalDraft.setMood} disabled={recording || transcribing} />

        <div className={styles.recordRow}>
          <ProgressRing
            value={elapsed}
            size={104}
            stroke={6}
            color={recording ? 'var(--error)' : 'var(--accent)'}
            aria-label="Recording progress"
          >
            <button
              id={RECORD_BUTTON_ID}
              type="button"
              className={[styles.recordBtn, recording ? styles.recordBtnActive : ''].join(' ')}
              onClick={toggleRecording}
              disabled={transcribing || saving}
              aria-label={recording ? 'Stop recording' : 'Start recording'}
              aria-pressed={recording}
            >
              {transcribing ? <Spinner size={22} /> : <Icon d={recording ? Icons.stop : Icons.mic} size={24} fill={recording ? 'currentColor' : 'none'} />}
            </button>
          </ProgressRing>
          <div className={styles.recordText}>
            <div className={styles.recordStatus} aria-live="polite">{statusLine(recording, secondsLeft, take)}</div>
            <div className={styles.recordHint}>{hintLine(recording, take, saveAudio)}</div>
          </div>
        </div>

        {take?.status === 'failed' && (
          <div className={styles.errorRow}>
            <p className={styles.errorText} role="alert"><Icon d={Icons.alertCircle} size={14} />{take.error}</p>
            <Button size="sm" variant="subtle" icon={Icons.refresh} onClick={() => journalDraft.transcribe(take.blob)}>Retry</Button>
          </div>
        )}

        <Field label="Reflection" htmlFor="journal-text" error={tooLong ? `Shorten it to ${MAX_CHARS} characters to save.` : undefined}>
          <Textarea
            id="journal-text"
            rows={3}
            placeholder="What went well? What got in the way?"
            value={text}
            invalid={tooLong}
            onChange={e => journalDraft.setText(e.target.value)}
            disabled={recording || transcribing}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}
          />
        </Field>

        {error && (
          <p className={styles.errorText} role="alert"><Icon d={Icons.alertCircle} size={14} />{error}</p>
        )}
      </CardBody>
      <CardFooter className={styles.recorderFooter}>
        <span className={[styles.footerHint, tooLong ? styles.footerHintOver : ''].join(' ')}>{value.length}/{MAX_CHARS}</span>
        <div className={styles.footerActions}>
          {(take || text) && (
            <Button variant="ghost" onClick={() => { journalDraft.clear(); setError(null); }} disabled={recording || saving}>
              Discard
            </Button>
          )}
          <Button
            variant="primary"
            icon={Icons.check}
            loading={saving}
            disabled={!canSave && !saving}
            onClick={save}
            kbd={SAVE_KBD}
            aria-keyshortcuts={isMac ? 'Meta+Enter' : 'Control+Enter'}
          >
            Save entry
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
