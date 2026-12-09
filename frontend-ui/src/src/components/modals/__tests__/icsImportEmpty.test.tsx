import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe } from './fixtures';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => []),
  importICS: vi.fn(async () => ({ events_added: 1, events_skipped: 0 })),
}));
import { listCalendars, importICS } from '../../../api';

function openImport() {
  render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
  act(() => probe.modal.openICSImport());
}

describe('ICSImportModal timelines', () => {
  it('asks for a timeline first once it knows there are none, and opens the timeline editor', async () => {
    openImport();
    expect(await screen.findByText('Create a timeline first')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Import' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New timeline' }));
    expect(screen.getByRole('dialog', { name: 'New timeline' })).toBeTruthy();
  });

  it('imports into the first timeline when the list arrives after the modal opens', async () => {
    vi.mocked(listCalendars).mockResolvedValueOnce([{ id: 3, name: 'Imported', description: '', color: '#6366f1' }]);
    openImport();
    expect(screen.queryByText('Create a timeline first')).toBeNull();
    await screen.findByRole('option', { name: 'Imported' });

    const file = new File(['BEGIN:VCALENDAR'], 'cal.ics', { type: 'text/calendar' });
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(importICS).toHaveBeenCalledWith(file, 3));
  });
});
