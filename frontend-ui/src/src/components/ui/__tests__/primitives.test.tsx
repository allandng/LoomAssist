import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button, EmptyState, ProgressRing, Segmented, StatTile } from '..';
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
