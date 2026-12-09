// Below 1200px the settings rail starts as icons, so two full nav columns do
// not squeeze the page. A choice the user made wins over the window width.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useMemo } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsLayout } from '../SettingsLayout';
import { useShortcuts } from '../../../hooks/useShortcuts';

function windowWidth(px: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const max = Number(/max-width:\s*(\d+)px/.exec(query)?.[1] ?? Infinity);
    return {
      matches: px <= max, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    };
  });
}

function renderLayout() {
  return render(<MemoryRouter initialEntries={['/settings']}><SettingsLayout><p>body</p></SettingsLayout></MemoryRouter>);
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('SettingsLayout rail', () => {
  it('starts as icons in a 960 window', () => {
    windowWidth(960);
    renderLayout();
    expect(screen.getByRole('button', { name: 'Expand settings navigation' })).toBeInTheDocument();
  });

  it('starts open in a 1440 window', () => {
    windowWidth(1440);
    renderLayout();
    expect(screen.getByRole('button', { name: 'Collapse settings navigation' })).toBeInTheDocument();
  });

  it('keeps the stored choice whatever the width', () => {
    windowWidth(960);
    localStorage.setItem('loom:panel:settings', 'open');
    renderLayout();
    expect(screen.getByRole('button', { name: 'Collapse settings navigation' })).toBeInTheDocument();
  });
});

/** The shell's B binding (App.tsx): it tells the open page to toggle its panel. */
function ShellPanelKey() {
  useShortcuts(useMemo(() => [{
    key: 'b',
    handler: () => window.dispatchEvent(new CustomEvent('loom-panel-toggle', { detail: { dest: 'settings' } })),
  }], []));
  return null;
}

describe('SettingsLayout panel key', () => {
  it('collapses the rail on one press of B and expands it on the next', () => {
    windowWidth(1440);
    render(<ShellPanelKey />);
    renderLayout();
    expect(screen.getByRole('button', { name: 'Collapse settings navigation' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByRole('button', { name: 'Expand settings navigation' })).toBeInTheDocument();
    expect(localStorage.getItem('loom:panel:settings')).toBe('collapsed');

    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByRole('button', { name: 'Collapse settings navigation' })).toBeInTheDocument();
    expect(localStorage.getItem('loom:panel:settings')).toBe('open');
  });
});
