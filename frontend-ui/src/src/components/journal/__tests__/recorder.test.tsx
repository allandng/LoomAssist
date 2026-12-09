import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { JournalRecorder } from '../JournalRecorder';
import { journalDraft } from '../journalDraft';
import type { JournalEntry } from '../../../types';

vi.mock('../../../api', () => ({
  transcribeJournal: vi.fn(),
  createJournalText: vi.fn(),
  createJournalEntry: vi.fn(),
  updateJournalEntry: vi.fn(),
}));
import { createJournalEntry, createJournalText, transcribeJournal, updateJournalEntry } from '../../../api';

/** A MediaRecorder that yields one chunk when stopped. */
class FakeRecorder {
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  readonly stream: MediaStream;
  constructor(stream: MediaStream) { this.stream = stream; }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['take'], { type: 'audio/webm' }) });
    this.onstop?.();
  }
}

function entry(overrides: Partial<JournalEntry> = {}): JournalEntry {
  return { id: 9, date: '2026-12-09', transcript: 'saved', audio_path: null, mood: null, created_at: '2026-12-09T09:00:00', event_id: null, ...overrides };
}

async function recordOnce() {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start recording' })); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Stop recording' })); });
}

const textbox = () => screen.getByRole('textbox', { name: 'Reflection' }) as HTMLTextAreaElement;

beforeEach(() => {
  vi.mocked(transcribeJournal).mockReset();
  vi.mocked(createJournalText).mockReset();
  vi.mocked(createJournalEntry).mockReset();
  vi.mocked(updateJournalEntry).mockReset();
  sessionStorage.clear();
  journalDraft.clear();
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop() {} }] })) },
  });
});

describe('JournalRecorder', () => {
  it('puts the transcript in the text box for review and saves nothing on stop', async () => {
    vi.mocked(transcribeJournal).mockResolvedValue({ text: 'Shipped the parser', duration_seconds: 4 });
    const onSaved = vi.fn();
    render(<JournalRecorder onSaved={onSaved} />);
    await recordOnce();
    await waitFor(() => expect(textbox().value).toBe('Shipped the parser'));
    expect(createJournalEntry).not.toHaveBeenCalled();
    expect(createJournalText).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('saves the reviewed text with Save entry', async () => {
    vi.mocked(transcribeJournal).mockResolvedValue({ text: 'Shipped the parser', duration_seconds: 4 });
    vi.mocked(createJournalText).mockResolvedValue(entry({ transcript: 'Shipped the parser, finally' }));
    const onSaved = vi.fn();
    render(<JournalRecorder onSaved={onSaved} />);
    await recordOnce();
    await waitFor(() => expect(textbox().value).toBe('Shipped the parser'));
    fireEvent.change(textbox(), { target: { value: 'Shipped the parser, finally' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save entry' })); });
    expect(createJournalText).toHaveBeenCalledWith('Shipped the parser, finally', { mood: null });
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }));
    expect(textbox().value).toBe('');
  });

  it('keeps the recording when transcription fails and transcribes it again on Retry', async () => {
    vi.mocked(transcribeJournal)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ text: 'Second try', duration_seconds: 2 });
    render(<JournalRecorder onSaved={() => {}} />);
    await recordOnce();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not transcribe/);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })); });
    await waitFor(() => expect(textbox().value).toBe('Second try'));
    const [first, second] = vi.mocked(transcribeJournal).mock.calls;
    expect(second[0]).toBe(first[0]);
  });

  it('with Save audio on, saves the recording and then the edited text', async () => {
    vi.mocked(transcribeJournal).mockResolvedValue({ text: 'raw words', duration_seconds: 3 });
    vi.mocked(createJournalEntry).mockResolvedValue(entry({ transcript: 'raw words', audio_path: 'a.webm' }));
    vi.mocked(updateJournalEntry).mockResolvedValue(entry({ transcript: 'edited words', audio_path: 'a.webm' }));
    const onSaved = vi.fn();
    render(<JournalRecorder onSaved={onSaved} saveAudio />);
    await recordOnce();
    await waitFor(() => expect(textbox().value).toBe('raw words'));
    fireEvent.change(textbox(), { target: { value: 'edited words' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save entry' })); });
    expect(createJournalEntry).toHaveBeenCalledWith(expect.any(Blob), undefined, null, true);
    expect(updateJournalEntry).toHaveBeenCalledWith(9, { transcript: 'edited words' });
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ transcript: 'edited words' }));
  });

  it('discards the draft without asking', async () => {
    vi.mocked(transcribeJournal).mockResolvedValue({ text: 'Never mind', duration_seconds: 1 });
    render(<JournalRecorder onSaved={() => {}} />);
    await recordOnce();
    await waitFor(() => expect(textbox().value).toBe('Never mind'));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(textbox().value).toBe('');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('announces the save shortcut on Save entry', () => {
    render(<JournalRecorder onSaved={() => {}} />);
    expect(screen.getByRole('button', { name: 'Save entry' })).toHaveAttribute('aria-keyshortcuts', 'Control+Enter');
  });
});
