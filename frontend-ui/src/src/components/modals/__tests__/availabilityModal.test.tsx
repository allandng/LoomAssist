import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { AvailabilityModal } from '../AvailabilityModal';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe } from './fixtures';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listEvents: vi.fn(async () => []),
  listCalendars: vi.fn(async () => []),
  createAvailability: vi.fn(async () => ({ token: 'tok1', share_url: 'http://localhost:8000/availability/tok1/view' })),
  getAvailability: vi.fn(),
}));

function pickNextMonthDay() {
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
  fireEvent.click(within(screen.getByRole('grid')).getByText('15'));
}

describe('AvailabilityModal', () => {
  it('marks a window that ends before it starts and blocks Send', () => {
    render(<Providers><AvailabilityModal /></Providers>);
    pickNextMonthDay();
    const end = screen.getByLabelText(/^End on/);
    fireEvent.change(end, { target: { value: '08:00' } });

    expect(end.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('End must be after start.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Send link' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('says replies show only while open, and updates the notification when closed', async () => {
    render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
    act(() => probe.modal.openAvailability());
    pickNextMonthDay();
    fireEvent.click(screen.getByRole('button', { name: 'Send link' }));

    expect(await screen.findByText(/Keep this window open to see replies here/)).toBeTruthy();
    act(() => probe.modal.close());

    await waitFor(() => {
      const n = probe.notifications.find(x => x.title === 'Availability sent');
      expect(n?.message).toMatch(/Stopped checking for replies/);
      expect(n?.type).toBe('info');
    });
  });
});
