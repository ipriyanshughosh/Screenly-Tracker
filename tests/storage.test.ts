import { describe, expect, it, vi } from 'vitest';

const mockStore: Record<string, unknown> = {};

vi.mock('../src/shared/browserApi', () => ({
  browser: {
    storage: {
      local: {
        get: vi.fn(async (key?: string | string[]) => {
          if (!key) return { ...mockStore };
          if (typeof key === 'string') return key in mockStore ? { [key]: mockStore[key] } : {};
          const out: Record<string, unknown> = {};
          for (const k of key) {
            if (k in mockStore) out[k] = mockStore[k];
          }
          return out;
        }),
        set: vi.fn(async (obj: Record<string, unknown>) => {
          Object.assign(mockStore, obj);
        }),
      },
    },
  },
}));

import { MAX_DOMAIN_META_ENTRIES, MAX_FAVICON_DATA_URI_LENGTH } from '../src/shared/constants';
import {
  buildBackupPayload,
  clearPersonalBrowsingDataOnly,
  clearSampleDataOnly,
  hasSamplePreviewData,
  importBackupPayload,
  loadSamplePreviewData,
  pruneDomainMeta,
  resetAllSettingsOnly,
  sanitizeFaviconDataUri,
} from '../src/shared/storage';
import { addDays, toDateKey } from '../src/shared/time';
import { DEFAULT_SETTINGS } from '../src/shared/constants';
import type { DomainMeta } from '../src/shared/types';

describe('storage safeguards & domainMeta LRU caps', () => {
  it('strips oversized or non-image favicon data URIs and caps domainMeta to LRU size', () => {
    const smallIcon = 'data:image/png;base64,AAAA';
    const hugeIcon = `data:image/png;base64,${'A'.repeat(MAX_FAVICON_DATA_URI_LENGTH + 50)}`;
    expect(sanitizeFaviconDataUri(smallIcon)).toBe(smallIcon);
    expect(sanitizeFaviconDataUri(hugeIcon)).toBeUndefined();
    expect(sanitizeFaviconDataUri('https://evil.com/favicon.png')).toBeUndefined();

    const meta: Record<string, DomainMeta> = {};
    for (let i = 0; i < MAX_DOMAIN_META_ENTRIES + 25; i++) {
      meta[`site-${i}.com`] = {
        domain: `site-${i}.com`,
        lastTitle: `Site ${i}`,
        favIconDataUri: i === 0 ? hugeIcon : smallIcon,
        lastVisitedAt: 1000 + i,
      };
    }

    const pruned = pruneDomainMeta(meta);
    expect(Object.keys(pruned)).toHaveLength(MAX_DOMAIN_META_ENTRIES);
    // Oldest entries (site-0 .. site-24) are evicted; newest (site-274) kept
    expect(pruned['site-0.com']).toBeUndefined();
    expect(pruned[`site-${MAX_DOMAIN_META_ENTRIES + 24}.com`]?.favIconDataUri).toBe(smallIcon);

    const backup = buildBackupPayload(DEFAULT_SETTINGS, {}, meta);
    expect(Object.keys(backup.domainMeta)).toHaveLength(MAX_DOMAIN_META_ENTRIES);
  });

  it('preserves per-title visits when merging backups', async () => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];

    const payload = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-12T00:00:00.000Z',
      app: 'Screenly',
      settings: DEFAULT_SETTINGS,
      dailyRecords: {
        '2026-12-12': {
          date: '2026-12-12',
          domains: { 'github.com': 900 },
          visits: { 'github.com': 4 },
          hours: { '10': { 'github.com': 900 } },
          titles: {
            'github.com::Issues': {
              domain: 'github.com',
              title: 'Issues',
              seconds: 900,
              visits: 4,
            },
          },
          tabSwitches: 6,
          updatedAt: 500,
        },
      },
      domainMeta: {},
    });

    await importBackupPayload(payload, 'merge');
    const saved = mockStore['screenly_daily_records'] as Record<
      string,
      { titles?: Record<string, { visits?: number }> }
    >;
    expect(saved['2026-12-12'].titles?.['github.com::Issues']?.visits).toBe(4);
  });

  it('resets all settings to defaults while preserving tracked browsing records and domain metadata', async () => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];

    mockStore['screenly_settings'] = {
      ...DEFAULT_SETTINGS,
      globalDailyLimitSeconds: 7200,
      appearance: { theme: 'light', accent: 'rose' },
      displayMode: 'title',
    };
    mockStore['screenly_daily_records'] = {
      '2026-12-12': { date: '2026-12-12', domains: { 'github.com': 1800 }, hours: {}, updatedAt: 10 },
    };
    mockStore['screenly_domain_meta'] = {
      'github.com': { domain: 'github.com', lastTitle: 'GitHub', lastVisitedAt: 10 },
    };

    const reset = await resetAllSettingsOnly();
    expect(reset.appearance).toEqual(DEFAULT_SETTINGS.appearance);
    expect(reset.globalDailyLimitSeconds).toBeNull();
    expect(reset.displayMode).toBe('domain');

    // Tracked history and domain metadata stay intact
    expect(
      (mockStore['screenly_daily_records'] as Record<string, { domains: Record<string, number> }>)[
        '2026-12-12'
      ].domains['github.com'],
    ).toBe(1800);
    expect(mockStore['screenly_domain_meta']).toBeDefined();
  });

  it('loads 14-day sample preview non-destructively and clears sample vs personal browsing data independently', async () => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];

    const today = toDateKey(new Date());
    const oldDay = addDays(today, -30);

    // Seed real browsing records both on today and on an older day
    mockStore['screenly_settings'] = {
      ...DEFAULT_SETTINGS,
      appearance: { theme: 'oled', accent: 'emerald' },
    };
    mockStore['screenly_daily_records'] = {
      [today]: {
        date: today,
        domains: { 'github.com': 420, 'developer.mozilla.org': 300 },
        visits: { 'github.com': 2, 'developer.mozilla.org': 1 },
        hours: { '10': { 'github.com': 420, 'developer.mozilla.org': 300 } },
        titles: {},
        tabSwitches: 4,
        updatedAt: 100,
      },
      [oldDay]: {
        date: oldDay,
        domains: { 'vite.dev': 600 },
        visits: { 'vite.dev': 2 },
        hours: { '9': { 'vite.dev': 600 } },
        titles: {},
        tabSwitches: 2,
        updatedAt: 100,
      },
    };

    // 1. Load sample preview: keeps real user totals and tracks sample manifest
    await loadSamplePreviewData();
    expect(await hasSamplePreviewData()).toBe(true);
    const afterLoad = mockStore['screenly_daily_records'] as Record<
      string,
      { domains: Record<string, number> }
    >;
    expect(afterLoad[today].domains['github.com']).toBeGreaterThan(420);
    expect(afterLoad[today].domains['developer.mozilla.org']).toBe(300);
    expect(afterLoad[today].domains['youtube.com']).toBeGreaterThan(0);

    // 2. Clear sample data ONLY: real browsing on today & oldDay remains exact!
    const cleared = await clearSampleDataOnly();
    expect(cleared.clearedDays).toBe(14);
    expect(await hasSamplePreviewData()).toBe(false);
    const afterSampleClear = mockStore['screenly_daily_records'] as Record<
      string,
      { domains: Record<string, number> }
    >;
    expect(afterSampleClear[today].domains['github.com']).toBe(420);
    expect(afterSampleClear[today].domains['developer.mozilla.org']).toBe(300);
    expect(afterSampleClear[today].domains['youtube.com']).toBeUndefined();
    expect(afterSampleClear[oldDay].domains['vite.dev']).toBe(600);

    // 3. Clear personal browsing data: empties records while keeping extension settings intact!
    await clearPersonalBrowsingDataOnly();
    expect(Object.keys(mockStore['screenly_daily_records'] as Record<string, unknown>)).toHaveLength(0);
    expect(
      (mockStore['screenly_settings'] as { appearance: { accent: string } }).appearance.accent,
    ).toBe('emerald');
  });
});
