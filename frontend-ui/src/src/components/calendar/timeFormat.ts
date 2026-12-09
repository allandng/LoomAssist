/**
 * The calendar's one short time format, shared by pills, the agenda and the
 * time axis. In a 12-hour locale it reads like the axis: "9am", "9:30am",
 * "12pm". In a 24-hour locale it keeps hours and minutes: "09:00", "17:30".
 */
export function shortTime(d: Date, locale?: string): string {
  const parts = new Intl.DateTimeFormat(locale ? [locale] : [], { hour: 'numeric', minute: '2-digit' }).formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? '';
  const period = get('dayPeriod');
  if (!period) return `${get('hour').padStart(2, '0')}:${get('minute')}`;
  const minute = get('minute');
  return `${get('hour')}${minute === '00' ? '' : `:${minute}`}${period.toLowerCase().replace(/[.\s]/g, '')}`;
}

/** FullCalendar's matching format for agenda times and the axis. */
export const FC_SHORT_TIME = { hour: 'numeric', minute: '2-digit', omitZeroMinute: true, meridiem: 'short' } as const;
