import { buildSiteUsageList, computeGoalStreak, type CategoryBreakdownItem, type SiteUsageItem } from './analytics';
import { resolveDomainCategory } from './categorization';
import { addDays, formatShortDate, fromDateKey, getRangeDateKeys } from './time';
import type { DailyRecord, DomainMeta, TrackerSettings } from './types';

export type ReportCardPreset = 'day' | 'week' | 'month' | 'year' | 'custom';

export interface ReportCardMetrics {
  preset: ReportCardPreset;
  startDateKey: string;
  endDateKey: string;
  rangeLabel: string;
  totalSeconds: number;
  dailyAverageSeconds: number;
  activeDaysCount: number;
  totalDaysCount: number;
  productivityScore: number | null;
  productiveSeconds: number;
  distractingSeconds: number;
  neutralSeconds: number;
  streak: number;
  busiestDay: { dateKey: string; label: string; seconds: number } | null;
  categoryBreakdown: CategoryBreakdownItem[];
  topSites: SiteUsageItem[];
  archetype: { title: string; subtitle: string };
}

function buildYearDateKeys(todayKey: string): string[] {
  const yearStart = `${todayKey.slice(0, 4)}-01-01`;
  return buildCustomDateKeys(yearStart, todayKey);
}

export function buildCustomDateKeys(fromKey: string, toKey: string): string[] {
  if (!fromKey || !toKey) return [];
  const start = fromKey <= toKey ? fromKey : toKey;
  const end = fromKey <= toKey ? toKey : fromKey;
  const keys: string[] = [];
  let cursor = start;
  const MAX_DAYS = 730;
  while (cursor <= end && keys.length < MAX_DAYS) {
    keys.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return keys;
}

function resolveMindfulArchetype(
  totalSeconds: number,
  productivityScore: number | null,
  streak: number,
): { title: string; subtitle: string } {
  if (totalSeconds < 300) {
    return {
      title: 'Mindful Starter',
      subtitle: 'Building awareness one local session at a time',
    };
  }
  if (productivityScore !== null && productivityScore >= 75) {
    return {
      title: 'Deep Work Architect',
      subtitle: 'High-signal focus across productive workflows',
    };
  }
  if (streak >= 5) {
    return {
      title: 'Consistent Navigator',
      subtitle: `${streak}-day streak staying aligned with daily limits`,
    };
  }
  if (productivityScore !== null && productivityScore >= 45) {
    return {
      title: 'Balanced Explorer',
      subtitle: 'Healthy mix of deep focus and mindful breaks',
    };
  }
  return {
    title: 'Digital Observer',
    subtitle: 'Tracking browser habits with zero cloud leaks',
  };
}

export function computeReportCardMetrics(
  preset: ReportCardPreset,
  todayKey: string,
  customFrom: string,
  customTo: string,
  recordsMap: Record<string, DailyRecord>,
  domainMeta: Record<string, DomainMeta>,
  settings: TrackerSettings,
): ReportCardMetrics {
  let dateKeys: string[];
  if (preset === 'day') {
    dateKeys = [todayKey];
  } else if (preset === 'week') {
    dateKeys = getRangeDateKeys('week', todayKey);
  } else if (preset === 'month') {
    dateKeys = getRangeDateKeys('month', todayKey);
  } else if (preset === 'year') {
    dateKeys = buildYearDateKeys(todayKey);
  } else {
    dateKeys = buildCustomDateKeys(customFrom || todayKey, customTo || todayKey);
    if (dateKeys.length === 0) dateKeys = [todayKey];
  }

  const startDateKey = dateKeys[0];
  const endDateKey = dateKeys[dateKeys.length - 1];

  const categoryTotals: Record<string, number> = {};
  const dayTotals: Array<{ dateKey: string; seconds: number }> = [];
  let totalSeconds = 0;
  let activeDaysCount = 0;

  const periodRecords: DailyRecord[] = [];
  for (const key of dateKeys) {
    const rec = recordsMap[key];
    if (!rec) {
      dayTotals.push({ dateKey: key, seconds: 0 });
      continue;
    }
    periodRecords.push(rec);
    let daySecs = 0;
    for (const [domain, secs] of Object.entries(rec.domains ?? {})) {
      if (secs <= 0) continue;
      daySecs += secs;
      const cat = resolveDomainCategory(domain, settings, domainMeta[domain]?.lastTitle);
      categoryTotals[cat.id] = (categoryTotals[cat.id] ?? 0) + secs;
    }
    if (daySecs > 0) activeDaysCount += 1;
    totalSeconds += daySecs;
    dayTotals.push({ dateKey: key, seconds: daySecs });
  }

  const elapsedCount = Math.max(1, dateKeys.filter((k) => k <= todayKey).length);
  const dailyAverageSeconds =
    preset === 'day'
      ? totalSeconds
      : totalSeconds > 0
        ? Math.round(totalSeconds / Math.max(1, activeDaysCount > 0 ? Math.min(elapsedCount, dateKeys.length) : dateKeys.length))
        : 0;

  const categoryBreakdown: CategoryBreakdownItem[] = settings.categories
    .map((cat) => {
      const secs = categoryTotals[cat.id] ?? 0;
      return {
        category: cat,
        seconds: secs,
        percentage: totalSeconds > 0 ? Math.round((secs / totalSeconds) * 100) : 0,
      };
    })
    .filter((item) => item.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds);

  let productiveSeconds = 0;
  let distractingSeconds = 0;
  let neutralSeconds = 0;
  for (const item of categoryBreakdown) {
    const val = item.category.valence ?? 'neutral';
    if (val === 'productive') productiveSeconds += item.seconds;
    else if (val === 'distracting') distractingSeconds += item.seconds;
    else neutralSeconds += item.seconds;
  }
  const scored = productiveSeconds + distractingSeconds;
  const productivityScore = scored > 0 ? Math.round((productiveSeconds / scored) * 100) : null;

  const topSites = buildSiteUsageList(periodRecords, domainMeta, settings).slice(0, 5);
  const busiestRaw = [...dayTotals].filter((d) => d.seconds > 0).sort((a, b) => b.seconds - a.seconds)[0] ?? null;
  const busiestDay = busiestRaw
    ? {
        dateKey: busiestRaw.dateKey,
        label: formatShortDate(busiestRaw.dateKey),
        seconds: busiestRaw.seconds,
      }
    : null;

  const limitSecs =
    settings.globalDailyLimitSeconds && settings.globalDailyLimitSeconds > 0
      ? settings.globalDailyLimitSeconds
      : null;
  const streak = computeGoalStreak(recordsMap, limitSecs, todayKey).currentStreakDays;

  let rangeLabel: string;
  if (startDateKey === endDateKey) {
    const d = fromDateKey(startDateKey);
    rangeLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } else {
    const s = fromDateKey(startDateKey);
    const e = fromDateKey(endDateKey);
    const sameYear = s.getFullYear() === e.getFullYear();
    const sFmt = s.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
    const eFmt = e.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    rangeLabel = `${sFmt} — ${eFmt}`;
  }

  return {
    preset,
    startDateKey,
    endDateKey,
    rangeLabel,
    totalSeconds,
    dailyAverageSeconds,
    activeDaysCount,
    totalDaysCount: dateKeys.length,
    productivityScore,
    productiveSeconds,
    distractingSeconds,
    neutralSeconds,
    streak,
    busiestDay,
    categoryBreakdown,
    topSites,
    archetype: resolveMindfulArchetype(totalSeconds, productivityScore, streak),
  };
}
