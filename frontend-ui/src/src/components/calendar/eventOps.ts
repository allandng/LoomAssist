import { createEvent, deleteEvent, skipEventDate, unskipEventDate, updateEvent } from '../../api';
import type { EventOp } from './recurrenceEdit';

export interface AppliedOps {
  undo: () => Promise<void>;
  redo: () => Promise<void>;
}

/**
 * Run planned writes in order and return their undo and redo. If a write
 * fails, the writes before it are rolled back (best effort) and the error is
 * rethrown, so a failed edit leaves nothing half done and pushes no undo.
 * A created or re-created row gets a new id; later undo and redo use it.
 */
export async function applyOps(ops: EventOp[]): Promise<AppliedOps> {
  const ids: (number | null)[] = ops.map(op => (op.kind === 'create' ? null : op.kind === 'delete' ? op.event.id : op.id));

  async function forward(i: number): Promise<void> {
    const op = ops[i];
    switch (op.kind) {
      case 'update': await updateEvent(op.id, op.after); break;
      case 'create': ids[i] = (await createEvent(op.payload)).event.id; break;
      case 'delete': await deleteEvent(ids[i]!); break;
      case 'skip': await skipEventDate(op.id, { date: op.date }); break;
    }
  }

  async function backward(i: number): Promise<void> {
    const op = ops[i];
    switch (op.kind) {
      case 'update': await updateEvent(op.id, op.before); break;
      case 'create': await deleteEvent(ids[i]!); break;
      case 'delete': {
        const { id: _id, ...payload } = op.event;
        ids[i] = (await createEvent(payload)).event.id;
        break;
      }
      case 'skip': await unskipEventDate(op.id, { date: op.date }); break;
    }
  }

  async function runForward(): Promise<void> {
    for (let i = 0; i < ops.length; i++) {
      try {
        await forward(i);
      } catch (err) {
        for (let j = i - 1; j >= 0; j--) {
          try { await backward(j); } catch { /* keep rolling back the rest */ }
        }
        throw err;
      }
    }
  }

  await runForward();
  return {
    undo: async () => { for (let i = ops.length - 1; i >= 0; i--) await backward(i); },
    redo: runForward,
  };
}

/**
 * Undo and redo for a batch of events the server created in one call (applying
 * a time-block template). Undo deletes the batch; redo runs the call again and
 * keeps the new ids, so the next undo removes what the redo made.
 */
export function undoableBatch(apply: () => Promise<number[]>, firstIds: number[]): AppliedOps {
  let ids = firstIds;
  return {
    undo: async () => { await Promise.all(ids.map(id => deleteEvent(id))); },
    redo: async () => { ids = await apply(); },
  };
}
