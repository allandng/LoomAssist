import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  createEvent: vi.fn(), deleteEvent: vi.fn(), updateEvent: vi.fn(), skipEventDate: vi.fn(), unskipEventDate: vi.fn(),
}));
vi.mock('../../../api', () => api);

import { undoableBatch } from '../eventOps';

const deleted: number[] = [];
beforeEach(() => {
  deleted.length = 0;
  api.deleteEvent.mockReset();
  api.deleteEvent.mockImplementation(async (id: number) => { deleted.push(id); });
});

describe('undo and redo of a batch the server creates (applying a time-block template)', () => {
  it('a second undo removes the blocks the redo made, not the first ones again', async () => {
    let next = 10;
    const apply = vi.fn(async () => [next++, next++]);
    const batch = undoableBatch(apply, [1, 2]);
    await batch.undo();
    await batch.redo();
    await batch.undo();
    expect(apply).toHaveBeenCalledOnce();
    expect(deleted).toEqual([1, 2, 10, 11]);
  });
});
