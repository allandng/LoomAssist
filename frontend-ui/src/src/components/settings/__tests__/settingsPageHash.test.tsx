// A fresh load of /settings#<hash> must move only the settings scroll area.
// When an element's id equals the hash, the browser's own fragment scroll
// also scrolls the document, which pushes the top bar off screen. So no
// element on the page may carry a hash as its id, and every hash must still
// name a section for scrollToSettingsHash to find.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../../api', async importOriginal => {
  const real = await importOriginal<Record<string, unknown>>();
  return Object.fromEntries(Object.entries(real).map(([name, value]) =>
    [name, typeof value === 'function' && name !== 'ApiError' ? () => new Promise(() => {}) : value]));
});

import { SettingsPage } from '../../../pages/SettingsPage';
import { NotificationsProvider } from '../../../store/notifications';
import { settingsSectionId } from '../settingsHash';

/** Every hash the app links to or accepts: nav items, sub-anchors and legacy aliases. */
const HASHES = [
  'appearance', 'keybindings', 'keyboard', 'shortcuts', 'notifications',
  'data', 'backup', 'logs', 'sync', 'lan-sync', 'cloud-sync', 'subscriptions',
  'advanced', 'about',
];

beforeEach(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: false, media, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  }));
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <NotificationsProvider><SettingsPage /></NotificationsProvider>
    </MemoryRouter>,
  );
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('settings deep links', () => {
  it('give the browser no element to scroll to', () => {
    expect(HASHES.filter(h => document.getElementById(h))).toEqual([]);
  });

  it('each name a section on the page', () => {
    expect(HASHES.filter(h => !document.getElementById(settingsSectionId(`#${h}`)))).toEqual([]);
  });
});
