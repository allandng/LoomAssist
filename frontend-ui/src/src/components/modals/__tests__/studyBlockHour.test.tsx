import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StudyBlockModal } from '../StudyBlockModal';
import { Providers } from './harness';
import { makeEvent } from './fixtures';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listAssignments: vi.fn(async () => []),
  getStudyBlockPreview: vi.fn(async () => []),
}));
import { getStudyBlockPreview } from '../../../api';

describe('StudyBlockModal preferred start', () => {
  it('picks the hour from a list of clock times', async () => {
    render(<Providers><StudyBlockModal deadlineEvent={makeEvent({ title: 'Midterm' })} subject="Midterm" onSaved={vi.fn()} /></Providers>);
    const hour = screen.getByLabelText('Preferred start') as HTMLSelectElement;
    expect(hour.tagName).toBe('SELECT');
    expect(hour.options).toHaveLength(24);
    expect(hour.options[hour.selectedIndex]!.text).toBe(new Date(2000, 0, 1, 18).toLocaleTimeString([], { hour: 'numeric' }));

    fireEvent.change(hour, { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Preview sessions' }));
    await waitFor(() => expect(getStudyBlockPreview).toHaveBeenCalledWith(expect.objectContaining({ preferred_hour: 7 })));
  });
});
