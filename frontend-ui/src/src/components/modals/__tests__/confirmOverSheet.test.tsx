import { StrictMode } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe } from './fixtures';
import { getPendingDialog, popDialog } from '../../ui/dialogStore';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 4, name: 'Physics', description: '', color: '#6366F1' }]),
  deleteCalendar: vi.fn(async () => {}),
}));

/** Edit timeline, then Delete in the sheet: the confirm opens over the sheet. */
async function openConfirmOverSheet() {
  render(<StrictMode><Providers><ModalRoot onSaved={vi.fn()} /></Providers></StrictMode>);
  act(() => probe.modal.openTimelineEditor(4));
  const sheet = await screen.findByRole('dialog', { name: 'Edit timeline' });
  const del = await within(sheet).findByRole('button', { name: 'Delete' });
  del.focus();
  fireEvent.click(del);
  const box = await screen.findByRole('alertdialog', { name: 'Delete "Physics"?' });
  return { box, del };
}

// The confirm queue outlives a test; answer whatever a test left open.
afterEach(() => {
  for (let p = getPendingDialog(); p; p = getPendingDialog()) {
    if (p.kind === 'confirm') p.resolve(false); else p.resolve(null);
    act(() => popDialog());
  }
});

const tab = (shift = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey: shift });

describe('a confirm opened over a sheet keeps the keyboard', () => {
  it('Tab and Shift+Tab stay inside the confirm', async () => {
    const { box } = await openConfirmOverSheet();
    expect(document.activeElement).toBe(within(box).getByRole('button', { name: 'Delete timeline' }));

    tab();
    expect(box.contains(document.activeElement)).toBe(true);
    tab(true);
    expect(box.contains(document.activeElement)).toBe(true);
    tab(true);
    expect(box.contains(document.activeElement)).toBe(true);
  });

  it('Tab with focus nowhere goes into the confirm, not the sheet behind it', async () => {
    const { box } = await openConfirmOverSheet();
    (document.activeElement as HTMLElement).blur();
    tab();
    expect(document.activeElement).toBe(within(box).getByRole('button', { name: 'Cancel' }));
    (document.activeElement as HTMLElement).blur();
    tab(true);
    expect(document.activeElement).toBe(within(box).getByRole('button', { name: 'Delete timeline' }));
  });

  it('closing the confirm gives focus back to the Delete button that opened it', async () => {
    const { box, del } = await openConfirmOverSheet();
    fireEvent.click(within(box).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(del);
  });
});
