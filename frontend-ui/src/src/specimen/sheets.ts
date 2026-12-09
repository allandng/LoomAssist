export const SHEETS = [
  { name: 'type', title: 'Type', summary: 'Every text step, the weights in use, the mono face, body copy and figures.' },
  { name: 'color', title: 'Color', summary: 'Surfaces with ink, borders, accent, semantic colors, timeline hues and the focus ring.' },
  { name: 'form', title: 'Form', summary: 'Radius, elevation, spacing, motion, and control and row heights.' },
  { name: 'controls', title: 'Controls', summary: 'Buttons, icon buttons, inputs, selects, switches, checkboxes and fields.' },
  { name: 'display', title: 'Display', summary: 'Cards, headers, sections, empty states, stats, rows, tabs, badges and progress.' },
  { name: 'overlays', title: 'Overlays', summary: 'A menu, a popover, and the confirm and prompt dialogs.' },
] as const;

export type SheetName = (typeof SHEETS)[number]['name'];

/** A surface the overlays sheet opens on load, from `?open=`. */
export type OpenSurface = 'menu' | 'popover';

export function readSheet(search: string): SheetName | null {
  const name = new URLSearchParams(search).get('sheet');
  return SHEETS.find(s => s.name === name)?.name ?? null;
}

export function readOpen(search: string): OpenSurface | null {
  const open = new URLSearchParams(search).get('open');
  return open === 'menu' || open === 'popover' ? open : null;
}
