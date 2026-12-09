import { describe, it, expect, vi } from 'vitest';
import { StrictMode } from 'react';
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

  // The app renders under StrictMode, which runs every state updater twice in development.
  it('adds one window per clicked day and takes it away on the second click, under StrictMode', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<StrictMode><Providers><AvailabilityModal /></Providers></StrictMode>);
      const windows = () => screen.queryAllByRole('button', { name: /^Remove / });
      const day = () => within(screen.getByRole('grid')).getByText('15');

      pickNextMonthDay();
      expect(windows()).toHaveLength(1);
      expect(screen.getByText(/^1 date selected/)).toBeTruthy();
      expect(day().getAttribute('aria-pressed')).toBe('true');

      fireEvent.click(day());
      expect(windows()).toHaveLength(0);
      expect(screen.getByText(/^0 dates selected/)).toBeTruthy();
      expect(day().getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(day());
      fireEvent.click(windows()[0]);
      expect(windows()).toHaveLength(0);
      expect(day().getAttribute('aria-pressed')).toBe('false');

      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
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
