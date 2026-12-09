import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ImportShareMenu } from '../ImportShareMenu';

describe('the panel footer is one "Import and share" row (CA16)', () => {
  it('offers the three actions from one menu', () => {
    const on = { onImportICS: vi.fn(), onScanSyllabus: vi.fn(), onAvailability: vi.fn() };
    render(<ImportShareMenu {...on} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Import and share/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Scan a syllabus/ }));
    expect(on.onScanSyllabus).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Import and share/ }));
    expect(screen.getByRole('menuitem', { name: /Import an .ics file/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Share availability/ })).toBeInTheDocument();
  });
});
