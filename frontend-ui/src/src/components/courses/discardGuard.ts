import { useEffect } from 'react';
import { confirm } from '../ui';

const dirtyForms = new Set<symbol>();

export function useDiscardGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const token = Symbol('dirty-form');
    dirtyForms.add(token);
    return () => { dirtyForms.delete(token); };
  }, [dirty]);
}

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
