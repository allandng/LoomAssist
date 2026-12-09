import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MissedEventsModal } from '../MissedEventsModal';
import { Providers } from './harness';
import { makeEvent } from './fixtures';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  findFreeSlots: vi.fn(async () => { throw new Error('offline'); }),
}));

describe('MissedEventsModal', () => {
  it('says the free-time check failed instead of claiming there is no slot', async () => {
    const onReschedule = vi.fn();
    render(<Providers><MissedEventsModal items={[makeEvent({ id: 3 })]} truncated={false} onReschedule={onReschedule} /></Providers>);

    expect(await screen.findByText('Couldn’t check free time')).toBeTruthy();
    expect(screen.queryByText('No free slot in next 7 days')).toBeNull();
    expect((screen.getByText('Reschedule') as HTMLButtonElement).disabled).toBe(false);
  });

  it('tells you where missed events come from when there are none', () => {
    render(<Providers><MissedEventsModal items={[]} truncated={false} onReschedule={vi.fn()} /></Providers>);
    expect(screen.getByText('Mark an event as missed from its editor to reschedule it here.')).toBeTruthy();
  });
});
