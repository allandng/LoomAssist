import { useEffect } from 'react';

type ShortcutHandler = (e: KeyboardEvent) => void;

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const PRESS: ReadonlySet<string> = new Set(['Enter', ' ']);

/** The keys a focused input acts on by itself. A type not listed takes text, so it takes every key. */
const INPUT_KEYS = new Map<string, ReadonlySet<string>>([
  ['checkbox', new Set([' '])],
  ['radio', new Set([' ', ...ARROWS])],
  ['range', new Set([...ARROWS, 'Home', 'End', 'PageUp', 'PageDown'])],
  ['button', PRESS], ['submit', PRESS], ['reset', PRESS], ['image', PRESS], ['color', PRESS], ['file', PRESS],
]);

/**
 * Keydowns a shortcut ran for. Its preventDefault must not hide the key from
 * another hook's binding of the same key: the shell and Focus both bind F.
 */
const ranShortcut = new WeakSet<KeyboardEvent>();

/** True when the focused control uses this key: its own handler cancelled it, or it acts on it natively. */
function focusUsesKey(e: KeyboardEvent): boolean {
  if (e.defaultPrevented && !ranShortcut.has(e)) return true;
  const { key } = e;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName === 'INPUT') return INPUT_KEYS.get((el as HTMLInputElement).type)?.has(key) ?? true;
  if (el.tagName === 'BUTTON' || el.tagName === 'SUMMARY' || el.getAttribute('role') === 'button') return PRESS.has(key);
  if (el.tagName === 'A' && el.hasAttribute('href')) return key === 'Enter';
  return false;
}

/** A sheet, dialog, confirm or prompt is open: the page behind it takes no keys. */
function modalOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}

/**
 * Register global keyboard shortcuts. Handlers receive the KeyboardEvent.
 * A shortcut is skipped when the focused control uses its key (every key in
 * a text field, Space on a checkbox, Enter and Space on a button, the arrows
 * the view switcher's own handler cancels) or a modal surface is open; the
 * surface handles its own keys.
 * Pass `force: true` per entry to bypass both guards (used for Ctrl+Z etc.).
 *
 * WS4 shell audit #5/#10 — negative-modifier matching. A binding declared
 * without meta/ctrl/shift/alt must REJECT events where those modifiers are
 * held, so ⌘F no longer fires the bare `f` (Focus) binding and Shift+→ no
 * longer double-triggers the bare `→`. Registration order stops being
 * load-bearing for modifier disambiguation.
 */
export function useShortcuts(
  shortcuts: Array<{
    key: string;
    meta?: boolean;
    ctrl?: boolean;
    shift?: boolean;
    alt?: boolean;
    force?: boolean;
    handler: ShortcutHandler;
  }>,
) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      for (const s of shortcuts) {
        const keyMatch = e.key === s.key || e.key.toLowerCase() === s.key.toLowerCase();
        if (!keyMatch) continue;

        // Positive checks — required modifiers must be present. `meta` accepts
        // either Cmd or Ctrl so a single binding works cross-platform.
        const wantsCmd = !!s.meta || !!s.ctrl;
        if (s.meta && !(e.metaKey || e.ctrlKey)) continue;
        if (s.ctrl && !e.ctrlKey) continue;
        if (s.shift && !e.shiftKey) continue;
        if (s.alt && !e.altKey) continue;

        // Negative checks — absent modifiers must NOT be held.
        if (!wantsCmd && (e.metaKey || e.ctrlKey)) continue;
        if (!s.alt && e.altKey) continue;
        // Only reject a held Shift for alphanumeric keys: punctuation such as
        // "?" (Shift+/) and named keys such as ArrowRight legitimately arrive
        // with Shift, and their disambiguation is handled by explicit
        // `shift: true` entries listed first.
        if (!s.shift && e.shiftKey && /^[a-z0-9]$/i.test(e.key)) continue;

        if (!s.force && (focusUsesKey(e) || modalOpen())) continue;

        s.handler(e);
        // A matched shortcut owns the key: stop the browser's default so a
        // handler that focuses or opens a text field (N → new event, / →
        // search) doesn't also type the character into it.
        e.preventDefault();
        ranShortcut.add(e);
        break;
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcuts]);
}
