// The destination is called "Focus" everywhere else; the shortcut sheet and
// Settings read their row labels from the keybind defaults.

import { describe, it, expect, beforeEach } from 'vitest';
import { KEYBIND_DEFAULTS, loadKeybinds, saveKeybind } from '../lib/keybindConfig';

beforeEach(() => { localStorage.clear(); });

describe('focus_mode shortcut label', () => {
  it('reads "Go to Focus"', () => {
    expect(KEYBIND_DEFAULTS.focus_mode.description).toBe('Go to Focus');
  });

  it('reads "Go to Focus" for someone who rebound the key', () => {
    saveKeybind('focus_mode', { key: 'u', label: 'U' });
    expect(loadKeybinds().focus_mode).toMatchObject({ key: 'u', description: 'Go to Focus' });
  });
});
