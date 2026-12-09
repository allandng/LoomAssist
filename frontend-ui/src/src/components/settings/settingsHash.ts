// Hash ↔ section-id helpers shared by the Settings page and its nav.

/* Hash → element id. Legacy anchors keep working (#lan-sync, #cloud-sync, #data). */
const HASH_ALIASES: Record<string, string> = {
  keyboard: 'keybindings',
  shortcuts: 'keybindings',
  backup: 'data',
};

/* Which nav item a given hash belongs to (sub-anchors roll up to their section). */
export const HASH_TO_NAV: Record<string, string> = {
  appearance: 'appearance',
  keybindings: 'keybindings',
  notifications: 'notifications',
  data: 'data', logs: 'data',
  sync: 'sync', 'lan-sync': 'sync', 'cloud-sync': 'sync', subscriptions: 'sync',
  advanced: 'advanced', about: 'advanced',
};

export function resolveSettingsHash(hash: string): string {
  const h = hash.replace(/^#/, '');
  return HASH_ALIASES[h] ?? h;
}

/**
 * The element id of the section a hash names. It never equals the hash: on a
 * fresh load the browser scrolls to an element whose id matches the hash, and
 * that scroll moves the document too, hiding the top bar.
 */
export function settingsSectionId(hash: string): string {
  return `settings-${resolveSettingsHash(hash)}`;
}

/** Gap left above a section after scrolling to it (--space-6). */
const SCROLL_GAP = 24;

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (overflowY === 'auto' || overflowY === 'scroll') return p;
  }
  return null;
}

/**
 * Scrolls only the settings page's own container. scrollIntoView also scrolls
 * every ancestor, including the app frame, which hid the top bar.
 */
export function scrollToSettingsHash(hash: string): void {
  const el = document.getElementById(settingsSectionId(hash));
  const scroller = el && scrollParent(el);
  if (!el || !scroller) return;
  const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - SCROLL_GAP;
  scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}
