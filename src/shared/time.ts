import type { DateRangeMode } from './types';

export interface HourSlice {
  date: string; // YYYY-MM-DD local
  hour: number; // 0..23 local
  seconds: number;
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Formats a Date into local YYYY-MM-DD.
 */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Parses a local YYYY-MM-DD string into a local Date at 00:00:00.
 */
export function fromDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDays(dateKey: string, deltaDays: number): string {
  const d = fromDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toDateKey(d);
}

export function addMonths(dateKey: string, deltaMonths: number): string {
  const d = fromDateKey(dateKey);
  const origDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + deltaMonths);
  const daysInTargetMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(origDay, daysInTargetMonth));
  return toDateKey(d);
}

/**
 * Returns Monday (index 0) of the Mon-Sun week containing `dateKey`.
 */
export function getWeekStartKey(dateKey: string): string {
  const d = fromDateKey(dateKey);
  const day = d.getDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMon);
  return toDateKey(d);
}

export function getWeekDateKeys(anchorKey: string): string[] {
  const start = getWeekStartKey(anchorKey);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthDateKeys(anchorKey: string): string[] {
  const d = fromDateKey(anchorKey);
  const year = d.getFullYear();
  const month = d.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, i) => `${year}-${pad2(month + 1)}-${pad2(i + 1)}`);
}

export function getRangeDateKeys(mode: DateRangeMode, anchorKey: string): string[] {
  if (mode === 'day') return [anchorKey];
  if (mode === 'week') return getWeekDateKeys(anchorKey);
  return getMonthDateKeys(anchorKey);
}

export function shiftAnchorKey(mode: DateRangeMode, anchorKey: string, step: -1 | 1): string {
  if (mode === 'day') return addDays(anchorKey, step);
  if (mode === 'week') return addDays(anchorKey, step * 7);
  return addMonths(anchorKey, step);
}

export function getPreviousPeriodKeys(mode: DateRangeMode, anchorKey: string): string[] {
  const prevAnchor = shiftAnchorKey(mode, anchorKey, -1);
  return getRangeDateKeys(mode, prevAnchor);
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const WEEKDAY_SHORT_MON_FIRST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function getMonFirstWeekdayIndex(dateKey: string): number {
  const day = fromDateKey(dateKey).getDay();
  return day === 0 ? 6 : day - 1;
}

export function formatShortDate(dateKey: string): string {
  const d = fromDateKey(dateKey);
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
}

export function formatRangeLabel(mode: DateRangeMode, anchorKey: string, todayKey = toDateKey(new Date())): {
  primary: string;
  secondary: string;
} {
  if (mode === 'day') {
    const yesterdayKey = addDays(todayKey, -1);
    const d = fromDateKey(anchorKey);
    const primary =
      anchorKey === todayKey
        ? 'Today'
        : anchorKey === yesterdayKey
          ? 'Yesterday'
          : `${WEEKDAY_SHORT_MON_FIRST[getMonFirstWeekdayIndex(anchorKey)]}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
    return {
      primary,
      secondary: `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`,
    };
  }

  if (mode === 'week') {
    const currentWeekStart = getWeekStartKey(todayKey);
    const prevWeekStart = addDays(currentWeekStart, -7);
    const weekKeys = getWeekDateKeys(anchorKey);
    const startKey = weekKeys[0];
    const endKey = weekKeys[6];
    const startD = fromDateKey(startKey);
    const endD = fromDateKey(endKey);

    const primary =
      startKey === currentWeekStart
        ? 'This week'
        : startKey === prevWeekStart
          ? 'Last week'
          : `${formatShortDate(startKey)} – ${formatShortDate(endKey)}`;

    const sameMonth = startD.getMonth() === endD.getMonth() && startD.getFullYear() === endD.getFullYear();
    const secondary = sameMonth
      ? `${MONTH_SHORT[startD.getMonth()]} ${startD.getDate()} – ${endD.getDate()}, ${endD.getFullYear()}`
      : `${formatShortDate(startKey)} – ${formatShortDate(endKey)}, ${endD.getFullYear()}`;
    return { primary, secondary };
  }

  const d = fromDateKey(anchorKey);
  const todayD = fromDateKey(todayKey);
  const isCurrentMonth = d.getFullYear() === todayD.getFullYear() && d.getMonth() === todayD.getMonth();
  return {
    primary: isCurrentMonth ? 'This month' : `${MONTH_LONG[d.getMonth()]} ${d.getFullYear()}`,
    secondary: `${MONTH_LONG[d.getMonth()]} ${d.getFullYear()}`,
  };
}

/**
 * Splits a continuous [startMs, endMs] epoch interval into exact local-hour slices.
 * Guarantees accurate midnight & hour-boundary attribution.
 */
export function splitIntervalByHour(startMs: number, endMs: number): HourSlice[] {
  if (endMs <= startMs) return [];

  const slices: HourSlice[] = [];
  let cursor = startMs;

  while (cursor < endMs) {
    const curDate = new Date(cursor);
    const nextHourBoundary = new Date(
      curDate.getFullYear(),
      curDate.getMonth(),
      curDate.getDate(),
      curDate.getHours() + 1,
      0,
      0,
      0,
    ).getTime();

    const sliceEnd = Math.min(endMs, nextHourBoundary);
    const seconds = (sliceEnd - cursor) / 1000;
    if (seconds > 0) {
      slices.push({
        date: toDateKey(curDate),
        hour: curDate.getHours(),
        seconds,
      });
    }
    cursor = sliceEnd;
  }

  return slices;
}

export function formatDuration(totalSeconds: number, options?: { showSecondsUnderMinute?: boolean }): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  if (secs === 0) return '0m';

  const hours = Math.floor(secs / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const remSeconds = secs % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  if (options?.showSecondsUnderMinute === false) {
    return '<1m';
  }
  return `${remSeconds}s`;
}

export function formatCountdown(totalSeconds: number): string {
  const secs = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  const rem = secs % 60;
  if (hours > 0) {
    return `${hours}:${pad2(mins)}:${pad2(rem)}`;
  }
  return `${pad2(mins)}:${pad2(rem)}`;
}

export function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

export function formatHourCompact(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12a';
  if (h < 12) return `${h}a`;
  if (h === 12) return '12p';
  return `${h - 12}p`;
}

/**
 * Returns true strictly from December 1 (00:00:00) through December 31 (23:59:59) local time every year.
 */
export function isDecemberHolidaySeason(date: Date = new Date()): boolean {
  return date.getMonth() === 11;
}
