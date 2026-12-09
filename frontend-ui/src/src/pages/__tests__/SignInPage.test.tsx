// When you are already signed in, the one action names where it goes.

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../contexts/AccountContext', () => ({
  useAccount: () => ({
    account: { display_name: 'Sam', email: 'sam@example.com' },
    status: 'signedIn',
    signInEmail: vi.fn(), signUpEmail: vi.fn(), resetEmail: vi.fn(), signInOAuth: vi.fn(),
  }),
}));

import { SignInPage } from '../SignInPage';

function renderAt(url: string) {
  return render(<MemoryRouter initialEntries={[url]}><SignInPage /></MemoryRouter>);
}

describe('SignInPage when signed in', () => {
  it('offers "Open LoomAssist"', () => {
    renderAt('/auth/sign-in');
    expect(screen.getByRole('button', { name: 'Open LoomAssist' })).toBeInTheDocument();
  });

  it('offers "Back to setup" when it came from onboarding', () => {
    renderAt('/auth/sign-in?next=/onboarding');
    expect(screen.getByRole('button', { name: 'Back to setup' })).toBeInTheDocument();
  });
});
