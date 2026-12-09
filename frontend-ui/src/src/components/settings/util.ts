// Local helpers for the Settings / Sync / Onboarding surfaces. Platform and
// time labels come from lib/platform and lib/time.

/** Human platform name for the About card. */
export function platformLabel(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent ?? '';
  const p = navigator.platform ?? '';
  if (/Windows/i.test(ua) || /Win/i.test(p)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(ua) || /Mac/i.test(p)) return 'macOS';
  if (/Linux/i.test(ua) || /Linux/i.test(p)) return 'Linux';
  return p || 'Unknown';
}

/** Absolute, short: "Sep 30, 2:15 PM". */
export function shortDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Trigger a browser download for a Blob. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Open a URL in the system browser (Tauri opener) with a window.open fallback. */
export async function openExternal(url: string): Promise<void> {
  const inv = window.__TAURI_INTERNALS__?.invoke;
  if (inv) {
    try { await inv('plugin:opener|open_url', { url }); return; } catch { /* fall through */ }
  }
  window.open(url, '_blank', 'noopener');
}

/** Error → readable message for toasts and inline badges. */
export function errMessage(e: unknown, fallback = 'Something went wrong'): string {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === 'string' && e) return e;
  return fallback;
}

export function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}
