import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('../../../api', () => ({
  listTaskTemplates: vi.fn(),
  createTaskTemplate: vi.fn(),
  deleteTaskTemplate: vi.fn(),
  createEvent: vi.fn(),
  createTask: vi.fn(() => Promise.resolve({})),
}));
vi.mock('../../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import * as api from '../../../api';
import { TaskTemplatesPanel } from '../TaskTemplatesPanel';
import type { TaskTemplate } from '../../../types';

const tpl: TaskTemplate = {
  id: 3, name: 'Daily journal', title: 'Write a journal entry', description: null,
  default_priority: 'high', recurrence_days: null, calendar_id: 5, created_at: '2026-12-01T00:00:00',
};

describe('TaskTemplatesPanel', () => {
  afterEach(() => vi.clearAllMocks());

  it('creates a plain task from a template and leaves the calendar alone', async () => {
    vi.mocked(api.listTaskTemplates).mockResolvedValue([tpl]);
    const onCreated = vi.fn();
    render(<TaskTemplatesPanel onCreated={onCreated} />);

    fireEvent.click(await screen.findByRole('button', { name: /^Daily journal/ }));

    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(api.createEvent).not.toHaveBeenCalled();
    expect(api.createTask).toHaveBeenCalledWith(expect.objectContaining({
      event_id: 0, note: 'Write a journal entry', priority: 'high', status: 'backlog', is_complete: false,
    }));
  });

  it('saves a new template without a timeline', async () => {
    vi.mocked(api.listTaskTemplates).mockResolvedValue([]);
    vi.mocked(api.createTaskTemplate).mockResolvedValue(tpl);
    render(<TaskTemplatesPanel />);

    fireEvent.click(await screen.findByRole('button', { name: 'New template' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Template name' }), { target: { value: 'Laundry' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Task title' }), { target: { value: 'Do the laundry' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(api.createTaskTemplate).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Laundry', title: 'Do the laundry', calendar_id: null,
    })));
  });
});
