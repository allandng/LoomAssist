import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TimeBlockTemplateModal } from '../TimeBlockTemplateModal';
import { Providers } from './harness';
import type { Calendar } from '../../../types';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  createTimeBlockTemplate: vi.fn(async () => ({})),
}));
import { createTimeBlockTemplate } from '../../../api';

const timelines: Calendar[] = [{ id: 1, name: 'Work', description: '', color: '#6366f1' }];
const block = { title: 'Deep work', day_of_week: 1, start_time: '09:00', end_time: '11:00', calendar_id: 1 };

describe('TimeBlockTemplateModal', () => {
  it('is titled for a new template when nothing was prefilled', () => {
    render(<Providers><TimeBlockTemplateModal prefillBlocks={[]} timelines={timelines} onSaved={vi.fn()} /></Providers>);
    expect(screen.getByRole('heading', { name: 'New time-block template' })).toBeTruthy();
  });

  it('keeps the week wording when saving the current week', () => {
    render(<Providers><TimeBlockTemplateModal prefillBlocks={[block]} timelines={timelines} onSaved={vi.fn()} /></Providers>);
    expect(screen.getByRole('heading', { name: 'Save week as template' })).toBeTruthy();
  });

  it('saves new blocks on a real timeline when the list arrives after the modal opens', async () => {
    const view = render(<Providers><TimeBlockTemplateModal prefillBlocks={[]} timelines={[]} onSaved={vi.fn()} /></Providers>);
    view.rerender(<Providers><TimeBlockTemplateModal prefillBlocks={[]} timelines={[{ id: 7, name: 'Gym', description: '', color: '#22c55e' }]} onSaved={vi.fn()} /></Providers>);

    fireEvent.change(screen.getByLabelText('Template name'), { target: { value: 'Training' } });
    fireEvent.change(screen.getByLabelText('Block 1 title'), { target: { value: 'Run' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    await waitFor(() => expect(createTimeBlockTemplate).toHaveBeenCalledWith('Training', '', [expect.objectContaining({ calendar_id: 7 })]));
  });

  it('will not save a block that ends before it starts', () => {
    render(<Providers><TimeBlockTemplateModal prefillBlocks={[block]} timelines={timelines} onSaved={vi.fn()} /></Providers>);
    fireEvent.change(screen.getByLabelText('Template name'), { target: { value: 'Focus week' } });
    const save = screen.getByRole('button', { name: 'Save template' }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);

    fireEvent.change(screen.getByLabelText('Block 1 end'), { target: { value: '08:00' } });
    expect(save.disabled).toBe(true);
  });
});
