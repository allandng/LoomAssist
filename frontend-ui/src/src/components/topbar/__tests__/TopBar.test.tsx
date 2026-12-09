// Top bar on the calendar route. When the bar is narrow the view switcher is a
// "Week" menu, which must drive the same view change as the segmented control.
// The AI control is a microphone button: it never looks like a text field.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TopBar } from '../../shared/TopBar';

function renderBar(props: Partial<React.ComponentProps<typeof TopBar>> = {}) {
  return render(
    <MemoryRouter>
      <TopBar kind="calendar" dateLabel="December 2026" view="Week" {...props} />
    </MemoryRouter>,
  );
}

/** Reports one fixed width for every observed element, as a narrow window would. */
function barWidth(width: number) {
  vi.stubGlobal('ResizeObserver', class {
    cb: ResizeObserverCallback;
    constructor(cb: ResizeObserverCallback) { this.cb = cb; }
    observe() { this.cb([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
    disconnect() {}
    unobserve() {}
  });
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('TopBar view switcher', () => {
  it('is a menu on a narrow bar that names the current view and switches to the one picked', async () => {
    barWidth(700);
    const onView = vi.fn();
    renderBar({ onView });
    expect(screen.queryByRole('radiogroup', { name: 'Calendar view' })).not.toBeInTheDocument();
    const trigger = screen.getByRole('button', { name: 'Calendar view: Week' });
    fireEvent.click(trigger);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    fireEvent.click(screen.getByRole('menuitem', { name: /Day/ }));
    expect(onView).toHaveBeenCalledWith('Day');
  });

  it('is the segmented control on a wide bar, with names free of key hints', () => {
    barWidth(1300);
    renderBar();
    expect(screen.getByRole('radio', { name: 'Month' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Calendar view:/ })).not.toBeInTheDocument();
  });
});

describe('TopBar AI control', () => {
  it('is a microphone button with no text-field prompt', () => {
    const onMic = vi.fn();
    renderBar({ onMic });
    const mic = screen.getByRole('button', { name: 'Ask AI by voice' });
    expect(mic).toHaveTextContent('');
    expect(screen.queryByText(/Ask AI…/)).not.toBeInTheDocument();
    fireEvent.click(mic);
    expect(onMic).toHaveBeenCalledTimes(1);
  });

  it('turns into a stop button while listening', () => {
    renderBar({ onMic: vi.fn(), micActive: true });
    expect(screen.getByRole('button', { name: 'Stop listening' })).toHaveAttribute('aria-pressed', 'true');
  });
});
