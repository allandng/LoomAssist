import { describe, expect, it } from 'vitest';
import { createPortal } from 'react-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { Menu } from '../Menu';
import { bodyTokens, readSource, withTokens } from '../../../styles/__tests__/themeCascade';

const tokens = bodyTokens(readSource('../../../styles/tokens.css', import.meta.url), 'dark');
const z = (name: string) => Number(tokens[name]);

/** The resolved z-index a stylesheet gives `.className`. */
function zIndexOf(sheet: string, className: string): number {
  const css = readSource(sheet, import.meta.url).replace(/\/\*[\s\S]*?\*\//g, '');
  const body = new RegExp(`\\.${className}\\s*\\{([^}]*)\\}`).exec(css)![1];
  return Number(withTokens(/z-index:\s*([^;]+)/.exec(body)![1].trim(), tokens));
}

// jsdom cannot paint, so the stacking order is checked as the browser decides it:
// the higher z-index wins, and at equal z-index the later element in the document.
describe('a floating surface opened inside a sheet or dialog sits on top of it', () => {
  const surfaces = [
    ['Menu', zIndexOf('../Menu.module.css', 'menu')],
    ['Popover', zIndexOf('../Menu.module.css', 'popover')],
    ['Tooltip', zIndexOf('../Controls.module.css', 'tip')],
  ] as const;

  for (const [name, value] of surfaces) {
    it(`${name} is above a sheet, at least the dialog layer, and below the command palette`, () => {
      expect(value).toBeGreaterThan(z('--z-sheet'));
      expect(value).toBeGreaterThanOrEqual(z('--z-modal'));
      expect(value).toBeLessThan(z('--z-palette'));
    });
  }

  it('a menu opened from a dialog comes after the dialog in the document, so it wins the tie', () => {
    function DialogWithMenu() {
      return createPortal(
        <div role="dialog" aria-label="Editor">
          <Menu
            items={[{ id: 'template', label: 'Save as template' }]}
            trigger={p => <button ref={p.ref} onClick={p.toggle} aria-haspopup={p['aria-haspopup']} aria-expanded={p['aria-expanded']}>More actions</button>}
          />
        </div>,
        document.body,
      );
    }
    render(<DialogWithMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    const dialog = screen.getByRole('dialog', { name: 'Editor' });
    const menu = screen.getByRole('menu');
    expect(dialog.contains(menu)).toBe(false);
    expect(dialog.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
