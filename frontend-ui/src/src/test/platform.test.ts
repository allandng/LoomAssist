import { afterEach, describe, expect, it, vi } from 'vitest';

/** lib/platform reads the platform once at import, so each case loads a fresh copy. */
async function platformOn(platform: string) {
  vi.resetModules();
  vi.stubGlobal('navigator', { platform, userAgent: '' });
  return import('../lib/platform');
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('key names follow the platform', () => {
  it('off Mac, Enter and Backspace are words', async () => {
    const p = await platformOn('Win32');
    expect(p.keyLabel({ key: 'Enter' })).toBe('Enter');
    expect(p.keyLabel({ key: 'Backspace' })).toBe('Backspace');
    expect(p.modLabel({ key: 'Enter', meta: true })).toBe('Ctrl+Enter');
  });

  it('on Mac they keep their glyphs', async () => {
    const p = await platformOn('MacIntel');
    expect(p.keyLabel({ key: 'Enter' })).toBe('↵');
    expect(p.keyLabel({ key: 'Backspace' })).toBe('⌫');
    expect(p.modLabel({ key: 'Enter', meta: true })).toBe('⌘↵');
  });
});
