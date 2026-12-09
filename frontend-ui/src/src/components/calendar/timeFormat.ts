export function shortTime(d: Date, locale?: string): string {
  const parts = new Intl.DateTimeFormat(locale ? [locale] : [], { hour: 'numeric', minute: '2-digit' }).formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? '';
  const period = get('dayPeriod');
  if (!period) return `${get('hour').padStart(2, '0')}:${get('minute')}`;
  const minute = get('minute');
  return `${get('hour')}${minute === '00' ? '' : `:${minute}`}${period.toLowerCase().replace(/[.\s]/g, '')}`;
}

export const FC_SHORT_TIME = { hour: 'numeric', minute: '2-digit', omitZeroMinute: true, meridiem: 'short' } as const;
