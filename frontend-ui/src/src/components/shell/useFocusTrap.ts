import { useCallback, type KeyboardEvent, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';

/**
 * Keeps Tab and Shift+Tab inside a modal panel. Returns the panel's onKeyDown.
 * The shared dialog host traps the same way; these lane-local dialogs carry
 * their own body (a filter, a month grid, a per-timeline choice), so they
 * cannot use confirm().
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>) {
  return useCallback((e: KeyboardEvent) => {
    const panel = ref.current;
    if (e.key !== 'Tab' || !panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter(el => el.tabIndex >= 0 && !el.hasAttribute('disabled'));
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    const inside = panel.contains(active);
    if (e.shiftKey && (active === first || !inside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !inside)) { e.preventDefault(); first.focus(); }
  }, [ref]);
}
