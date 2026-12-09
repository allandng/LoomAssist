// A nav item's shortcut key is a hint, not part of its name. It must not read
// as a count next to the Inbox badge.

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Sidebar } from '../Sidebar';

describe('Sidebar shortcut hints', () => {
  it('keeps the key out of the item name', () => {
    render(<Sidebar active="home" onNavigate={() => {}} inboxCount={7} />);
    expect(screen.getByRole('button', { name: 'Calendar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inbox, 7 items' })).toBeInTheDocument();
  });

  it('names the key in the tooltip', () => {
    render(<Sidebar active="home" onNavigate={() => {}} />);
    expect(screen.getByRole('button', { name: 'Calendar' })).toHaveAttribute('title', expect.stringMatching(/^Calendar \(.+\)$/));
  });
});
