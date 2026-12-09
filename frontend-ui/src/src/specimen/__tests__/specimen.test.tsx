import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readSource } from '../../styles/__tests__/themeCascade';
import * as kit from '../../components/ui';
import { SpecimenApp } from '../SpecimenApp';
import { SHEETS } from '../sheets';

// Vitest serves `?raw` CSS as an empty string, so hand the sheets the real file.
vi.mock('../../styles/tokens.css?raw', async () => {
  const { readSource: read } = await import('../../styles/__tests__/themeCascade');
  return { default: read('../../styles/tokens.css', import.meta.url) };
});
const tokensCss = readSource('../../styles/tokens.css', import.meta.url);

/** Names of kit components that drew at least once. */
const rendered = vi.hoisted(() => new Set<string>());

vi.mock('../../components/ui', async importOriginal => {
  const { createElement } = await import('react');
  const actual = await importOriginal<Record<string, unknown>>();
  const isComponent = (name: string, value: unknown) =>
    /^[A-Z]/.test(name) && (typeof value === 'function' || (typeof value === 'object' && value !== null && '$$typeof' in value));
  return Object.fromEntries(Object.entries(actual).map(([name, value]) => {
    if (!isComponent(name, value)) return [name, value];
    const Counted = (props: Record<string, unknown>) => {
      rendered.add(name);
      return createElement(value as never, props);
    };
    return [name, Counted];
  }));
});

/** Exports with nothing to draw, and why. */
const NOT_VISUAL: Record<string, string> = {
  confirm: 'an imperative call; the overlays sheet calls it and DialogHost draws it',
  prompt: 'an imperative call; the overlays sheet calls it and DialogHost draws it',
  Icons: 'path data that Icon draws, not a component',
};

const declared = (pattern: RegExp) => [...new Set([...tokensCss.matchAll(pattern)].map(m => m[1]))];

function visit(search: string) {
  window.history.replaceState(null, '', `/specimen.html${search}`);
  return render(<SpecimenApp />);
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('specimen index', () => {
  it('links every sheet with its summary when no sheet is asked for', () => {
    visit('');
    expect(screen.getByRole('heading', { level: 1, name: 'Design system specimen' })).toBeInTheDocument();
    for (const sheet of SHEETS) {
      expect(screen.getByText(sheet.summary).closest('a')).toHaveAttribute('href', `?sheet=${sheet.name}`);
    }
  });

  it('falls back to the index for a sheet it does not know', () => {
    visit('?sheet=layout');
    expect(screen.getByRole('heading', { level: 1, name: 'Design system specimen' })).toBeInTheDocument();
  });
});

describe('specimen sheets', () => {
  for (const sheet of SHEETS) {
    it(`?sheet=${sheet.name} titles the page and marks its tab current`, () => {
      const { container } = visit(`?sheet=${sheet.name}`);
      expect(screen.getByRole('heading', { level: 1, name: sheet.title })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: sheet.title })).toHaveAttribute('aria-current', 'page');
      expect(container.querySelectorAll('section').length).toBeGreaterThan(0);
    });
  }

  it('the type scale names every font-size step tokens.css declares', () => {
    visit('?sheet=type');
    const scale = within(screen.getByRole('region', { name: 'Scale' }));
    const steps = declared(/(--text-[\w-]+)\s*:\s*[\d.]+px/g);
    expect(steps.length).toBeGreaterThanOrEqual(10);
    for (const step of steps) expect(scale.getByText(step)).toBeInTheDocument();
  });

  it('the type sheet shows each font role with its fallback, at the steps it is meant for', () => {
    const { container } = visit('?sheet=type');
    const sizes = new Map(
      [...tokensCss.matchAll(/(--text-[\w-]+)\s*:\s*([\d.]+)px/g)].map(m => [m[1], Number(m[2])] as const),
    );
    const bySize = [...sizes.keys()].sort((a, b) => sizes.get(a)! - sizes.get(b)!);
    const role = (name: string) => container.querySelector(`[data-role="${name}"]`)!;
    const steps = (name: string) => [...role(name).querySelectorAll('[data-token]')].map(e => e.getAttribute('data-token'));

    expect(role('display')).toHaveTextContent('var(--font-display, var(--font-sans))');
    expect(steps('display')).toEqual(bySize.slice(-3));
    expect(role('numeric')).toHaveTextContent('var(--font-numeric, var(--font-mono))');
    expect(steps('numeric')).toEqual(['--text-base', bySize[bySize.length - 1]]);
    expect(role('reading')).toHaveTextContent('var(--font-reading, var(--font-sans))');
    expect(steps('reading')).toEqual(['--text-base', bySize[bySize.indexOf('--text-base') + 1]]);
    expect(role('reading')).toHaveTextContent(/Łukasz.*Zoë.*Río.*Győr/);
    // The product sets the display face at 400; no inline weight may override it here.
    expect([...role('display').querySelectorAll<HTMLElement>('[style]')].map(e => e.style.fontWeight).filter(Boolean)).toEqual([]);
  });

  it('the form sheet lists control and row heights under their own heading, not under spacing', () => {
    const { container } = visit('?sheet=form');
    const tokensIn = (label: string) =>
      [...container.querySelectorAll(`[aria-label="${label}"] [data-token]`)].map(e => e.getAttribute('data-token'));
    const sizes = declared(/(--(?:control-h-[\w-]+|row-h))\s*:/g);
    expect(sizes).toEqual(['--control-h-sm', '--control-h-md', '--control-h-lg', '--row-h']);
    expect(tokensIn('Control and row heights')).toEqual(sizes);
    expect(tokensIn('Spacing')).toEqual(declared(/(--space-[\w-]+)\s*:/g));
    expect(tokensIn('Spacing').every(t => /^--space-\d$/.test(t ?? ''))).toBe(true);
  });

  it('the color sheet shows every surface, and the four inks on each one that carries text', () => {
    visit('?sheet=color');
    const surfaces = declared(/(--bg-[\w-]+)\s*:/g);
    for (const bg of surfaces) expect(screen.getByText(bg)).toBeInTheDocument();
    for (const ink of ['--text-main', '--text-muted', '--text-dim', '--accent-text']) {
      expect(screen.getAllByText(ink)).toHaveLength(surfaces.length - 1);
    }
    expect(screen.getByText('Switch thumb, not a text surface')).toBeInTheDocument();
  });
});

describe('specimen overlays', () => {
  it('?open=menu opens the menu on load', async () => {
    visit('?sheet=overlays&open=menu');
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /^Delete event/ })).toBeInTheDocument();
  });

  it('?open=popover opens the popover on load', () => {
    visit('?sheet=overlays&open=popover');
    expect(screen.getByRole('dialog', { name: 'Filter timelines' })).toBeInTheDocument();
  });

  it('opens a confirm through the real DialogHost', () => {
    visit('?sheet=overlays');
    fireEvent.click(screen.getByRole('button', { name: 'Delete timeline' }));
    expect(screen.getByRole('alertdialog', { name: 'Delete the Physics 201 timeline?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('specimen coverage', () => {
  it('draws every component components/ui exports on some sheet', () => {
    for (const sheet of SHEETS) {
      visit(`?sheet=${sheet.name}`);
      cleanup();
    }
    const missing = Object.keys(kit).filter(name => !rendered.has(name) && !(name in NOT_VISUAL));
    expect(missing).toEqual([]);
  });

  it('allows only real exports to skip the page', () => {
    for (const name of Object.keys(NOT_VISUAL)) expect(Object.keys(kit)).toContain(name);
  });
});
