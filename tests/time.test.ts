import { describe, expect, it } from 'vitest';
import {
  addMonths,
  formatCountdown,
  formatDuration,
  formatRangeLabel,
  getWeekDateKeys,
  isDecemberHolidaySeason,
  splitIntervalByHour,
  toDateKey,
} from '../src/shared/time';

describe('time utilities', () => {
  it('splits an interval cleanly across hour and midnight boundaries', () => {
    const start = new Date(2026, 11, 12, 23, 58, 30, 0).getTime(); // Dec 12 23:58:30
    const end = new Date(2026, 11, 13, 0, 2, 15, 0).getTime(); // Dec 13 00:02:15

    const slices = splitIntervalByHour(start, end);
    expect(slices).toEqual([
      { date: '2026-12-12', hour: 23, seconds: 90 },
      { date: '2026-12-13', hour: 0, seconds: 135 },
    ]);
  });

  it('computes Mon-Sun week keys regardless of anchor weekday', () => {
    // 2026-12-13 is a Sunday; Mon-Sun week should be Dec 7 .. Dec 13
    const keys = getWeekDateKeys('2026-12-13');
    expect(keys).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
  });

  it('formats durations and countdowns accurately', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(1800)).toBe('30m');
    expect(formatDuration(3 * 3600 + 30 * 60)).toBe('3h 30m');
    expect(formatCountdown(125)).toBe('02:05');
  });

  it('formats current and previous week range labels', () => {
    const todayKey = toDateKey(new Date(2026, 11, 12));
    expect(formatRangeLabel('week', '2026-12-12', todayKey).primary).toBe('This week');
    expect(formatRangeLabel('week', '2026-12-05', todayKey).primary).toBe('Last week');
  });

  it('clamps month shifts on month-end dates without overflowing into the same or next month', () => {
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2024-03-31', -1)).toBe('2024-02-29');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-05-31', -1)).toBe('2026-04-30');
  });

  it('activates December holiday season strictly between Dec 1 and Dec 31 local time every year', () => {
    expect(isDecemberHolidaySeason(new Date(2026, 10, 30, 23, 59, 59))).toBe(false);
    expect(isDecemberHolidaySeason(new Date(2026, 11, 1, 0, 0, 0))).toBe(true);
    expect(isDecemberHolidaySeason(new Date(2026, 11, 13, 12, 0, 0))).toBe(true);
    expect(isDecemberHolidaySeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(true);
    expect(isDecemberHolidaySeason(new Date(2027, 0, 1, 0, 0, 0))).toBe(false);
  });
});
