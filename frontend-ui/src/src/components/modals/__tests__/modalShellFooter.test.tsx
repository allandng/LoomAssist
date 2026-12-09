import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ModalShell, ModalFooter } from '../ModalShell';

function bodyOf(text: string): HTMLElement {
  return screen.getByText(text).parentElement as HTMLElement;
}

describe('ModalShell footer', () => {
  it.each(['dialog', 'sheet'] as const)('keeps the %s footer out of the scrolling body', variant => {
    render(
      <ModalShell title="Edit event" variant={variant} onClose={() => {}}>
        <p>Long form</p>
        <ModalFooter left={<button type="button">Delete</button>}>
          <button type="button">Save</button>
        </ModalFooter>
      </ModalShell>,
    );
    const body = bodyOf('Long form');
    expect(body.contains(screen.getByRole('button', { name: 'Save' }))).toBe(false);
    expect(body.contains(screen.getByRole('button', { name: 'Delete' }))).toBe(false);
    expect(screen.getByRole('dialog').contains(screen.getByRole('button', { name: 'Save' }))).toBe(true);
  });

  it('keeps the footer before the discard bar so both stay at the bottom', () => {
    render(
      <ModalShell title="Edit event" onClose={() => {}} confirmOnClose>
        <p>Long form</p>
        <ModalFooter><button type="button">Save</button></ModalFooter>
      </ModalShell>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    const bar = screen.getByRole('alertdialog', { name: 'Discard changes?' });
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
