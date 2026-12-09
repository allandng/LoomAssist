import { describe, expect, it } from 'vitest';
import { latestSync, syncBadge } from '../syncBadge';

const now = new Date('2026-12-09T12:00:00Z');
const conn = (last_synced_at: string | null, status = 'connected') => ({ last_synced_at, status });

describe('the calendar sync pill (CA20)', () => {
  it('says nothing in local mode, where nothing syncs', () => {
    expect(syncBadge('ready', [], now)).toBeNull();
    expect(syncBadge('loading', [], now)).toBeNull();
  });

  it('a failed load says events could not load, with or without connections', () => {
    expect(syncBadge('error', [], now)).toEqual({ label: "Can't load events", error: true });
    expect(syncBadge('error', [conn('2026-12-09T11:55:00Z')], now)).toEqual({ label: "Can't load events", error: true });
  });

  it('with a connection, reports the newest provider sync', () => {
    expect(syncBadge('ready', [conn('2026-12-09T11:00:00Z'), conn('2026-12-09T11:55:00Z')], now))
      .toEqual({ label: 'Synced 5m ago', error: false });
    expect(syncBadge('ready', [conn(null)], now)).toEqual({ label: 'Not synced yet', error: false });
  });

  it('a connection that needs attention says so', () => {
    expect(syncBadge('ready', [conn('2026-12-09T11:55:00Z', 'auth_expired')], now))
      .toEqual({ label: 'Sync needs attention', error: true });
  });
});

describe('latestSync', () => {
  it('picks the newest time, not the last string', () => {
    expect(latestSync([conn('2026-12-09T11:55:00Z'), conn(null), conn('2026-12-08T23:00:00Z')])).toBe('2026-12-09T11:55:00Z');
    expect(latestSync([conn(null)])).toBeNull();
  });
});
