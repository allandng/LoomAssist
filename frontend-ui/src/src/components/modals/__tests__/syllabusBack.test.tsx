import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SyllabusModal } from '../SyllabusModal';
import { Providers } from './harness';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCourses: vi.fn(async () => []),
  extractSyllabus: vi.fn(async () => [
    { title: 'Midterm', date: '2026-10-14', start_time: '' },
    { title: 'Essay due', date: '2026-11-02', start_time: '' },
  ]),
}));
import { extractSyllabus } from '../../../api';

describe('SyllabusModal Back', () => {
  it('keeps the scanned items and your picks when you go back and continue', async () => {
    render(<Providers><SyllabusModal onSaved={vi.fn()} /></Providers>);
    const input = document.querySelector('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [new File(['x'], 'cs101.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'Scan' }));

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Include Essay due' }));
    expect(screen.getByText('1 of 2 selected')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('cs101.pdf')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('1 of 2 selected')).toBeTruthy();
    expect(extractSyllabus).toHaveBeenCalledTimes(1);
  });
});
