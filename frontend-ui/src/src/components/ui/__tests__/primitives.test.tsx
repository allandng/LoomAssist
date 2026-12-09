import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button, Checkbox, EmptyState, ProgressRing, Segmented, StatTile, Tabs } from '..';
import { Icon, Icons } from '../../shared/Icon';
import { readSource } from '../../../styles/__tests__/themeCascade';
import buttonStyles from '../Button.module.css';
import controlStyles from '../Controls.module.css';
import layoutStyles from '../Layout.module.css';

/** `selector { declarations }` pairs of a stylesheet, comments removed. */
function rules(css: string): { selector: string; body: string }[] {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(m => ({ selector: m[1].trim(), body: m[2] }));
}

describe('key hints stay out of accessible names', () => {
  it('Segmented names an option by its label and exposes the key separately', () => {
    render(<Segmented value="Month" onChange={() => {}} options={[{ value: 'Month', label: 'Month', kbd: '1' }, { value: 'Week', label: 'Week', kbd: '2' }]} />);
    const month = screen.getByRole('radio', { name: 'Month' });
    expect(month).toHaveAttribute('aria-keyshortcuts', '1');
    expect(month).toHaveTextContent('Month1');
  });

  it('Tabs reads a tab with a count as label, then count', () => {
    render(<Tabs value="open" onChange={() => {}} items={[{ value: 'open', label: 'Open', count: 2 }, { value: 'done', label: 'Done' }]} />);
    expect(screen.getByRole('tab', { name: 'Open, 2' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Done' })).toBeInTheDocument();
  });

  it('Button names itself by its label, not label plus hint', () => {
    render(<Button variant="primary" kbd="N">New event</Button>);
    expect(screen.getByRole('button', { name: 'New event' })).toHaveTextContent('New eventN');
  });
});

describe('EmptyState actionVariant', () => {
  const action = { label: 'Add task', onClick: () => {} };

  it('renders the action as a primary button by default', () => {
    render(<EmptyState title="No tasks" action={action} />);
    expect(screen.getByRole('button', { name: 'Add task' })).toHaveClass(buttonStyles.primary);
  });

  it('renders a secondary button when the surface already has a primary', () => {
    render(<EmptyState title="No tasks" action={action} actionVariant="secondary" />);
    const button = screen.getByRole('button', { name: 'Add task' });
    expect(button).toHaveClass(buttonStyles.secondary);
    expect(button).not.toHaveClass(buttonStyles.primary);
  });
});

describe('ProgressRing', () => {
  it('positions only its own track svg, not an icon passed as children', () => {
    const { container } = render(<ProgressRing value={0.5} size={40}><Icon d={Icons.mic} /></ProgressRing>);
    const css = readSource('../Controls.module.css', import.meta.url);
    const selectors = rules(css)
      .filter(r => /\.ring\b/.test(r.selector) && /\bsvg\b/.test(r.selector) && /position:\s*absolute/.test(r.body))
      .map(r => r.selector.replace(/\.ring\b/g, `.${controlStyles.ring}`));
    expect(selectors.length).toBeGreaterThan(0);
    const ring = container.querySelector(`.${controlStyles.ring}`)!;
    const positioned = selectors.flatMap(s => [...container.querySelectorAll(s)]);
    expect(positioned).toEqual([ring.querySelector(':scope > svg')]);
  });
});

describe('Checkbox check ink', () => {
  const box = (color?: string) => {
    const { container } = render(<Checkbox checked readOnly color={color} aria-label="Sync" />);
    return container.querySelector('input + span') as HTMLElement;
  };

  it('uses white on a dark calendar color and black on a light one', () => {
    expect(box('#8E24AA').style.getPropertyValue('--cb-ink')).toBe('var(--ink-on-dark)');
    expect(box('#3F51B5').style.getPropertyValue('--cb-ink')).toBe('var(--ink-on-dark)');
    expect(box('#F6BF26').style.getPropertyValue('--cb-ink')).toBe('var(--ink-on-light)');
    expect(box('#fff').style.getPropertyValue('--cb-ink')).toBe('var(--ink-on-light)');
  });

  it('leaves the default accent fill to --text-on-accent', () => {
    expect(box().style.getPropertyValue('--cb-ink')).toBe('');
    expect(box('rebeccapurple').style.getPropertyValue('--cb-ink')).toBe('');
  });
});

describe('StatTile', () => {
  it('shows its label as written, without uppercase or tracking', () => {
    render(<StatTile label="Focus this week" value="2h" />);
    const label = screen.getByText('Focus this week');
    expect(label).toHaveClass(layoutStyles.statLabel);
    const css = readSource('../Layout.module.css', import.meta.url);
    const body = rules(css).filter(r => r.selector.split(',').some(s => s.trim() === '.statLabel')).map(r => r.body).join(';');
    expect(body).not.toMatch(/text-transform|letter-spacing/);
  });
});
