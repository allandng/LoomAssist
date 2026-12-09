import { useEffect } from 'react';
import { confirm } from '../ui';

// Forms on the Courses page that hold unsaved edits right now.
const dirtyForms = new Set<symbol>();

/** Marks a form as holding unsaved edits while `dirty` is true. */
export function useDiscardGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const token = Symbol('dirty-form');
    dirtyForms.add(token);
    return () => { dirtyForms.delete(token); };
  }, [dirty]);
}

/** True when nothing is unsaved, or the person chose to discard it. */
export async function confirmDiscard(): Promise<boolean> {
  if (dirtyForms.size === 0) return true;
  return confirm({
    title: 'Discard unsaved changes?',
    description: 'The edits in this form have not been saved.',
    confirmLabel: 'Discard',
    cancelLabel: 'Keep editing',
    destructive: true,
  });
}
