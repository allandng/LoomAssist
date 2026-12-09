import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { TimelineEditorModal } from '../TimelineEditorModal';
import { Providers } from './harness';
import { probe } from './fixtures';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => []),
  createCalendar: vi.fn(),
  deleteCalendar: vi.fn(async () => {}),
}));
import { listCalendars, createCalendar, deleteCalendar } from '../../../api';

function glyph() {
  const g = screen.getByLabelText('Custom color').parentElement!.querySelector('[aria-hidden="true"]') as HTMLElement;
  return g.style.color;
}

describe('TimelineEditorModal unsaved changes', () => {
  const discardBar = () => screen.queryByRole('alertdialog', { name: 'Discard changes?' });

  it('closes without asking when nothing changed', () => {
    render(<Providers><TimelineEditorModal onSaved={vi.fn()} /></Providers>);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(discardBar()).toBeNull();
  });

  it('asks before discarding a typed name', () => {
    render(<Providers><TimelineEditorModal onSaved={vi.fn()} /></Providers>);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Calculus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(discardBar()).toBeTruthy();
  });

  it('asks before discarding a new color on a loaded timeline', async () => {
    vi.mocked(listCalendars).mockResolvedValueOnce([{ id: 4, name: 'Work', description: '', color: '#6366F1' }]);
    render(<Providers><TimelineEditorModal timelineId={4} onSaved={vi.fn()} /></Providers>);
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Work'));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(discardBar()).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Green' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(discardBar()).toBeTruthy();
  });
});

describe('TimelineEditorModal custom color glyph', () => {
  it('uses ink that contrasts with the picked color', () => {
    render(<Providers><TimelineEditorModal onSaved={vi.fn()} /></Providers>);
    const picker = screen.getByLabelText('Custom color');

    fireEvent.input(picker, { target: { value: '#ffee58' } });
    expect(glyph()).toBe('var(--ink-on-light)');

    fireEvent.input(picker, { target: { value: '#1a1a2e' } });
    expect(glyph()).toBe('var(--ink-on-dark)');
  });
});

describe('TimelineEditorModal undo', () => {
  it('undo after redo removes the timeline the redo created', async () => {
    vi.mocked(createCalendar)
      .mockResolvedValueOnce({ id: 7, name: 'Physics', description: '', color: '#6366F1' })
      .mockResolvedValueOnce({ id: 8, name: 'Physics', description: '', color: '#6366F1' });
    render(<Providers><TimelineEditorModal onSaved={vi.fn()} /></Providers>);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Physics' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create timeline' }));
    await waitFor(() => expect(probe.undo.canUndo).toBe(true));

    await act(() => probe.undo.undo());
    await act(() => probe.undo.redo());
    await act(() => probe.undo.undo());
    expect(vi.mocked(deleteCalendar).mock.calls.map(c => c[0])).toEqual([7, 8]);
  });
});
