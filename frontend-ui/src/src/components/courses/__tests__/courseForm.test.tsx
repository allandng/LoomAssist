// Grades are averaged per category name, so two categories with one name
// would share one average. The form refuses a name another row already has.

import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CourseForm } from '../CourseForm';

function addCategory(name: string, weight: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Add category' }));
  const names = screen.getAllByRole('textbox', { name: 'Category name' });
  const weights = screen.getAllByRole('spinbutton', { name: 'Weight percent' });
  fireEvent.change(names[names.length - 1], { target: { value: name } });
  fireEvent.change(weights[weights.length - 1], { target: { value: weight } });
}

describe('course form grade categories', () => {
  it('refuses a name another category has, ignoring case and outer spaces', () => {
    const onSubmit = vi.fn();
    render(<CourseForm timelines={[]} onSubmit={onSubmit} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Edge course' } });
    addCategory('Edge A', '30');
    addCategory('  edge a ', '30');

    const [first, second] = screen.getAllByRole('textbox', { name: 'Category name' });
    expect(first).not.toHaveAttribute('aria-invalid');
    expect(second).toHaveAttribute('aria-invalid', 'true');
    expect(second).toHaveAccessibleDescription('Another category already has this name.');

    fireEvent.submit(screen.getByRole('button', { name: 'Create course' }).closest('form')!);
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(second, { target: { value: 'Edge B' } });
    expect(screen.queryByText('Another category already has this name.')).toBeNull();
    fireEvent.submit(screen.getByRole('button', { name: 'Create course' }).closest('form')!);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      grade_weights: JSON.stringify([{ name: 'Edge A', weight: 30 }, { name: 'Edge B', weight: 30 }]),
    }));
  });
});
