import { describe, expect, it } from 'vitest';
import { shortTime } from '../timeFormat';
import { at } from './fixtures';

describe('one short time format for pills, agenda and axis (CA17)', () => {
  it('12-hour locales read like the axis: 9am, 9:30am, 12pm', () => {
    expect(shortTime(at(2026, 12, 9, 9), 'en-US')).toBe('9am');
    expect(shortTime(at(2026, 12, 9, 9, 30), 'en-US')).toBe('9:30am');
    expect(shortTime(at(2026, 12, 9, 12), 'en-US')).toBe('12pm');
  });

  it('24-hour locales keep hours and minutes', () => {
    expect(shortTime(at(2026, 12, 9, 9), 'en-GB')).toBe('09:00');
    expect(shortTime(at(2026, 12, 9, 17, 30), 'de-DE')).toBe('17:30');
  });
});
