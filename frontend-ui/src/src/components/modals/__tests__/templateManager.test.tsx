import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TemplateManagerModal } from '../TemplateManagerModal';
import { Providers } from './harness';
import { titles } from './fixtures';
import type { EventTemplate } from '../../../types';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listTemplates: vi.fn(),
  listCalendars: vi.fn(async () => [
    { id: 1, name: 'Work', description: '', color: '#6366F1' },
    { id: 2, name: 'Home', description: '', color: '#10B981' },
  ]),
  updateEventTemplate: vi.fn(),
  createTemplate: vi.fn(),
}));
import { listTemplates, updateEventTemplate, createTemplate } from '../../../api';

const standup: EventTemplate = {
  id: 5, name: 'Standup', title: 'Daily standup', description: '', duration_minutes: 15,
  is_recurring: true, recurrence_days: '1,2,3,4,5', calendar_id: 1,
};

function renderManager() {
  render(<Providers><TemplateManagerModal onSaved={vi.fn()} /></Providers>);
}

describe('TemplateManagerModal', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('renames and edits a template', async () => {
    vi.mocked(listTemplates).mockResolvedValue([standup]);
    vi.mocked(updateEventTemplate).mockImplementation(async (id, p) => ({ ...standup, ...p, id }));
    renderManager();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit template Standup' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Morning standup' } });
    fireEvent.change(screen.getByLabelText('Length'), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Timeline'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));

    await waitFor(() => expect(updateEventTemplate).toHaveBeenCalledWith(5, {
      name: 'Morning standup', title: 'Daily standup', duration_minutes: 30, calendar_id: 2,
    }));
    expect(await screen.findByText('Morning standup')).toBeTruthy();
    expect(screen.queryByLabelText('Name')).toBeNull();
  });

  it('keeps the form open and says so when the save fails', async () => {
    vi.mocked(listTemplates).mockResolvedValue([standup]);
    vi.mocked(updateEventTemplate).mockRejectedValue(new Error('HTTP 500'));
    renderManager();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit template Standup' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));

    await waitFor(() => expect(titles()).toContain('Could not save template'));
    expect(screen.getByLabelText('Name')).toBeTruthy();
  });

  // The API sends null for a field that was never set.
  it('lists a template with unset fields and saves the timeline its form shows', async () => {
    const unset: EventTemplate = {
      id: 6, name: 'Focus', title: 'Deep work', description: null, duration_minutes: 90,
      is_recurring: true, recurrence_days: null, calendar_id: null,
    };
    vi.mocked(listTemplates).mockResolvedValue([unset]);
    vi.mocked(updateEventTemplate).mockImplementation(async (id, p) => ({ ...unset, ...p, id }));
    renderManager();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit template Focus' }));
    expect((screen.getByLabelText('Timeline') as HTMLSelectElement).value).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));

    await waitFor(() => expect(updateEventTemplate).toHaveBeenCalledWith(6, expect.objectContaining({ calendar_id: 1 })));
  });

  it('creates a template from the empty state', async () => {
    vi.mocked(listTemplates).mockResolvedValue([]);
    vi.mocked(createTemplate).mockImplementation(async p => ({ ...p, id: 9 }));
    renderManager();

    fireEvent.click(await screen.findByRole('button', { name: 'New template' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Gym' } });
    fireEvent.change(screen.getByLabelText('Event title'), { target: { value: 'Gym session' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));

    await waitFor(() => expect(createTemplate).toHaveBeenCalledWith({
      name: 'Gym', title: 'Gym session', description: '', duration_minutes: 60,
      is_recurring: false, recurrence_days: '', calendar_id: 1,
    }));
    expect(await screen.findByText('Gym')).toBeTruthy();
  });
});
