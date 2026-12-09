import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TimelineEditorModal } from '../TimelineEditorModal';
import { Providers } from './harness';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => []),
}));

function glyph() {
  const g = screen.getByLabelText('Custom color').parentElement!.querySelector('[aria-hidden="true"]') as HTMLElement;
  return g.style.color;
}

describe('TimelineEditorModal custom color glyph', () => {
  it('uses ink that contrasts with the picked color', () => {
    render(<Providers><TimelineEditorModal onSaved={vi.fn()} /></Providers>);
    const picker = screen.getByLabelText('Custom color');

    fireEvent.input(picker, { target: { value: '#ffee58' } });
    expect(glyph()).toBe('var(--ink-on-light)');

    fireEvent.input(picker, { target: { value: '#1a1a2e' } });
    expect(glyph()).toBe('var(--ink-on-dark)');
  });
});
