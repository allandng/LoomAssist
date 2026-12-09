// X2 — GET /events/ takes skip and limit and returns at most 100 rows by
// default, so event 101 and later never reached the calendar.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { listEvents } from '../api';

/** Serves `total` events with the backend's paging rules: skip=0, limit=100 by default. */
function fakeEventsBackend(total: number) {
  const rows = Array.from({ length: total }, (_, i) => ({ id: i + 1, title: `Event ${i + 1}` }));
  const fetchMock = vi.fn(async (url: string) => {
    const q = new URL(url).searchParams;
    const skip = Number(q.get('skip') ?? 0);
    const limit = Number(q.get('limit') ?? 100);
    return new Response(JSON.stringify(rows.slice(skip, skip + limit)), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('listEvents', () => {
  it('returns every event, not just the first page', async () => {
    fakeEventsBackend(1234);
    const events = await listEvents();
    expect(events).toHaveLength(1234);
    expect(events[0].id).toBe(1);
    expect(events[1233].id).toBe(1234);
    expect(new Set(events.map(e => e.id)).size).toBe(1234);
  });

  it('stops on an empty page when the total is an exact multiple of the page', async () => {
    const fetchMock = fakeEventsBackend(1000);
    expect(await listEvents()).toHaveLength(1000);
    expect(fetchMock.mock.calls.length).toBeLessThan(10);
  });

  it('returns an empty list from an empty calendar', async () => {
    fakeEventsBackend(0);
    expect(await listEvents()).toEqual([]);
  });
});
