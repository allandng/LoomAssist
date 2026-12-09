import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '../ErrorBoundary';
import { logger } from '../../../lib/logger';

vi.mock('../../../lib/logger', () => ({ logger: { error: vi.fn() } }));

function Broken(): never {
  throw new Error('render failed');
}

/** The Shell's shape: navigation outside the boundary, the routed page inside it. */
function Shell() {
  const { pathname } = useLocation();
  return (
    <>
      <nav><Link to="/home">Home</Link></nav>
      <ErrorBoundary scope="page" resetKey={pathname}>
        <Routes>
          <Route path="/calendar" element={<Broken />} />
          <Route path="/home" element={<p>Home page</p>} />
        </Routes>
      </ErrorBoundary>
    </>
  );
}

// React reports every caught render error on console.error as well.
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.mocked(logger.error).mockClear(); });

describe('ErrorBoundary', () => {
  it('replaces a page that fails to render and keeps the navigation', () => {
    render(<MemoryRouter initialEntries={['/calendar']}><Shell /></MemoryRouter>);

    expect(screen.getByText('This page could not be shown')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(logger.error).toHaveBeenCalledWith('Render error', expect.objectContaining({ scope: 'page', message: 'render failed' }));
  });

  it('shows the next page after a route change', () => {
    render(<MemoryRouter initialEntries={['/calendar']}><Shell /></MemoryRouter>);
    fireEvent.click(screen.getByRole('link', { name: 'Home' }));

    expect(screen.getByText('Home page')).toBeInTheDocument();
    expect(screen.queryByText('This page could not be shown')).toBeNull();
  });

  it('shows the message in place of the whole app when the shell fails, and Reload reloads', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    try {
      render(<ErrorBoundary scope="app"><Broken /></ErrorBoundary>);

      expect(screen.getByText('LoomAssist could not be shown')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
      expect(reload).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
