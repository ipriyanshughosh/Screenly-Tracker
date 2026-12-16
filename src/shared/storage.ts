import { browser } from './browserApi';
import { cleanPageTitle, makeTitleEntryKey, resolveDomainCategory } from './categorization';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_BREAK_REMINDER,
  DEFAULT_CATEGORIES,
  DEFAULT_FOCUS_STATE,
  DEFAULT_LIVE_SESSION,
  DEFAULT_SETTINGS,
  MAX_DOMAIN_META_ENTRIES,
  MAX_FAVICON_DATA_URI_LENGTH,
  RETENTION_OPTIONS,
  STORAGE_KEYS,
} from './constants';
import {
  idbClearAll,
  idbDeleteRecordsByDateKeys,
  idbGetAllDailyRecords,
  idbGetAllDomainMeta,
  idbPutDailyRecords,
  idbPutDomainMetaBulk,
} from './db';
import { normalizeDashboardOrder, resolveHolidayPreferences } from './theme';
import { addDays, formatDuration, toDateKey, type HourSlice } from './time';
import type {
  Category,
  DailyRecord,
  DailySummary,
  DataRetentionPeriod,
  DomainMeta,
  FocusState,
  LimitOverride,
  LiveSession,
  LocalBackupPayload,
  TrackerSettings,
} from './types';

function mergeBuiltInCategories(saved: Category[] | undefined): Category[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  }
  const defaultMap = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
  const existingIds = new Set(saved.map((c) => c.id));
  const merged: Category[] = saved.map((c) => ({
    ...c,
    valence: c.valence ?? defaultMap.get(c.id)?.valence ?? 'neutral',
  }));
  const otherIdx = merged.findIndex((c) => c.id === 'other');
  const missingDefaults = DEFAULT_CATEGORIES.filter((def) => !existingIds.has(def.id)).map((c) => ({
    ...c,
  }));
  if (missingDefaults.length > 0) {
    if (otherIdx >= 0) {
      merged.splice(otherIdx, 0, ...missingDefaults);
    } else {
      merged.push(...missingDefaults);
    }
  }
  return merged;
}

function mergeSettings(raw: Partial<TrackerSettings> | undefined): TrackerSettings {
  if (!raw) return structuredClone(DEFAULT_SETTINGS);
  const categories = mergeBuiltInCategories(raw.categories);
  const isLegacyV1Settings = !raw.settingsVersion || raw.settingsVersion < 2;
  const legacyUntouchedLimit = isLegacyV1Settings && raw.globalDailyLimitSeconds === 12600;

  return {
    settingsVersion: 2,
    trackingPaused: typeof raw.trackingPaused === 'boolean' ? raw.trackingPaused : DEFAULT_SETTINGS.trackingPaused,
    globalDailyLimitSeconds: legacyUntouchedLimit
      ? null
      : raw.globalDailyLimitSeconds === null || typeof raw.globalDailyLimitSeconds === 'number'
        ? raw.globalDailyLimitSeconds
        : DEFAULT_SETTINGS.globalDailyLimitSeconds,
    idleThresholdSeconds:
      typeof raw.idleThresholdSeconds === 'number' && raw.idleThresholdSeconds >= 15
        ? raw.idleThresholdSeconds
        : DEFAULT_SETTINGS.idleThresholdSeconds,
    continueOnMedia: typeof raw.continueOnMedia === 'boolean' ? raw.continueOnMedia : DEFAULT_SETTINGS.continueOnMedia,
    focusDefaultMinutes:
      typeof raw.focusDefaultMinutes === 'number' && raw.focusDefaultMinutes >= 1
        ? raw.focusDefaultMinutes
        : DEFAULT_SETTINGS.focusDefaultMinutes,
    focusBreakMinutes:
      typeof raw.focusBreakMinutes === 'number' && raw.focusBreakMinutes >= 1
        ? raw.focusBreakMinutes
        : DEFAULT_SETTINGS.focusBreakMinutes,
    focusBlockedCategoryIds: Array.isArray(raw.focusBlockedCategoryIds)
      ? raw.focusBlockedCategoryIds
      : [...DEFAULT_SETTINGS.focusBlockedCategoryIds],
    focusSchedules: Array.isArray(raw.focusSchedules) ? raw.focusSchedules : [],
    breakReminder: {
      enabled:
        typeof raw.breakReminder?.enabled === 'boolean'
          ? raw.breakReminder.enabled
          : DEFAULT_BREAK_REMINDER.enabled,
      intervalMinutes:
        typeof raw.breakReminder?.intervalMinutes === 'number' &&
        raw.breakReminder.intervalMinutes >= 5
          ? raw.breakReminder.intervalMinutes
          : DEFAULT_BREAK_REMINDER.intervalMinutes,
      delivery: raw.breakReminder?.delivery === 'system' ? 'system' : 'in_page',
    },
    mindfulPauseSeconds:
      typeof raw.mindfulPauseSeconds === 'number' && raw.mindfulPauseSeconds >= 0
        ? raw.mindfulPauseSeconds
        : DEFAULT_SETTINGS.mindfulPauseSeconds,
    ignoreDomains: Array.isArray(raw.ignoreDomains) ? raw.ignoreDomains : [...DEFAULT_SETTINGS.ignoreDomains],
    categories,
    domainRules: raw.domainRules && typeof raw.domainRules === 'object' ? raw.domainRules : {},
    keywordRules: Array.isArray(raw.keywordRules) ? raw.keywordRules : [],
    displayMode:
      raw.displayMode === 'domain' || raw.displayMode === 'title' || raw.displayMode === 'hybrid'
        ? raw.displayMode
        : DEFAULT_SETTINGS.displayMode,
    retentionPeriod:
      raw.retentionPeriod === '30d' ||
      raw.retentionPeriod === '90d' ||
      raw.retentionPeriod === '365d' ||
      raw.retentionPeriod === 'forever'
        ? raw.retentionPeriod
        : DEFAULT_SETTINGS.retentionPeriod,
    appearance: (() => {
      const baseAppearance = {
        theme: (raw.appearance?.theme === 'light' ? 'light' : 'oled') as 'oled' | 'light',
        accent: raw.appearance?.accent ?? DEFAULT_APPEARANCE.accent,
        holidayHatEnabled:
          typeof raw.appearance?.holidayHatEnabled === 'boolean'
            ? raw.appearance.holidayHatEnabled
            : true,
        holidaySnowEnabled:
          typeof raw.appearance?.holidaySnowEnabled === 'boolean'
            ? raw.appearance.holidaySnowEnabled
            : true,
        holidaySeasonYear: raw.appearance?.holidaySeasonYear,
        dashboardCardOrder: normalizeDashboardOrder(raw.appearance?.dashboardCardOrder),
      };
      const resolvedHoliday = resolveHolidayPreferences(baseAppearance);
      if (resolvedHoliday.inSeason) {
        return {
          ...baseAppearance,
          holidayHatEnabled: resolvedHoliday.hatEnabled,
          holidaySnowEnabled: resolvedHoliday.snowEnabled,
          holidaySeasonYear: resolvedHoliday.seasonYear,
        };
      }
      return baseAppearance;
    })(),
  };
}

export async function getSettings(): Promise<TrackerSettings> {
  const res = await browser.storage.local.get(STORAGE_KEYS.SETTINGS);
  return mergeSettings(res[STORAGE_KEYS.SETTINGS] as Partial<TrackerSettings> | undefined);
}

export async function saveSettings(settings: TrackerSettings): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
}

function toSummariesMap(records: Record<string, DailyRecord>): Record<string, DailySummary> {
  const summaries: Record<string, DailySummary> = {};
  for (const [dateKey, rec] of Object.entries(records)) {
    const totalSeconds = Object.values(rec.domains ?? {}).reduce((acc, v) => acc + v, 0);
    summaries[dateKey] = {
      date: dateKey,
      totalSeconds: Math.round(totalSeconds * 100) / 100,
      domains: rec.domains ?? {},
      tabSwitches: rec.tabSwitches ?? 0,
      updatedAt: rec.updatedAt ?? 0,
    };
  }
  return summaries;
}

export async function getDailyRecords(): Promise<Record<string, DailyRecord>> {
  const [res, idbMap] = await Promise.all([
    browser.storage.local.get([STORAGE_KEYS.DAILY_RECORDS, STORAGE_KEYS.DAILY_SUMMARIES]),
    idbGetAllDailyRecords(),
  ]);
  const localMap = (res[STORAGE_KEYS.DAILY_RECORDS] as Record<string, DailyRecord> | undefined) ?? {};
  if (Object.keys(idbMap).length === 0) {
    return localMap;
  }
  const merged: Record<string, DailyRecord> = { ...idbMap };
  for (const [dateKey, rec] of Object.entries(localMap)) {
    const existing = merged[dateKey];
    if (!existing || (rec.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      merged[dateKey] = rec;
    }
  }
  return merged;
}

export async function saveDailyRecords(records: Record<string, DailyRecord>): Promise<void> {
  const summaries = toSummariesMap(records);
  await Promise.all([
    browser.storage.local.set({
      [STORAGE_KEYS.DAILY_RECORDS]: records,
      [STORAGE_KEYS.DAILY_SUMMARIES]: summaries,
    }),
    idbPutDailyRecords(Object.values(records)),
  ]);
}

export async function pruneRecordsByRetention(
  records: Record<string, DailyRecord>,
  retentionPeriod: DataRetentionPeriod,
  todayKey = toDateKey(new Date()),
): Promise<{ prunedCount: number; records: Record<string, DailyRecord> }> {
  const opt = RETENTION_OPTIONS.find((o) => o.id === retentionPeriod);
  if (!opt || opt.days === null) {
    return { prunedCount: 0, records };
  }

  const cutoffKey = addDays(todayKey, -(opt.days - 1));
  const expiredKeys = Object.keys(records).filter((dateKey) => dateKey < cutoffKey);
  if (expiredKeys.length === 0) {
    return { prunedCount: 0, records };
  }

  const nextRecords: Record<string, DailyRecord> = { ...records };
  for (const key of expiredKeys) {
    delete nextRecords[key];
  }

  await Promise.all([
    saveDailyRecords(nextRecords),
    idbDeleteRecordsByDateKeys(expiredKeys),
  ]);

  return { prunedCount: expiredKeys.length, records: nextRecords };
}

export async function getDomainMeta(): Promise<Record<string, DomainMeta>> {
  const res = await browser.storage.local.get(STORAGE_KEYS.DOMAIN_META);
  const localMap = (res[STORAGE_KEYS.DOMAIN_META] as Record<string, DomainMeta> | undefined) ?? {};
  if (Object.keys(localMap).length > 0) {
    return localMap;
  }
  const idbMap = await idbGetAllDomainMeta();
  if (Object.keys(idbMap).length > 0) {
    await browser.storage.local.set({ [STORAGE_KEYS.DOMAIN_META]: idbMap });
  }
  return idbMap;
}

export function sanitizeFaviconDataUri(uri?: string | null): string | undefined {
  if (!uri || !uri.startsWith('data:image/')) return undefined;
  if (uri.length > MAX_FAVICON_DATA_URI_LENGTH) return undefined;
  return uri;
}

export function pruneDomainMeta(
  metaMap: Record<string, DomainMeta>,
  maxEntries = MAX_DOMAIN_META_ENTRIES,
): Record<string, DomainMeta> {
  const entries = Object.values(metaMap).filter((item) => Boolean(item?.domain));
  entries.sort((a, b) => (b.lastVisitedAt ?? 0) - (a.lastVisitedAt ?? 0));

  const out: Record<string, DomainMeta> = {};
  for (const item of entries.slice(0, maxEntries)) {
    const safeFavicon = sanitizeFaviconDataUri(item.favIconDataUri);
    out[item.domain] = {
      domain: item.domain,
      lastTitle: item.lastTitle,
      lastVisitedAt: item.lastVisitedAt,
      ...(safeFavicon ? { favIconDataUri: safeFavicon } : {}),
    };
  }
  return out;
}

export async function saveDomainMeta(metaMap: Record<string, DomainMeta>): Promise<void> {
  const pruned = pruneDomainMeta(metaMap);
  await browser.storage.local.set({ [STORAGE_KEYS.DOMAIN_META]: pruned });
  void idbPutDomainMetaBulk(Object.values(pruned));
}

export async function getLiveSession(): Promise<LiveSession> {
  const res = await browser.storage.local.get(STORAGE_KEYS.LIVE_SESSION);
  const raw = res[STORAGE_KEYS.LIVE_SESSION] as Partial<LiveSession> | undefined;
  return raw ? { ...DEFAULT_LIVE_SESSION, ...raw } : { ...DEFAULT_LIVE_SESSION };
}

export async function saveLiveSession(session: LiveSession): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.LIVE_SESSION]: session });
}

export async function getFocusState(): Promise<FocusState> {
  const res = await browser.storage.local.get(STORAGE_KEYS.FOCUS_STATE);
  const raw = res[STORAGE_KEYS.FOCUS_STATE] as Partial<FocusState> | undefined;
  return raw ? { ...DEFAULT_FOCUS_STATE, ...raw } : { ...DEFAULT_FOCUS_STATE };
}

export async function saveFocusState(focus: FocusState): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.FOCUS_STATE]: focus });
}

export async function getOverrides(): Promise<Record<string, LimitOverride>> {
  const res = await browser.storage.local.get(STORAGE_KEYS.OVERRIDES);
  const raw = (res[STORAGE_KEYS.OVERRIDES] as Record<string, LimitOverride> | undefined) ?? {};
  const now = Date.now();
  const pruned: Record<string, LimitOverride> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
      pruned[k] = v;
    }
  }
  return pruned;
}

export async function saveOverrides(overrides: Record<string, LimitOverride>): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEYS.OVERRIDES]: overrides });
}

export function applySlicesToRecords(
  records: Record<string, DailyRecord>,
  domain: string,
  slices: HourSlice[],
  now = Date.now(),
  rawTitle?: string | null,
): DailyRecord[] {
  const dirty: Record<string, DailyRecord> = {};
  const titleText = cleanPageTitle(rawTitle, domain);
  const titleKey = makeTitleEntryKey(domain, titleText);

  for (const slice of slices) {
    if (slice.seconds <= 0) continue;
    let rec = records[slice.date];
    if (!rec) {
      rec = {
        date: slice.date,
        domains: {},
        visits: {},
        hours: {},
        titles: {},
        tabSwitches: 0,
        updatedAt: now,
      };
      records[slice.date] = rec;
    }

    const prevDomainTotal = rec.domains[domain] ?? 0;
    rec.domains[domain] = Math.round((prevDomainTotal + slice.seconds) * 100) / 100;

    const hourKey = String(slice.hour);
    if (!rec.hours[hourKey]) {
      rec.hours[hourKey] = {};
    }
    const prevHourDomain = rec.hours[hourKey][domain] ?? 0;
    rec.hours[hourKey][domain] = Math.round((prevHourDomain + slice.seconds) * 100) / 100;

    if (!rec.titles) rec.titles = {};
    const prevTitle = rec.titles[titleKey];
    rec.titles[titleKey] = {
      domain,
      title: titleText,
      seconds: Math.round(((prevTitle?.seconds ?? 0) + slice.seconds) * 100) / 100,
      visits: prevTitle?.visits ?? 0,
    };

    rec.updatedAt = now;
    dirty[slice.date] = rec;
  }

  return Object.values(dirty);
}

export function buildBackupPayload(
  settings: TrackerSettings,
  dailyRecords: Record<string, DailyRecord>,
  domainMeta: Record<string, DomainMeta>,
): LocalBackupPayload {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: 'Screenly',
    settings,
    dailyRecords,
    domainMeta: pruneDomainMeta(domainMeta),
  };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsvExport(
  dailyRecords: Record<string, DailyRecord>,
  settings: TrackerSettings,
): string {
  const lines = ['date,domain,category,seconds,duration'];
  const sortedDates = Object.keys(dailyRecords).sort();

  for (const dateKey of sortedDates) {
    const rec = dailyRecords[dateKey];
    const entries = Object.entries(rec.domains).sort((a, b) => b[1] - a[1]);
    for (const [domain, secs] of entries) {
      const cat = resolveDomainCategory(domain, settings);
      const rounded = Math.round(secs);
      lines.push(
        [
          escapeCsvCell(dateKey),
          escapeCsvCell(domain),
          escapeCsvCell(cat.name),
          escapeCsvCell(rounded),
          escapeCsvCell(formatDuration(rounded)),
        ].join(','),
      );
    }
  }

  return lines.join('\n');
}

export async function importBackupPayload(
  rawJson: string,
  mode: 'merge' | 'replace',
): Promise<{ importedDays: number }> {
  const parsed = JSON.parse(rawJson) as Partial<LocalBackupPayload>;
  if (!parsed || parsed.app !== 'Screenly' || parsed.schemaVersion !== 1 || !parsed.dailyRecords) {
    throw new Error('Invalid Screenly backup file format.');
  }

  const sanitizedRecords: Record<string, DailyRecord> = {};
  for (const [dateKey, rec] of Object.entries(parsed.dailyRecords)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !rec || typeof rec.domains !== 'object') continue;
    sanitizedRecords[dateKey] = {
      date: dateKey,
      domains: rec.domains ?? {},
      visits: rec.visits ?? {},
      hours: rec.hours ?? {},
      titles: rec.titles ?? {},
      tabSwitches: typeof rec.tabSwitches === 'number' ? rec.tabSwitches : 0,
      updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
    };
  }

  if (mode === 'replace') {
    await idbClearAll();
    const nextSettings = mergeSettings(parsed.settings);
    const nextMeta = parsed.domainMeta ?? {};
    await browser.storage.local.set({
      [STORAGE_KEYS.SETTINGS]: nextSettings,
      [STORAGE_KEYS.DAILY_RECORDS]: sanitizedRecords,
      [STORAGE_KEYS.DAILY_SUMMARIES]: toSummariesMap(sanitizedRecords),
      [STORAGE_KEYS.DOMAIN_META]: nextMeta,
      [STORAGE_KEYS.OVERRIDES]: {},
    });
    await idbPutDailyRecords(Object.values(sanitizedRecords));
    await idbPutDomainMetaBulk(Object.values(nextMeta));
    return { importedDays: Object.keys(sanitizedRecords).length };
  }

  const [existingRecords, existingMeta] = await Promise.all([getDailyRecords(), getDomainMeta()]);
  for (const [dateKey, incoming] of Object.entries(sanitizedRecords)) {
    const cur = existingRecords[dateKey];
    if (!cur) {
      existingRecords[dateKey] = incoming;
      continue;
    }
    for (const [domain, secs] of Object.entries(incoming.domains)) {
      cur.domains[domain] = Math.max(cur.domains[domain] ?? 0, secs);
    }
    if (incoming.visits) {
      if (!cur.visits) cur.visits = {};
      for (const [domain, count] of Object.entries(incoming.visits)) {
        cur.visits[domain] = Math.max(cur.visits[domain] ?? 0, count);
      }
    }
    for (const [hourKey, domMap] of Object.entries(incoming.hours)) {
      if (!cur.hours[hourKey]) cur.hours[hourKey] = {};
      for (const [domain, secs] of Object.entries(domMap)) {
        cur.hours[hourKey][domain] = Math.max(cur.hours[hourKey][domain] ?? 0, secs);
      }
    }
    if (incoming.titles) {
      if (!cur.titles) cur.titles = {};
      for (const [tKey, tVal] of Object.entries(incoming.titles)) {
        const mergedVisits = Math.max(cur.titles[tKey]?.visits ?? 0, tVal.visits ?? 0);
        cur.titles[tKey] = {
          domain: tVal.domain,
          title: tVal.title,
          seconds: Math.max(cur.titles[tKey]?.seconds ?? 0, tVal.seconds),
          ...(mergedVisits > 0 ? { visits: mergedVisits } : {}),
        };
      }
    }
    cur.tabSwitches = Math.max(cur.tabSwitches ?? 0, incoming.tabSwitches ?? 0);
    cur.updatedAt = Math.max(cur.updatedAt, incoming.updatedAt);
  }

  const mergedMeta = { ...existingMeta, ...(parsed.domainMeta ?? {}) };
  await saveDailyRecords(existingRecords);
  await saveDomainMeta(mergedMeta);

  return { importedDays: Object.keys(sanitizedRecords).length };
}

export async function resetAllSettingsOnly(): Promise<TrackerSettings> {
  const defaults = structuredClone(DEFAULT_SETTINGS);
  await browser.storage.local.set({
    [STORAGE_KEYS.SETTINGS]: defaults,
    [STORAGE_KEYS.FOCUS_STATE]: { ...DEFAULT_FOCUS_STATE },
    [STORAGE_KEYS.OVERRIDES]: {},
  });
  return defaults;
}

export async function clearAllLocalData(): Promise<void> {
  await idbClearAll();
  await browser.storage.local.set({
    [STORAGE_KEYS.SETTINGS]: structuredClone(DEFAULT_SETTINGS),
    [STORAGE_KEYS.DAILY_RECORDS]: {},
    [STORAGE_KEYS.DAILY_SUMMARIES]: {},
    [STORAGE_KEYS.DOMAIN_META]: {},
    [STORAGE_KEYS.LIVE_SESSION]: { ...DEFAULT_LIVE_SESSION },
    [STORAGE_KEYS.FOCUS_STATE]: { ...DEFAULT_FOCUS_STATE },
    [STORAGE_KEYS.OVERRIDES]: {},
  });
}

export interface SampleDataManifest {
  dateKeys: string[];
  records: Record<string, DailyRecord>;
  domains: string[];
  generatedAt: number;
}

function mergeRecordContribution(
  base: DailyRecord | undefined,
  delta: DailyRecord,
  sign: 1 | -1,
): DailyRecord | null {
  const next: DailyRecord = base
    ? {
        date: delta.date,
        domains: { ...base.domains },
        visits: base.visits ? { ...base.visits } : {},
        hours: Object.fromEntries(
          Object.entries(base.hours ?? {}).map(([h, map]) => [h, { ...map }]),
        ),
        titles: base.titles
          ? Object.fromEntries(
              Object.entries(base.titles).map(([k, v]) => [k, { ...v }]),
            )
          : {},
        tabSwitches: base.tabSwitches ?? 0,
        updatedAt: Date.now(),
      }
    : {
        date: delta.date,
        domains: {},
        visits: {},
        hours: {},
        titles: {},
        tabSwitches: 0,
        updatedAt: Date.now(),
      };

  for (const [domain, sec] of Object.entries(delta.domains ?? {})) {
    const val = Math.round(((next.domains[domain] ?? 0) + sign * sec) * 100) / 100;
    if (val > 0) next.domains[domain] = val;
    else delete next.domains[domain];
  }

  for (const [domain, count] of Object.entries(delta.visits ?? {})) {
    const val = Math.max(0, Math.round((next.visits?.[domain] ?? 0) + sign * count));
    if (!next.visits) next.visits = {};
    if (val > 0) next.visits[domain] = val;
    else delete next.visits[domain];
  }

  for (const [hourKey, domainMap] of Object.entries(delta.hours ?? {})) {
    if (!next.hours[hourKey]) next.hours[hourKey] = {};
    for (const [domain, sec] of Object.entries(domainMap)) {
      const val = Math.round(((next.hours[hourKey][domain] ?? 0) + sign * sec) * 100) / 100;
      if (val > 0) next.hours[hourKey][domain] = val;
      else delete next.hours[hourKey][domain];
    }
    if (Object.keys(next.hours[hourKey]).length === 0) {
      delete next.hours[hourKey];
    }
  }

  for (const [tKey, tVal] of Object.entries(delta.titles ?? {})) {
    if (!next.titles) next.titles = {};
    const curTitle = next.titles[tKey];
    const nextSecs = Math.round(((curTitle?.seconds ?? 0) + sign * tVal.seconds) * 100) / 100;
    const nextVisits = Math.max(
      0,
      Math.round((curTitle?.visits ?? 0) + sign * (tVal.visits ?? 0)),
    );
    if (nextSecs > 0) {
      next.titles[tKey] = {
        domain: tVal.domain,
        title: tVal.title,
        seconds: nextSecs,
        ...(nextVisits > 0 ? { visits: nextVisits } : {}),
      };
    } else {
      delete next.titles[tKey];
    }
  }

  next.tabSwitches = Math.max(
    0,
    Math.round((next.tabSwitches ?? 0) + sign * (delta.tabSwitches ?? 0)),
  );

  if (Object.keys(next.domains).length === 0 && Object.keys(next.hours).length === 0) {
    return null;
  }
  return next;
}

export async function hasSamplePreviewData(): Promise<boolean> {
  const res = await browser.storage.local.get(STORAGE_KEYS.SAMPLE_MANIFEST);
  const manifest = res[STORAGE_KEYS.SAMPLE_MANIFEST] as SampleDataManifest | null | undefined;
  return Boolean(manifest && Object.keys(manifest.records ?? {}).length > 0);
}

export async function clearSampleDataOnly(): Promise<{ clearedDays: number }> {
  const [res, currentRecords, currentMeta] = await Promise.all([
    browser.storage.local.get(STORAGE_KEYS.SAMPLE_MANIFEST),
    getDailyRecords(),
    getDomainMeta(),
  ]);
  const manifest = res[STORAGE_KEYS.SAMPLE_MANIFEST] as SampleDataManifest | null | undefined;
  if (!manifest || !manifest.records || Object.keys(manifest.records).length === 0) {
    await browser.storage.local.set({ [STORAGE_KEYS.SAMPLE_MANIFEST]: null });
    return { clearedDays: 0 };
  }

  const nextRecords: Record<string, DailyRecord> = { ...currentRecords };
  const deletedDateKeys: string[] = [];
  let clearedDays = 0;

  for (const [dateKey, sampleRec] of Object.entries(manifest.records)) {
    if (!nextRecords[dateKey]) continue;
    clearedDays += 1;
    const merged = mergeRecordContribution(nextRecords[dateKey], sampleRec, -1);
    if (merged) {
      nextRecords[dateKey] = merged;
    } else {
      delete nextRecords[dateKey];
      deletedDateKeys.push(dateKey);
    }
  }

  // Only prune sample domains that have zero remaining personal usage and no captured favicon
  const activeDomains = new Set<string>();
  for (const rec of Object.values(nextRecords)) {
    for (const dom of Object.keys(rec.domains ?? {})) activeDomains.add(dom);
  }
  const sampleDomainSet = new Set(manifest.domains ?? []);
  const nextMeta: Record<string, DomainMeta> = { ...currentMeta };
  for (const dom of sampleDomainSet) {
    if (!activeDomains.has(dom) && !nextMeta[dom]?.favIconDataUri) {
      delete nextMeta[dom];
    }
  }

  await Promise.all([
    saveDailyRecords(nextRecords),
    saveDomainMeta(nextMeta),
    idbDeleteRecordsByDateKeys(deletedDateKeys),
    browser.storage.local.set({ [STORAGE_KEYS.SAMPLE_MANIFEST]: null }),
  ]);

  return { clearedDays };
}

export async function clearPersonalBrowsingDataOnly(): Promise<void> {
  const res = await browser.storage.local.get(STORAGE_KEYS.SAMPLE_MANIFEST);
  const manifest = res[STORAGE_KEYS.SAMPLE_MANIFEST] as SampleDataManifest | null | undefined;

  if (manifest && manifest.records && Object.keys(manifest.records).length > 0) {
    // Keep ONLY clean sample preview records while removing all personal tracking history
    await idbClearAll();
    const cleanSampleRecords = structuredClone(manifest.records);
    const sampleMeta: Record<string, DomainMeta> = {};
    const now = Date.now();
    for (const dom of manifest.domains ?? []) {
      sampleMeta[dom] = { domain: dom, lastTitle: dom, lastVisitedAt: now };
    }
    await Promise.all([
      saveDailyRecords(cleanSampleRecords),
      saveDomainMeta(sampleMeta),
      browser.storage.local.set({
        [STORAGE_KEYS.LIVE_SESSION]: { ...DEFAULT_LIVE_SESSION },
        [STORAGE_KEYS.OVERRIDES]: {},
      }),
    ]);
    return;
  }

  await idbClearAll();
  await browser.storage.local.set({
    [STORAGE_KEYS.DAILY_RECORDS]: {},
    [STORAGE_KEYS.DAILY_SUMMARIES]: {},
    [STORAGE_KEYS.DOMAIN_META]: {},
    [STORAGE_KEYS.LIVE_SESSION]: { ...DEFAULT_LIVE_SESSION },
    [STORAGE_KEYS.OVERRIDES]: {},
    [STORAGE_KEYS.SAMPLE_MANIFEST]: null,
  });
}

/**
 * Generates deterministic 14-day local sample dataset (strictly opt-in)
 * without overwriting or erasing the user's real browsing history.
 */
export async function loadSamplePreviewData(): Promise<void> {
  // Strip any previously active sample layer first so repeated loads remain idempotent
  await clearSampleDataOnly();

  const [existingRecords, existingMeta] = await Promise.all([
    getDailyRecords(),
    getDomainMeta(),
  ]);

  const today = toDateKey(new Date());
  const sampleRecords: Record<string, DailyRecord> = {};
  const sampleMeta: Record<string, DomainMeta> = {};

  const sampleProfile: Array<{ domain: string; title: string; baseMin: number; hours: number[] }> = [
    { domain: 'github.com', title: 'Pull Requests · Screenly', baseMin: 44, hours: [9, 10, 11, 14, 15, 16] },
    { domain: 'chatgpt.com', title: 'Architecture Review · ChatGPT', baseMin: 24, hours: [10, 11, 15, 17] },
    { domain: 'notion.so', title: 'Q4 Product Roadmap — Notion', baseMin: 30, hours: [9, 13, 15, 17] },
    { domain: 'figma.com', title: 'Bento UI System — Figma', baseMin: 22, hours: [11, 14, 16] },
    { domain: 'youtube.com', title: 'Lo-fi Beats & Tech Talks — YouTube', baseMin: 34, hours: [12, 19, 20, 21] },
    { domain: 'mail.google.com', title: 'Inbox — Gmail', baseMin: 14, hours: [9, 13, 18] },
    { domain: 'reddit.com', title: 'r/typescript — Reddit', baseMin: 18, hours: [12, 20, 22] },
    { domain: 'news.ycombinator.com', title: 'Hacker News', baseMin: 14, hours: [8, 13, 18] },
    { domain: 'leetcode.com', title: 'Daily Challenge — LeetCode', baseMin: 16, hours: [8, 19] },
    { domain: 'dribbble.com', title: 'Dark UI Inspiration — Dribbble', baseMin: 10, hours: [16, 21] },
  ];

  const now = Date.now();
  for (let offset = 13; offset >= 0; offset--) {
    const dateKey = addDays(today, -offset);
    const weekFactor = offset >= 7 ? 1.15 : offset === 0 ? 0.58 : 0.92;
    const dayWave = 0.78 + ((offset * 37) % 45) / 100;

    const domains: Record<string, number> = {};
    const visits: Record<string, number> = {};
    const hours: Record<string, Record<string, number>> = {};
    const titles: Record<string, { domain: string; title: string; seconds: number; visits?: number }> = {};

    sampleProfile.forEach((item, idx) => {
      const jitter = 0.72 + (((offset + idx) * 19) % 50) / 100;
      const mins = Math.round(item.baseMin * weekFactor * dayWave * jitter);
      const secs = Math.max(60, mins * 60);
      const visitCount = Math.max(2, Math.round(mins / (idx === 6 ? 1.5 : 5)) + ((offset + idx) % 4));
      domains[item.domain] = secs;
      visits[item.domain] = visitCount;
      titles[makeTitleEntryKey(item.domain, item.title)] = {
        domain: item.domain,
        title: item.title,
        seconds: secs,
        visits: visitCount,
      };

      const perHour = Math.floor(secs / item.hours.length);
      item.hours.forEach((h, hIdx) => {
        const hk = String(h);
        if (!hours[hk]) hours[hk] = {};
        const add = hIdx === 0 ? secs - perHour * (item.hours.length - 1) : perHour;
        hours[hk][item.domain] = (hours[hk][item.domain] ?? 0) + add;
      });

      sampleMeta[item.domain] = {
        domain: item.domain,
        lastTitle: item.title,
        lastVisitedAt: now - offset * 86400_000,
      };
    });

    sampleRecords[dateKey] = {
      date: dateKey,
      domains,
      visits,
      hours,
      titles,
      tabSwitches: 28 + ((offset * 11) % 34),
      updatedAt: now,
    };
  }

  const nextRecords: Record<string, DailyRecord> = { ...existingRecords };
  for (const [dateKey, sRec] of Object.entries(sampleRecords)) {
    const merged = mergeRecordContribution(nextRecords[dateKey], sRec, 1);
    if (merged) nextRecords[dateKey] = merged;
  }

  const nextMeta: Record<string, DomainMeta> = { ...sampleMeta, ...existingMeta };
  const manifest: SampleDataManifest = {
    dateKeys: Object.keys(sampleRecords),
    records: sampleRecords,
    domains: sampleProfile.map((p) => p.domain),
    generatedAt: now,
  };

  await Promise.all([
    saveDailyRecords(nextRecords),
    saveDomainMeta(nextMeta),
    browser.storage.local.set({ [STORAGE_KEYS.SAMPLE_MANIFEST]: manifest }),
  ]);
}
