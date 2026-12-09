import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TaskCard } from '../TaskCard';
import type { Task } from '../../../types';

const task: Task = {
  id: 4, event_id: 0, is_complete: false, note: 'Read chapter 3', added_at: '2026-12-01T00:00:00',
  status: 'doing', priority: 'high', due_date: '',
};

function renderCard(variant: 'card' | 'row', focusing = false) {
  const onActivate = vi.fn();
  const onToggle = vi.fn();
  render(
    <TaskCard
      task={task} event={null} timeline={null} variant={variant} focusing={focusing}
      onToggle={onToggle} menuItems={[]} onActivate={onActivate} activateLabel="Focus on this task"
    />,
  );
  return { onActivate, onToggle };
}

describe.each(['card', 'row'] as const)('TaskCard %s with an action', variant => {
  it('exposes the action as its own button, not a button wrapping other controls', () => {
    renderCard(variant);
    const action = screen.getByRole('button', { name: 'Read chapter 3. Focus on this task' });
    expect(action).toHaveAttribute('aria-pressed', 'false');
    expect(action.querySelector('button, input, [role="button"], [role="checkbox"]')).toBeNull();
    const check = screen.getByRole('checkbox', { name: 'Mark "Read chapter 3" done' });
    expect(check.parentElement?.closest('[role="button"], button')).toBeNull();
  });

  it('activates from the title and toggles from the checkbox without crossing', () => {
    const { onActivate, onToggle } = renderCard(variant);
    fireEvent.click(screen.getByRole('button', { name: /Focus on this task/ }));
    expect(onActivate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it('reports the focusing state as pressed', () => {
    renderCard(variant, true);
    expect(screen.getByRole('button', { name: /Focus on this task/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
