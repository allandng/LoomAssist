import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  createEvent: vi.fn(),
  deleteEvent: vi.fn(),
  updateEvent: vi.fn(),
  skipEventDate: vi.fn(),
  unskipEventDate: vi.fn(),
}));
vi.mock('../../../api', () => api);

import { applyOps } from '../eventOps';
import type { EventOp } from '../recurrenceEdit';
import { standup } from './fixtures';

let nextId = 100;
const calls: string[] = [];
beforeEach(() => {
  nextId = 100;
  calls.length = 0;
  for (const fn of Object.values(api)) fn.mockReset();
  api.createEvent.mockImplementation(async () => { const id = nextId++; calls.push(`create→${id}`); return { event: { id }, conflicts: [] }; });
  api.deleteEvent.mockImplementation(async (id: number) => { calls.push(`delete ${id}`); });
  api.updateEvent.mockImplementation(async (id: number, p: { start_time: string }) => { calls.push(`update ${id} ${p.start_time}`); return { event: p, conflicts: [] }; });
  api.skipEventDate.mockImplementation(async (id: number, p: { date: string }) => { calls.push(`skip ${id} ${p.date}`); });
  api.unskipEventDate.mockImplementation(async (id: number, p: { date: string }) => { calls.push(`unskip ${id} ${p.date}`); });
});

const { id: _id, ...copy } = standup;
const thisEvent: EventOp[] = [
  { kind: 'create', payload: copy },
  { kind: 'skip', id: 1, date: '2026-12-09' },
];

describe('applyOps', () => {
  it('"this event": undo removes the copy and restores the date; redo does both again with the new copy', async () => {
    const applied = await applyOps(thisEvent);
    await applied.undo();
    await applied.redo();
    await applied.undo();
    expect(calls).toEqual([
      'create→100', 'skip 1 2026-12-09',
      'unskip 1 2026-12-09', 'delete 100',
      'create→101', 'skip 1 2026-12-09',
      'unskip 1 2026-12-09', 'delete 101',
    ]);
  });

  it('"all events": undo writes the row back as it was', async () => {
    const after = { ...standup, start_time: '2026-04-20T10:15:00' };
    const applied = await applyOps([{ kind: 'update', id: 1, before: standup, after }]);
    await applied.undo();
    expect(calls).toEqual(['update 1 2026-04-20T10:15:00', 'update 1 2026-04-20T09:00:00']);
  });

  it('undo of a delete re-creates the row, and redo deletes the re-created id', async () => {
    const applied = await applyOps([{ kind: 'delete', event: standup }]);
    await applied.undo();
    await applied.redo();
    expect(calls).toEqual(['delete 1', 'create→100', 'delete 100']);
  });

  it('a failed write rolls back the ones before it and rethrows', async () => {
    api.skipEventDate.mockRejectedValueOnce(new Error('HTTP 500'));
    await expect(applyOps(thisEvent)).rejects.toThrow('HTTP 500');
    expect(calls).toEqual(['create→100', 'delete 100']);
  });
});
