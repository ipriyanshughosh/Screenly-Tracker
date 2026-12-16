import { resolveDomainCategory } from './categorization';
import {
  addDays,
  formatDuration,
  formatHourLabel,
  formatShortDate,
  getMonFirstWeekdayIndex,
  getPreviousPeriodKeys,
  getRangeDateKeys,
  getWeekDateKeys,
  pad2,
  toDateKey,
  WEEKDAY_SHORT_MON_FIRST,
} from './time';
import type {
  Category,
  DailyRecord,
  DateRangeMode,
  DomainMeta,
  FocusSchedule,
  TrackerSettings,
} from './types';

export interface StackedCategorySegment {
  categoryId: string;
  categoryName: string;
  color: string;
  seconds: number;
}

export interface StackedBarItem {
  key: string;
  label: string;
  subLabel?: string;
  totalSeconds: number;
  exceedsLimit: boolean;
  segments: StackedCategorySegment[];
}

export interface HeatmapCell {
  weekdayIndex: number; // 0=Mon..6=Sun
  weekdayLabel: string;
  hour: number; // 0..23
  seconds: number;
  level: 0 | 1 | 2 | 3 | 4;
  topDomain: string | null;
}

export interface CategoryBreakdownItem {
  category: Category;
  seconds: number;
  percentage: number;
}

export interface DonutArcSlice extends CategoryBreakdownItem {
  path: string;
  startAngle: number;
  endAngle: number;
  isFullCircle: boolean;
}

function polar(cx: number, cy: number, r: number, angleRad: number): [number, number] {
  return [
    Math.round((cx + r * Math.cos(angleRad)) * 100) / 100,
    Math.round((cy + r * Math.sin(angleRad)) * 100) / 100,
  ];
}

/**
 * Builds rounded-corner annular wedge SVG paths tightly bounded inside each slice's
 * angular sector so adjacent segments have slim uniform gaps and never overlap.
 */
export function computeDonutSlices(
  items: CategoryBreakdownItem[],
  totalSeconds: number,
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  gapPx = 1.4,
  cornerRadius = 2.5,
): DonutArcSlice[] {
  if (items.length === 0 || totalSeconds <= 0) return [];

  if (items.length === 1) {
    const path = [
      `M ${cx} ${cy - outerRadius}`,
      `A ${outerRadius} ${outerRadius} 0 1 1 ${cx} ${cy + outerRadius}`,
      `A ${outerRadius} ${outerRadius} 0 1 1 ${cx} ${cy - outerRadius}`,
      `M ${cx} ${cy - innerRadius}`,
      `A ${innerRadius} ${innerRadius} 0 1 0 ${cx} ${cy + innerRadius}`,
      `A ${innerRadius} ${innerRadius} 0 1 0 ${cx} ${cy - innerRadius}`,
      'Z',
    ].join(' ');
    return [
      {
        ...items[0],
        path,
        startAngle: -Math.PI / 2,
        endAngle: (Math.PI * 3) / 2,
        isFullCircle: true,
      },
    ];
  }

  const midRadius = (innerRadius + outerRadius) / 2;
  const thickness = outerRadius - innerRadius;
  let cursor = -Math.PI / 2;

  return items.map((item) => {
    const rawSpan = (item.seconds / totalSeconds) * Math.PI * 2;
    const a0 = cursor;
    const a1 = cursor + rawSpan;
    cursor = a1;

    const halfGap = Math.min(rawSpan * 0.22, gapPx / 2 / midRadius);
    const sa = a0 + halfGap;
    const ea = a1 - halfGap;
    const delta = Math.max(0.002, ea - sa);

    const cOut = Math.min(delta * 0.42, cornerRadius / outerRadius);
    const cIn = Math.min(delta * 0.42, cornerRadius / innerRadius);
    const cRad = Math.min(thickness * 0.44, cornerRadius);

    const pOuterStart = polar(cx, cy, outerRadius, sa + cOut);
    const pOuterEnd = polar(cx, cy, outerRadius, ea - cOut);
    const qOuterEnd = polar(cx, cy, outerRadius, ea);
    const pRightTop = polar(cx, cy, outerRadius - cRad, ea);
    const pRightBot = polar(cx, cy, innerRadius + cRad, ea);
    const qInnerEnd = polar(cx, cy, innerRadius, ea);
    const pInnerEnd = polar(cx, cy, innerRadius, ea - cIn);
    const pInnerStart = polar(cx, cy, innerRadius, sa + cIn);
    const qInnerStart = polar(cx, cy, innerRadius, sa);
    const pLeftBot = polar(cx, cy, innerRadius + cRad, sa);
    const pLeftTop = polar(cx, cy, outerRadius - cRad, sa);
    const qOuterStart = polar(cx, cy, outerRadius, sa);

    const largeOuter = ea - sa - 2 * cOut > Math.PI ? 1 : 0;
    const largeInner = ea - sa - 2 * cIn > Math.PI ? 1 : 0;

    const path = [
      `M ${pOuterStart[0]} ${pOuterStart[1]}`,
      `A ${outerRadius} ${outerRadius} 0 ${largeOuter} 1 ${pOuterEnd[0]} ${pOuterEnd[1]}`,
      `Q ${qOuterEnd[0]} ${qOuterEnd[1]} ${pRightTop[0]} ${pRightTop[1]}`,
      `L ${pRightBot[0]} ${pRightBot[1]}`,
      `Q ${qInnerEnd[0]} ${qInnerEnd[1]} ${pInnerEnd[0]} ${pInnerEnd[1]}`,
      `A ${innerRadius} ${innerRadius} 0 ${largeInner} 0 ${pInnerStart[0]} ${pInnerStart[1]}`,
      `Q ${qInnerStart[0]} ${qInnerStart[1]} ${pLeftBot[0]} ${pLeftBot[1]}`,
      `L ${pLeftTop[0]} ${pLeftTop[1]}`,
      `Q ${qOuterStart[0]} ${qOuterStart[1]} ${pOuterStart[0]} ${pOuterStart[1]}`,
      'Z',
    ].join(' ');

    return {
      ...item,
      path,
      startAngle: sa,
      endAngle: ea,
      isFullCircle: false,
    };
  });
}

export interface SiteUsageItem {
  key: string;
  domain: string;
  displayLabel: string;
  subLabel?: string;
  seconds: number;
  visits: number;
  avgSessionSeconds: number;
  percentageOfTotal: number;
  percentageOfMax: number;
  category: Category;
  favIconDataUri?: string;
  dailyLimitSeconds?: number | null;
}

export interface SmartHighlight {
  id: string;
  tone: 'positive' | 'warning' | 'neutral' | 'info';
  text: string;
}

export interface GoalStreakStats {
  currentStreakDays: number;
  longestStreakDays: number;
}

export interface ProductivityBreakdown {
  score: number | null; // 0..100 or null when neither productive nor distracting time exists
  productiveSeconds: number;
  neutralSeconds: number;
  distractingSeconds: number;
}

export interface DashboardAnalytics {
  dateKeys: string[];
  totalSeconds: number;
  dailyAverageSeconds: number;
  activeDaysCount: number;
  previousTotalSeconds: number;
  previousDailyAverageSeconds: number;
  deltaPercent: number | null;
  busiestDay: { dateKey: string; label: string; seconds: number } | null;
  mostUsedSite: SiteUsageItem | null;
  mostVisitedSite: SiteUsageItem | null;
  tabSwitchesTotal: number;
  streak: GoalStreakStats;
  productivity: ProductivityBreakdown;
  stackedBars: StackedBarItem[];
  heatmapMatrix: HeatmapCell[][];
  categoryBreakdown: CategoryBreakdownItem[];
  siteList: SiteUsageItem[];
  highlights: SmartHighlight[];
}

export function isScheduleActiveAt(schedule: FocusSchedule, nowMs = Date.now()): boolean {
  if (!schedule.enabled || schedule.days.length === 0 || schedule.blockedCategoryIds.length === 0) {
    return false;
  }
  const d = new Date(nowMs);
  const weekday = d.getDay(); // 0=Sun..6=Sat
  const minsNow = d.getHours() * 60 + d.getMinutes();

  if (schedule.startMinutes === schedule.endMinutes) {
    return schedule.days.includes(weekday);
  }

  if (schedule.startMinutes < schedule.endMinutes) {
    return (
      schedule.days.includes(weekday) &&
      minsNow >= schedule.startMinutes &&
      minsNow < schedule.endMinutes
    );
  }

  // Overnight schedule (e.g., 23:00 -> 06:00)
  const prevWeekday = (weekday + 6) % 7;
  if (minsNow >= schedule.startMinutes && schedule.days.includes(weekday)) {
    return true;
  }
  if (minsNow < schedule.endMinutes && schedule.days.includes(prevWeekday)) {
    return true;
  }
  return false;
}

export function formatMinutesOfDay(mins: number): string {
  const m = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad2(mm)} ${suffix}`;
}

export function formatScheduleWindow(startMinutes: number, endMinutes: number): string {
  return `${formatMinutesOfDay(startMinutes)} – ${formatMinutesOfDay(endMinutes)}`;
}

export function computeGoalStreak(
  recordsMap: Record<string, DailyRecord>,
  dailyLimitSeconds: number | null,
  todayKey = toDateKey(new Date()),
): GoalStreakStats {
  if (!dailyLimitSeconds || dailyLimitSeconds <= 0) {
    return { currentStreakDays: 0, longestStreakDays: 0 };
  }

  const dayTotals = new Map<string, number>();
  for (const [dateKey, rec] of Object.entries(recordsMap)) {
    const sum = Object.values(rec.domains ?? {}).reduce((acc, v) => acc + v, 0);
    if (sum > 0) dayTotals.set(dateKey, sum);
  }

  let currentStreakDays = 0;
  let cursor = dayTotals.has(todayKey) ? todayKey : addDays(todayKey, -1);
  for (let i = 0; i < 365; i++) {
    const secs = dayTotals.get(cursor);
    if (secs === undefined || secs > dailyLimitSeconds) {
      break;
    }
    currentStreakDays += 1;
    cursor = addDays(cursor, -1);
  }

  let longestStreakDays = currentStreakDays;
  let running = 0;
  let prevDate: string | null = null;
  const sortedDates = Array.from(dayTotals.keys()).sort();
  for (const d of sortedDates) {
    const secs = dayTotals.get(d)!;
    const isConsecutive = prevDate !== null && addDays(prevDate, 1) === d;
    if (secs <= dailyLimitSeconds) {
      running = isConsecutive ? running + 1 : 1;
      if (running > longestStreakDays) longestStreakDays = running;
    } else {
      running = 0;
    }
    prevDate = d;
  }

  return { currentStreakDays, longestStreakDays };
}

function aggregateRecords(
  dateKeys: string[],
  recordsMap: Record<string, DailyRecord>,
  settings: TrackerSettings,
  domainMeta: Record<string, DomainMeta> = {},
): {
  totalSeconds: number;
  activeDaysCount: number;
  tabSwitchesTotal: number;
  domainTotals: Record<string, number>;
  categoryTotals: Record<string, number>;
  dayTotals: Array<{ dateKey: string; seconds: number; categoryTotals: Record<string, number> }>;
  hourlyDomainTotals: Array<Record<string, number>>;
} {
  const domainTotals: Record<string, number> = {};
  const categoryTotals: Record<string, number> = {};
  const dayTotals: Array<{ dateKey: string; seconds: number; categoryTotals: Record<string, number> }> = [];
  const hourlyDomainTotals: Array<Record<string, number>> = Array.from({ length: 24 }, () => ({}));

  let totalSeconds = 0;
  let activeDaysCount = 0;
  let tabSwitchesTotal = 0;

  for (const dateKey of dateKeys) {
    const rec = recordsMap[dateKey];
    let daySum = 0;
    const dayCatTotals: Record<string, number> = {};

    if (rec) {
      tabSwitchesTotal += rec.tabSwitches ?? 0;

      const hasTitleEntries = settings.displayMode !== 'domain' && Object.keys(rec.titles ?? {}).length > 0;
      const coveredDomainSecs: Record<string, number> = {};

      if (hasTitleEntries) {
        for (const tVal of Object.values(rec.titles ?? {})) {
          if (!tVal || tVal.seconds <= 0) continue;
          coveredDomainSecs[tVal.domain] = (coveredDomainSecs[tVal.domain] ?? 0) + tVal.seconds;
          const cat = resolveDomainCategory(tVal.domain, settings, tVal.title);
          categoryTotals[cat.id] = (categoryTotals[cat.id] ?? 0) + tVal.seconds;
          dayCatTotals[cat.id] = (dayCatTotals[cat.id] ?? 0) + tVal.seconds;
        }
      }

      for (const [domain, secs] of Object.entries(rec.domains)) {
        if (secs <= 0) continue;
        daySum += secs;
        totalSeconds += secs;
        domainTotals[domain] = (domainTotals[domain] ?? 0) + secs;

        const residual = hasTitleEntries ? Math.max(0, secs - (coveredDomainSecs[domain] ?? 0)) : secs;
        if (residual > 0) {
          const cat = resolveDomainCategory(domain, settings, domainMeta[domain]?.lastTitle);
          categoryTotals[cat.id] = (categoryTotals[cat.id] ?? 0) + residual;
          dayCatTotals[cat.id] = (dayCatTotals[cat.id] ?? 0) + residual;
        }
      }

      for (const [hourStr, hourDomains] of Object.entries(rec.hours ?? {})) {
        const hour = Number(hourStr);
        if (Number.isNaN(hour) || hour < 0 || hour > 23) continue;
        const target = hourlyDomainTotals[hour];
        for (const [domain, secs] of Object.entries(hourDomains)) {
          if (secs > 0) {
            target[domain] = (target[domain] ?? 0) + secs;
          }
        }
      }
    }

    if (daySum > 0) activeDaysCount += 1;
    dayTotals.push({ dateKey, seconds: daySum, categoryTotals: dayCatTotals });
  }

  return {
    totalSeconds,
    activeDaysCount,
    tabSwitchesTotal,
    domainTotals,
    categoryTotals,
    dayTotals,
    hourlyDomainTotals,
  };
}

export function buildCategoryBreakdown(
  dateKeys: string[],
  recordsMap: Record<string, DailyRecord>,
  settings: TrackerSettings,
  domainMeta: Record<string, DomainMeta> = {},
): { totalSeconds: number; items: CategoryBreakdownItem[] } {
  const agg = aggregateRecords(dateKeys, recordsMap, settings, domainMeta);
  const items: CategoryBreakdownItem[] = settings.categories
    .map((cat) => {
      const secs = agg.categoryTotals[cat.id] ?? 0;
      return {
        category: cat,
        seconds: secs,
        percentage: agg.totalSeconds > 0 ? Math.round((secs / agg.totalSeconds) * 100) : 0,
      };
    })
    .filter((item) => item.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds);

  return { totalSeconds: agg.totalSeconds, items };
}

export function buildSiteUsageList(
  records: DailyRecord[],
  domainMeta: Record<string, DomainMeta>,
  settings: TrackerSettings,
): SiteUsageItem[] {
  const domainTotals: Record<string, number> = {};
  const domainVisits: Record<string, number> = {};
  const titleTotals: Record<string, { domain: string; title: string; seconds: number; visits: number }> = {};
  let totalSeconds = 0;

  for (const rec of records) {
    for (const [domain, secs] of Object.entries(rec.domains ?? {})) {
      if (secs <= 0) continue;
      totalSeconds += secs;
      domainTotals[domain] = (domainTotals[domain] ?? 0) + secs;
    }
    for (const [domain, count] of Object.entries(rec.visits ?? {})) {
      if (count > 0) {
        domainVisits[domain] = (domainVisits[domain] ?? 0) + count;
      }
    }
    for (const [tKey, tVal] of Object.entries(rec.titles ?? {})) {
      if (!tVal || tVal.seconds <= 0) continue;
      const prev = titleTotals[tKey];
      titleTotals[tKey] = {
        domain: tVal.domain,
        title: tVal.title,
        seconds: (prev?.seconds ?? 0) + tVal.seconds,
        visits: (prev?.visits ?? 0) + (tVal.visits ?? 0),
      };
    }
  }

  const useTitleEntries = settings.displayMode !== 'domain' && Object.keys(titleTotals).length > 0;

  if (useTitleEntries) {
    const coveredDomains = new Set(Object.values(titleTotals).map((t) => t.domain));
    const entries: Array<{ key: string; domain: string; title: string; seconds: number; visits: number }> =
      Object.entries(titleTotals).map(([key, val]) => ({ key, ...val }));

    for (const [domain, secs] of Object.entries(domainTotals)) {
      if (!coveredDomains.has(domain)) {
        entries.push({
          key: `${domain}::${domain}`,
          domain,
          title: domainMeta[domain]?.lastTitle || domain,
          seconds: secs,
          visits: domainVisits[domain] ?? 1,
        });
      }
    }

    entries.sort((a, b) => b.seconds - a.seconds);
    const maxSecs = entries[0]?.seconds ?? 0;

    return entries.map((entry) => {
      const category = resolveDomainCategory(entry.domain, settings, entry.title);
      const rule = settings.domainRules[entry.domain];
      const visits = entry.visits > 0 ? entry.visits : domainVisits[entry.domain] ?? 1;
      return {
        key: entry.key,
        domain: entry.domain,
        displayLabel: entry.title || entry.domain,
        subLabel: settings.displayMode === 'hybrid' ? entry.domain : undefined,
        seconds: entry.seconds,
        visits,
        avgSessionSeconds: visits > 0 ? Math.round(entry.seconds / visits) : Math.round(entry.seconds),
        percentageOfTotal: totalSeconds > 0 ? Math.round((entry.seconds / totalSeconds) * 100) : 0,
        percentageOfMax: maxSecs > 0 ? Math.round((entry.seconds / maxSecs) * 100) : 0,
        category,
        favIconDataUri: domainMeta[entry.domain]?.favIconDataUri,
        dailyLimitSeconds: rule?.dailyLimitSeconds ?? null,
      };
    });
  }

  const sortedDomains = Object.entries(domainTotals).sort((a, b) => b[1] - a[1]);
  const maxSiteSeconds = sortedDomains[0]?.[1] ?? 0;
  return sortedDomains.map(([domain, seconds]) => {
    const category = resolveDomainCategory(domain, settings, domainMeta[domain]?.lastTitle);
    const rule = settings.domainRules[domain];
    const visits = domainVisits[domain] ?? 1;
    return {
      key: domain,
      domain,
      displayLabel: domain,
      seconds,
      visits,
      avgSessionSeconds: visits > 0 ? Math.round(seconds / visits) : Math.round(seconds),
      percentageOfTotal: totalSeconds > 0 ? Math.round((seconds / totalSeconds) * 100) : 0,
      percentageOfMax: maxSiteSeconds > 0 ? Math.round((seconds / maxSiteSeconds) * 100) : 0,
      category,
      favIconDataUri: domainMeta[domain]?.favIconDataUri,
      dailyLimitSeconds: rule?.dailyLimitSeconds ?? null,
    };
  });
}

export function computeDashboardAnalytics(
  mode: DateRangeMode,
  anchorKey: string,
  recordsMap: Record<string, DailyRecord>,
  domainMeta: Record<string, DomainMeta>,
  settings: TrackerSettings,
  todayKey = toDateKey(new Date()),
): DashboardAnalytics {
  const dateKeys = getRangeDateKeys(mode, anchorKey);
  const prevKeys = getPreviousPeriodKeys(mode, anchorKey);

  const current = aggregateRecords(dateKeys, recordsMap, settings, domainMeta);
  const previous = aggregateRecords(prevKeys, recordsMap, settings, domainMeta);

  const elapsedDateKeys = dateKeys.filter((k) => k <= todayKey);
  const avgDenominator =
    mode === 'day'
      ? 1
      : current.activeDaysCount > 0
        ? Math.max(1, elapsedDateKeys.length > 0 ? elapsedDateKeys.length : current.activeDaysCount)
        : dateKeys.length;

  const dailyAverageSeconds = current.totalSeconds > 0 ? Math.round(current.totalSeconds / avgDenominator) : 0;

  const prevElapsedKeys = prevKeys.filter((k) => k <= todayKey);
  const prevAvgDenom =
    mode === 'day' ? 1 : Math.max(1, prevElapsedKeys.length > 0 ? prevElapsedKeys.length : prevKeys.length);
  const previousDailyAverageSeconds =
    previous.totalSeconds > 0 ? Math.round(previous.totalSeconds / prevAvgDenom) : 0;

  const deltaPercent =
    previousDailyAverageSeconds > 0
      ? Math.round(((dailyAverageSeconds - previousDailyAverageSeconds) / previousDailyAverageSeconds) * 100)
      : null;

  const categoryBreakdown: CategoryBreakdownItem[] = settings.categories
    .map((cat) => {
      const secs = current.categoryTotals[cat.id] ?? 0;
      return {
        category: cat,
        seconds: secs,
        percentage: current.totalSeconds > 0 ? Math.round((secs / current.totalSeconds) * 100) : 0,
      };
    })
    .filter((item) => item.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds);

  // Productivity Score breakdown
  let productiveSeconds = 0;
  let neutralSeconds = 0;
  let distractingSeconds = 0;
  for (const item of categoryBreakdown) {
    const val = item.category.valence ?? 'neutral';
    if (val === 'productive') productiveSeconds += item.seconds;
    else if (val === 'distracting') distractingSeconds += item.seconds;
    else neutralSeconds += item.seconds;
  }
  const scoredTotal = productiveSeconds + distractingSeconds;
  const productivity: ProductivityBreakdown = {
    score: scoredTotal > 0 ? Math.round((productiveSeconds / scoredTotal) * 100) : null,
    productiveSeconds,
    neutralSeconds,
    distractingSeconds,
  };

  const periodRecords = dateKeys
    .map((k) => recordsMap[k])
    .filter((r): r is DailyRecord => Boolean(r));
  const siteList = buildSiteUsageList(periodRecords, domainMeta, settings);
  const mostUsedSite = siteList[0] ?? null;
  const mostVisitedSite =
    [...siteList].sort((a, b) => b.visits - a.visits)[0] ?? null;

  const nonEmptyDays = current.dayTotals.filter((d) => d.seconds > 0).sort((a, b) => b.seconds - a.seconds);
  const topDay = nonEmptyDays[0] ?? null;
  const busiestDay = topDay
    ? {
        dateKey: topDay.dateKey,
        label:
          mode === 'week'
            ? WEEKDAY_SHORT_MON_FIRST[getMonFirstWeekdayIndex(topDay.dateKey)]
            : formatShortDate(topDay.dateKey),
        seconds: topDay.seconds,
      }
    : null;

  const limitSecs = settings.globalDailyLimitSeconds;
  let stackedBars: StackedBarItem[] = [];

  if (mode === 'day') {
    const dayRec = recordsMap[anchorKey];
    stackedBars = Array.from({ length: 24 }, (_, hour) => {
      const hourMap = dayRec?.hours?.[String(hour)] ?? {};
      const catBuckets: Record<string, number> = {};
      let hourTotal = 0;
      for (const [domain, secs] of Object.entries(hourMap)) {
        if (secs <= 0) continue;
        hourTotal += secs;
        const cat = resolveDomainCategory(domain, settings, domainMeta[domain]?.lastTitle);
        catBuckets[cat.id] = (catBuckets[cat.id] ?? 0) + secs;
      }
      const segments: StackedCategorySegment[] = settings.categories
        .filter((cat) => (catBuckets[cat.id] ?? 0) > 0)
        .map((cat) => ({
          categoryId: cat.id,
          categoryName: cat.name,
          color: cat.color,
          seconds: catBuckets[cat.id],
        }));

      return {
        key: `h-${hour}`,
        label: hour % 3 === 0 ? (hour === 0 ? '12a' : hour < 12 ? `${hour}a` : hour === 12 ? '12p' : `${hour - 12}p`) : '',
        subLabel: formatHourLabel(hour),
        totalSeconds: hourTotal,
        exceedsLimit: false,
        segments,
      };
    });
  } else {
    stackedBars = current.dayTotals.map((day) => {
      const segments: StackedCategorySegment[] = settings.categories
        .filter((cat) => (day.categoryTotals[cat.id] ?? 0) > 0)
        .map((cat) => ({
          categoryId: cat.id,
          categoryName: cat.name,
          color: cat.color,
          seconds: day.categoryTotals[cat.id],
        }));

      const label =
        mode === 'week'
          ? WEEKDAY_SHORT_MON_FIRST[getMonFirstWeekdayIndex(day.dateKey)]
          : String(Number(day.dateKey.split('-')[2]));

      return {
        key: day.dateKey,
        label,
        subLabel: formatShortDate(day.dateKey),
        totalSeconds: day.seconds,
        exceedsLimit: Boolean(limitSecs && limitSecs > 0 && day.seconds > limitSecs),
        segments,
      };
    });
  }

  const heatmapDateKeys = mode === 'day' ? getWeekDateKeys(anchorKey) : dateKeys;
  const rawHeatmap: Array<Array<{ seconds: number; domainSecs: Record<string, number> }>> = Array.from(
    { length: 7 },
    () => Array.from({ length: 24 }, () => ({ seconds: 0, domainSecs: {} })),
  );

  for (const dateKey of heatmapDateKeys) {
    const rec = recordsMap[dateKey];
    if (!rec?.hours) continue;
    const weekdayIdx = getMonFirstWeekdayIndex(dateKey);
    for (const [hourStr, domainMap] of Object.entries(rec.hours)) {
      const hour = Number(hourStr);
      if (Number.isNaN(hour) || hour < 0 || hour > 23) continue;
      const cell = rawHeatmap[weekdayIdx][hour];
      for (const [domain, secs] of Object.entries(domainMap)) {
        if (secs <= 0) continue;
        cell.seconds += secs;
        cell.domainSecs[domain] = (cell.domainSecs[domain] ?? 0) + secs;
      }
    }
  }

  let maxCellSecs = 0;
  for (let w = 0; w < 7; w++) {
    for (let h = 0; h < 24; h++) {
      if (rawHeatmap[w][h].seconds > maxCellSecs) {
        maxCellSecs = rawHeatmap[w][h].seconds;
      }
    }
  }

  const heatmapMatrix: HeatmapCell[][] = rawHeatmap.map((row, weekdayIndex) =>
    row.map((cell, hour) => {
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (cell.seconds > 0 && maxCellSecs > 0) {
        const ratio = cell.seconds / maxCellSecs;
        if (ratio >= 0.75) level = 4;
        else if (ratio >= 0.5) level = 3;
        else if (ratio >= 0.25) level = 2;
        else level = 1;
      }
      const topDomainEntry = Object.entries(cell.domainSecs).sort((a, b) => b[1] - a[1])[0];
      return {
        weekdayIndex,
        weekdayLabel: WEEKDAY_SHORT_MON_FIRST[weekdayIndex],
        hour,
        seconds: cell.seconds,
        level,
        topDomain: topDomainEntry?.[0] ?? null,
      };
    }),
  );

  const streak = computeGoalStreak(recordsMap, limitSecs, todayKey);

  // Smart Highlights
  const highlights: SmartHighlight[] = [];
  if (current.totalSeconds === 0) {
    highlights.push({
      id: 'empty',
      tone: 'neutral',
      text: 'No browsing activity recorded in this period yet.',
    });
  } else {
    if (limitSecs && limitSecs > 0 && mode !== 'day') {
      const overDays = current.dayTotals.filter((d) => d.seconds > limitSecs).length;
      const trackedDays = Math.max(1, current.activeDaysCount);
      highlights.push({
        id: 'limit-days',
        tone: overDays === 0 ? 'positive' : 'warning',
        text:
          overDays === 0
            ? `On track — 0 of ${trackedDays} active days exceeded your ${formatDuration(limitSecs)} limit`
            : `${overDays} of ${dateKeys.length} days exceeded your ${formatDuration(limitSecs)} daily limit`,
      });
    } else if (limitSecs && limitSecs > 0 && mode === 'day') {
      const over = current.totalSeconds > limitSecs;
      highlights.push({
        id: 'limit-day',
        tone: over ? 'warning' : 'positive',
        text: over
          ? `Exceeded your ${formatDuration(limitSecs)} daily goal by ${formatDuration(current.totalSeconds - limitSecs)}`
          : `${formatDuration(limitSecs - current.totalSeconds)} remaining inside your ${formatDuration(limitSecs)} daily goal`,
      });
    }

    if (categoryBreakdown.length > 0) {
      const topCat = categoryBreakdown[0];
      highlights.push({
        id: 'top-cat',
        tone: 'info',
        text: `${topCat.category.name} led with ${topCat.percentage}% of total time (${formatDuration(topCat.seconds)})`,
      });
    }

    if (mostVisitedSite && mostVisitedSite.visits >= 4) {
      const isMicroCheck = mostVisitedSite.avgSessionSeconds < 120;
      highlights.push({
        id: 'most-visited',
        tone: isMicroCheck && mostVisitedSite.category.valence === 'distracting' ? 'warning' : 'neutral',
        text: isMicroCheck
          ? `Frequent checks: ${mostVisitedSite.displayLabel} opened ${mostVisitedSite.visits}× (avg ${formatDuration(mostVisitedSite.avgSessionSeconds)}/visit)`
          : `Most visited: ${mostVisitedSite.displayLabel} (${mostVisitedSite.visits} opens · avg ${formatDuration(mostVisitedSite.avgSessionSeconds)})`,
      });
    }

    let peakHour = -1;
    let peakHourSecs = 0;
    current.hourlyDomainTotals.forEach((domMap, h) => {
      const sum = Object.values(domMap).reduce((acc, v) => acc + v, 0);
      if (sum > peakHourSecs) {
        peakHourSecs = sum;
        peakHour = h;
      }
    });

    if (peakHour >= 0 && peakHourSecs > 0) {
      const nextHourLabel = formatHourLabel((peakHour + 1) % 24);
      const perDayAvgPeak = mode === 'day' ? peakHourSecs : Math.round(peakHourSecs / avgDenominator);
      highlights.push({
        id: 'peak-hour',
        tone: 'neutral',
        text: `Peak active window: ${formatHourLabel(peakHour)} – ${nextHourLabel} (${formatDuration(perDayAvgPeak)}${mode === 'day' ? '' : '/day avg'})`,
      });
    }

    if (current.tabSwitchesTotal > 0) {
      const activeHours = Math.max(1, current.totalSeconds / 3600);
      const switchesPerHr = Math.round(current.tabSwitchesTotal / activeHours);
      highlights.push({
        id: 'tab-switches',
        tone: switchesPerHr > 25 ? 'warning' : 'neutral',
        text: `${current.tabSwitchesTotal} tab switches (~${switchesPerHr}/hr) across active browsing`,
      });
    }
  }

  return {
    dateKeys,
    totalSeconds: current.totalSeconds,
    dailyAverageSeconds,
    activeDaysCount: current.activeDaysCount,
    previousTotalSeconds: previous.totalSeconds,
    previousDailyAverageSeconds,
    deltaPercent,
    busiestDay,
    mostUsedSite,
    mostVisitedSite,
    tabSwitchesTotal: current.tabSwitchesTotal,
    streak,
    productivity,
    stackedBars,
    heatmapMatrix,
    categoryBreakdown,
    siteList,
    highlights: highlights.slice(0, 5),
  };
}
