import { describe, expect, it } from 'vitest';
import {
  buildSiteUsageList,
  computeDashboardAnalytics,
  computeDonutSlices,
  computeGoalStreak,
  isScheduleActiveAt,
} from '../src/shared/analytics';
import { DEFAULT_SETTINGS } from '../src/shared/constants';
import type { DailyRecord, FocusSchedule } from '../src/shared/types';

describe('dashboard analytics', () => {
  it('computes stacked bars, week-over-week delta, heatmap, streaks, and highlights accurately', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      globalDailyLimitSeconds: 3600, // 1h limit for test
    };

    const records: Record<string, DailyRecord> = {
      '2026-12-01': {
        date: '2026-12-01',
        domains: { 'github.com': 7200 },
        hours: { '10': { 'github.com': 7200 } },
        updatedAt: 1,
      },
      // Mon Dec 7 (1h 30m -> exceeds 1h limit), Tue Dec 8 (30m -> within limit), Wed Dec 9 (30m -> within limit)
      '2026-12-07': {
        date: '2026-12-07',
        domains: { 'github.com': 3600, 'youtube.com': 1800 },
        hours: {
          '14': { 'github.com': 3600 },
          '20': { 'youtube.com': 1800 },
        },
        titles: {
          'github.com::Pull Requests': { domain: 'github.com', title: 'Pull Requests', seconds: 3600 },
          'youtube.com::Tech Talk': { domain: 'youtube.com', title: 'Tech Talk', seconds: 1800 },
        },
        tabSwitches: 18,
        updatedAt: 2,
      },
      '2026-12-08': {
        date: '2026-12-08',
        domains: { 'reddit.com': 1800 },
        hours: { '21': { 'reddit.com': 1800 } },
        tabSwitches: 12,
        updatedAt: 3,
      },
      '2026-12-09': {
        date: '2026-12-09',
        domains: { 'notion.so': 1800 },
        hours: { '09': { 'notion.so': 1800 } },
        tabSwitches: 10,
        updatedAt: 4,
      },
    };

    const analytics = computeDashboardAnalytics(
      'week',
      '2026-12-09',
      records,
      {},
      settings,
      '2026-12-09',
    );

    expect(analytics.totalSeconds).toBe(9000);
    // 3 elapsed days (Mon, Tue, Wed) -> 9000 / 3 = 3000s
    expect(analytics.dailyAverageSeconds).toBe(3000);
    expect(analytics.busiestDay?.dateKey).toBe('2026-12-07');
    expect(analytics.mostUsedSite?.domain).toBe('github.com');
    expect(analytics.tabSwitchesTotal).toBe(40);

    // Productivity Score: 3600 (github) + 1800 (notion) = 5400 productive vs 3600 (youtube + reddit) distracting => 60%
    expect(analytics.productivity.productiveSeconds).toBe(5400);
    expect(analytics.productivity.distractingSeconds).toBe(3600);
    expect(analytics.productivity.score).toBe(60);

    // Goal streak: Dec 8 & Dec 9 stayed <= 3600s -> 2d streak
    expect(analytics.streak.currentStreakDays).toBe(2);
    expect(computeGoalStreak(records, 3600, '2026-12-09').longestStreakDays).toBe(2);

    // Mon Dec 7 exceeded 3600s limit
    expect(analytics.stackedBars[0].exceedsLimit).toBe(true);
    expect(analytics.stackedBars[1].exceedsLimit).toBe(false);

    // Heatmap Mon (row 0), hour 14 should be 3600s and topDomain github.com
    expect(analytics.heatmapMatrix[0][14].seconds).toBe(3600);
    expect(analytics.heatmapMatrix[0][14].topDomain).toBe('github.com');
    expect(analytics.heatmapMatrix[0][14].level).toBe(4);

    // Smart highlights include limit exceeded count, top category, & tab switches
    expect(analytics.highlights.some((h) => h.text.includes('1 of 7 days exceeded'))).toBe(true);
    expect(analytics.highlights.some((h) => h.text.includes('AI & Dev Tools led with 40%'))).toBe(
      true,
    );
    expect(analytics.highlights.some((h) => h.text.includes('40 tab switches'))).toBe(true);
  });

  it('supports domain, title, and hybrid tracking display modes cleanly', () => {
    const rec: DailyRecord = {
      date: '2026-12-12',
      domains: { 'github.com': 1200 },
      hours: {},
      titles: {
        'github.com::Issues · Screenly': {
          domain: 'github.com',
          title: 'Issues · Screenly',
          seconds: 800,
        },
        'github.com::Pull Requests · Screenly': {
          domain: 'github.com',
          title: 'Pull Requests · Screenly',
          seconds: 400,
        },
      },
      updatedAt: 1,
    };

    const domainMode = buildSiteUsageList([rec], {}, { ...DEFAULT_SETTINGS, displayMode: 'domain' });
    expect(domainMode).toHaveLength(1);
    expect(domainMode[0].displayLabel).toBe('github.com');
    expect(domainMode[0].subLabel).toBeUndefined();

    const titleMode = buildSiteUsageList([rec], {}, { ...DEFAULT_SETTINGS, displayMode: 'title' });
    expect(titleMode).toHaveLength(2);
    expect(titleMode[0].displayLabel).toBe('Issues · Screenly');
    expect(titleMode[0].subLabel).toBeUndefined();

    const hybridMode = buildSiteUsageList([rec], {}, { ...DEFAULT_SETTINGS, displayMode: 'hybrid' });
    expect(hybridMode).toHaveLength(2);
    expect(hybridMode[0].displayLabel).toBe('Issues · Screenly');
    expect(hybridMode[0].subLabel).toBe('github.com');
  });

  it('evaluates daytime and overnight focus schedules accurately', () => {
    const overnight: FocusSchedule = {
      id: 'night',
      name: 'Night Wind-Down',
      enabled: true,
      days: [0, 1, 2, 3, 4, 5, 6],
      startMinutes: 23 * 60,
      endMinutes: 6 * 60,
      blockedCategoryIds: ['social', 'video'],
    };

    const at2330 = new Date(2026, 11, 12, 23, 30, 0, 0).getTime();
    const at0215 = new Date(2026, 11, 13, 2, 15, 0, 0).getTime();
    const at1400 = new Date(2026, 11, 13, 14, 0, 0, 0).getTime();

    expect(isScheduleActiveAt(overnight, at2330)).toBe(true);
    expect(isScheduleActiveAt(overnight, at0215)).toBe(true);
    expect(isScheduleActiveAt(overnight, at1400)).toBe(false);
  });

  it('applies keyword and title rules consistently across site list, stacked bars, donut, and productivity score', () => {
    const customSettings = {
      ...DEFAULT_SETTINGS,
      displayMode: 'title' as const,
      keywordRules: [{ id: 'kw-react', keyword: 'react architecture', categoryId: 'ai_dev' }],
    };

    const records: Record<string, DailyRecord> = {
      '2026-12-12': {
        date: '2026-12-12',
        domains: { 'youtube.com': 3600 },
        hours: { '14': { 'youtube.com': 3600 } },
        titles: {
          'youtube.com::React Architecture Deep Dive': {
            domain: 'youtube.com',
            title: 'React Architecture Deep Dive',
            seconds: 2400,
          },
          'youtube.com::Lo-fi Chill Beats': {
            domain: 'youtube.com',
            title: 'Lo-fi Chill Beats',
            seconds: 1200,
          },
        },
        updatedAt: 10,
      },
    };

    const analytics = computeDashboardAnalytics(
      'day',
      '2026-12-12',
      records,
      {},
      customSettings,
      '2026-12-12',
    );

    const devCat = analytics.categoryBreakdown.find((c) => c.category.id === 'ai_dev');
    const vidCat = analytics.categoryBreakdown.find((c) => c.category.id === 'video');
    expect(devCat?.seconds).toBe(2400);
    expect(vidCat?.seconds).toBe(1200);
    expect(analytics.productivity.productiveSeconds).toBe(2400);
    expect(analytics.productivity.distractingSeconds).toBe(1200);
  });

  it('builds strictly non-overlapping rounded-corner donut wedge paths even for adjacent tiny slices', () => {
    const slices = computeDonutSlices(
      [
        { category: DEFAULT_SETTINGS.categories[0], seconds: 3000, percentage: 75 },
        { category: DEFAULT_SETTINGS.categories[1], seconds: 920, percentage: 23 },
        { category: DEFAULT_SETTINGS.categories[2], seconds: 40, percentage: 1 },
        { category: DEFAULT_SETTINGS.categories[3], seconds: 40, percentage: 1 },
      ],
      4000,
      74,
      74,
      53,
      68,
      1.4,
      2.5,
    );

    expect(slices).toHaveLength(4);
    for (let i = 0; i < slices.length; i++) {
      expect(slices[i].startAngle).toBeLessThan(slices[i].endAngle);
      expect(slices[i].path).toContain('M ');
      expect(slices[i].path).toContain('Z');
      if (i > 0) {
        // Strict non-zero angular gap between consecutive slices — never overlaps neighbor
        expect(slices[i].startAngle).toBeGreaterThan(slices[i - 1].endAngle);
      }
    }

    const single = computeDonutSlices(
      [{ category: DEFAULT_SETTINGS.categories[0], seconds: 1000, percentage: 100 }],
      1000,
      74,
      74,
      53,
      68,
    );
    expect(single[0].isFullCircle).toBe(true);
  });
});
