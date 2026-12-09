import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../../api', () => ({
  transcribeJournal: vi.fn(),
  createJournalText: vi.fn(),
  createJournalEntry: vi.fn(),
  updateJournalEntry: vi.fn(),
}));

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

beforeEach(() => {
  sessionStorage.clear();
  vi.resetModules();
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop() {} }] })) },
  });
});

describe('journal draft', () => {
  it('restores typed text and mood after a reload', async () => {
    const first = await import('../journalDraft');
    first.journalDraft.setText('Half a thought');
    first.journalDraft.setMood('rough');

    vi.resetModules();
    const reloaded = await import('../journalDraft');
    expect(reloaded.journalDraft.get()).toMatchObject({ text: 'Half a thought', mood: 'rough' });
  });

  it('keeps the take when the recorder leaves the page mid-recording', async () => {
    const api = await import('../../../api');
    vi.mocked(api.transcribeJournal).mockResolvedValue({ text: 'Said before leaving', duration_seconds: 3 });
    const { JournalRecorder } = await import('../JournalRecorder');
    const { journalDraft } = await import('../journalDraft');

    const view = render(<JournalRecorder onSaved={() => {}} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start recording' })); });
    await act(async () => { view.unmount(); });

    expect(api.transcribeJournal).toHaveBeenCalledOnce();
    expect(journalDraft.get().take).not.toBeNull();
    expect(journalDraft.get().text).toBe('Said before leaving');
  });
});
