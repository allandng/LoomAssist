import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../contexts/AccountContext', () => ({
  useAccount: () => ({ account: null, status: 'local', error: null }),
}));

import { AccountSettingsPage } from '../AccountSettingsPage';

const NO_NAME = 'Using LoomAssist without an account';

function renderPage() {
  return render(<MemoryRouter initialEntries={['/settings/account']}><AccountSettingsPage /></MemoryRouter>);
}

/** The local profile card is a region named by its title: the saved name, or NO_NAME. */
function profileCard(name: string) {
  return screen.getByRole('region', { name });
}

function save(name: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Display name' }), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
}

beforeEach(() => {
  localStorage.clear();
});

describe('AccountSettingsPage profile avatar in local mode', () => {
  it('shows the person glyph and no initials when no name is saved', () => {
    renderPage();
    const card = profileCard(NO_NAME);
    expect(card.querySelector('svg')).not.toBeNull();
    expect(within(card).queryByText('·')).toBeNull();
  });

  it('shows the initials of a saved name', () => {
    localStorage.setItem('loom_user_name', 'Ada Lovelace');
    renderPage();
    const card = profileCard('Ada Lovelace');
    expect(within(card).getByText('AL')).toBeInTheDocument();
    expect(card.querySelector('svg')).toBeNull();
  });

  it('switches to initials when a name is saved and back to the glyph when it is cleared', () => {
    renderPage();
    save('Grace Hopper');
    expect(within(profileCard('Grace Hopper')).getByText('GH')).toBeInTheDocument();

    save('');
    const card = profileCard(NO_NAME);
    expect(within(card).queryByText('GH')).toBeNull();
    expect(card.querySelector('svg')).not.toBeNull();
  });
});
