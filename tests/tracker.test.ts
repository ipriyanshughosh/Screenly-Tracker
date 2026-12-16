import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, MAX_UNFLUSHED_GAP_MS, STORAGE_KEYS } from '../src/shared/constants';
import type { browser as WebExtBrowser } from '../src/shared/browserApi';
import type { DailyRecord } from '../src/shared/types';

// In-memory browser storage and API mocks before importing tracker
const memoryStore: Record<string, unknown> = {};
const sentTabMessages: Array<{ tabId: number; message: unknown }> = [];
let mockActiveTabs: WebExtBrowser.Tabs.Tab[] = [];
let mockWindowFocused = true;

vi.mock('../src/shared/browserApi', () => ({
  browser: {
    storage: {
      local: {
        get: vi.fn(async (key?: string | string[]) => {
          if (!key) return { ...memoryStore };
          if (typeof key === 'string') {
            return key in memoryStore ? { [key]: memoryStore[key] } : {};
          }
          const out: Record<string, unknown> = {};
          for (const k of key) {
            if (k in memoryStore) out[k] = memoryStore[k];
          }
          return out;
        }),
        set: vi.fn(async (obj: Record<string, unknown>) => {
          Object.assign(memoryStore, obj);
        }),
      },
    },
    idle: {
      setDetectionInterval: vi.fn(),
    },
    alarms: {
      get: vi.fn(async () => undefined),
      create: vi.fn(),
      clear: vi.fn(async () => true),
    },
    windows: {
      WINDOW_ID_NONE: -1,
      getLastFocused: vi.fn(async () => ({
        id: 1,
        focused: mockWindowFocused,
        tabs: mockActiveTabs,
      })),
      get: vi.fn(async () => ({ id: 1, focused: mockWindowFocused })),
    },
    tabs: {
      get: vi.fn(async (tabId: number) => mockActiveTabs.find((t) => t.id === tabId)),
      query: vi.fn(async () => mockActiveTabs),
      sendMessage: vi.fn(async (tabId: number, message: unknown) => {
        sentTabMessages.push({ tabId, message });
      }),
      remove: vi.fn(async () => undefined),
    },
    action: {
      setBadgeText: vi.fn(async () => undefined),
      setBadgeBackgroundColor: vi.fn(async () => undefined),
      setBadgeTextColor: vi.fn(async () => undefined),
    },
    runtime: {
      getURL: vi.fn((p: string) => `chrome-extension://test/${p}`),
    },
  },
  openOrFocusDashboard: vi.fn(async () => undefined),
  updateToolbarBadge: vi.fn(async () => undefined),
}));

import { computeBlockStatus, ScreenlyTrackerEngine } from '../src/background/tracker';
import { pruneRecordsByRetention } from '../src/shared/storage';

describe('tracker engine & mindful blocking', () => {
  beforeEach(() => {
    for (const k of Object.keys(memoryStore)) delete memoryStore[k];
    sentTabMessages.length = 0;
    mockWindowFocused = true;
    mockActiveTabs = [
      {
        id: 10,
        windowId: 1,
        index: 0,
        highlighted: true,
        pinned: false,
        incognito: false,
        active: true,
        url: 'https://github.com/screenly',
        title: 'GitHub',
        audible: false,
      },
    ];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('tracks active browsing, handles idle+media detection, and caps OS sleep gaps', async () => {
    vi.useFakeTimers();
    const t0 = new Date(2026, 11, 12, 10, 0, 0, 0).getTime();
    vi.setSystemTime(t0);

    const engine = new ScreenlyTrackerEngine();
    await engine.init();
    await engine.evaluateTab(mockActiveTabs[0], t0);

    // Advance 45 seconds and flush
    vi.setSystemTime(t0 + 45_000);
    await engine.flushElapsed(t0 + 45_000, { persistNow: true });
    let records = memoryStore[STORAGE_KEYS.DAILY_RECORDS] as Record<string, DailyRecord>;
    expect(records['2026-12-12'].domains['github.com']).toBe(45);
    expect(records['2026-12-12'].titles?.['github.com::GitHub']?.seconds).toBe(45);

    // Switch to audible YouTube lecture and trigger 'idle' -> should NOT pause because continueOnMedia=true
    mockActiveTabs = [
      {
        id: 11,
        windowId: 1,
        index: 0,
        highlighted: true,
        pinned: false,
        incognito: false,
        active: true,
        url: 'https://youtube.com/watch?v=123',
        title: 'Lecture 1 — YouTube',
        audible: true,
      },
    ];
    await engine.evaluateTab(mockActiveTabs[0], t0 + 45_000);
    records = memoryStore[STORAGE_KEYS.DAILY_RECORDS] as Record<string, DailyRecord>;
    expect(records['2026-12-12'].tabSwitches).toBe(1);
    expect(records['2026-12-12'].visits?.['github.com']).toBe(1);
    expect(records['2026-12-12'].visits?.['youtube.com']).toBe(1);
    vi.setSystemTime(t0 + 60_000);
    await engine.onIdleStateChanged('idle');
    const stateSnap = await engine.handleMessage({ type: 'GET_LIVE_SNAPSHOT' });
    expect((stateSnap as { session: { active: boolean } }).session.active).toBe(true);

    // Non-audible idle pauses immediately
    mockActiveTabs[0].audible = false;
    vi.setSystemTime(t0 + 70_000);
    await engine.onIdleStateChanged('idle');
    const afterIdle = (await engine.handleMessage({ type: 'GET_LIVE_SNAPSHOT' })) as {
      session: { active: boolean; pauseReason: string };
    };
    expect(afterIdle.session.active).toBe(false);
    expect(afterIdle.session.pauseReason).toBe('idle');

    // Sleep-gap protection: jumping 2 hours in one un-flushed tick caps at MAX_UNFLUSHED_GAP_MS (180s)
    const tResume = t0 + 80_000;
    vi.setSystemTime(tResume);
    await engine.onIdleStateChanged('active');
    await engine.evaluateTab(mockActiveTabs[0], tResume);
    await engine.flushElapsed(tResume + 2 * 3600_000, { persistNow: true });
    records = memoryStore[STORAGE_KEYS.DAILY_RECORDS] as Record<string, DailyRecord>;
    expect(records['2026-12-12'].domains['youtube.com']).toBe(25 + MAX_UNFLUSHED_GAP_MS / 1000);
  });

  it('evaluates focus blocks, site limits, and +5m mindful overrides', () => {
    const now = 1_700_000_000_000;
    const settings = {
      ...DEFAULT_SETTINGS,
      domainRules: {
        'reddit.com': {
          domain: 'reddit.com',
          categoryId: 'social',
          dailyLimitSeconds: 600,
          updatedAt: now,
        },
      },
    };
    const todayRecord: DailyRecord = {
      date: '2026-12-12',
      domains: { 'reddit.com': 650, 'github.com': 1200 },
      hours: {},
      updatedAt: now,
    };

    // Per-site limit hit
    const siteBlock = computeBlockStatus(
      'reddit.com',
      todayRecord,
      settings,
      { active: false, mode: 'focus', startedAt: null, endsAt: null, durationMinutes: 25, blockedCategoryIds: [] },
      {},
      now,
    );
    expect(siteBlock.blocked).toBe(true);
    expect(siteBlock.reasonType).toBe('site_limit');
    expect(siteBlock.overrideKey).toBe('site:reddit.com');

    // +5 min override unblocks temporarily
    const unblocked = computeBlockStatus(
      'reddit.com',
      todayRecord,
      settings,
      { active: false, mode: 'focus', startedAt: null, endsAt: null, durationMinutes: 25, blockedCategoryIds: [] },
      { 'site:reddit.com': { key: 'site:reddit.com', expiresAt: now + 300_000 } },
      now,
    );
    expect(unblocked.blocked).toBe(false);

    // Focus mode blocks distracting category but allows productivity
    const focusBlock = computeBlockStatus(
      'youtube.com',
      todayRecord,
      settings,
      {
        active: true,
        mode: 'focus',
        startedAt: now,
        endsAt: now + 1500_000,
        durationMinutes: 25,
        blockedCategoryIds: ['social', 'video'],
      },
      {},
      now,
    );
    expect(focusBlock.blocked).toBe(true);
    expect(focusBlock.reasonType).toBe('focus_mode');

    const focusAllow = computeBlockStatus(
      'github.com',
      todayRecord,
      settings,
      {
        active: true,
        mode: 'focus',
        startedAt: now,
        endsAt: now + 1500_000,
        durationMinutes: 25,
        blockedCategoryIds: ['social', 'video'],
      },
      {},
      now,
    );
    expect(focusAllow.blocked).toBe(false);
  });

  it('flushes active tracking immediately on FORCE_SYNC', async () => {
    vi.useFakeTimers();
    const t0 = new Date(2026, 11, 12, 11, 0, 0, 0).getTime();
    vi.setSystemTime(t0);

    const engine = new ScreenlyTrackerEngine();
    await engine.init();
    await engine.evaluateTab(mockActiveTabs[0], t0);

    vi.setSystemTime(t0 + 30_000);
    const snap = (await engine.handleMessage({ type: 'FORCE_SYNC' })) as {
      todayRecord: DailyRecord;
      session: { active: boolean; domain: string | null };
    };

    expect(snap.session.active).toBe(true);
    expect(snap.session.domain).toBe('github.com');
    expect(snap.todayRecord.domains['github.com']).toBe(30);
  });

  it('keeps daily limit off by default and falls back cleanly when windows API is unavailable (mobile browsers)', async () => {
    expect(DEFAULT_SETTINGS.globalDailyLimitSeconds).toBeNull();

    const api = await import('../src/shared/browserApi');
    const origGetLastFocused = api.browser.windows.getLastFocused;
    // Simulate mobile browser environment without windows.getLastFocused
    (api.browser.windows as unknown as { getLastFocused?: unknown }).getLastFocused = undefined;

    const engine = new ScreenlyTrackerEngine();
    await engine.init();
    await engine.syncActiveTabFromBrowser(Date.now());
    const snap = (await engine.handleMessage({ type: 'GET_LIVE_SNAPSHOT' })) as {
      session: { active: boolean; domain: string | null };
    };
    expect(snap.session.active).toBe(true);
    expect(snap.session.domain).toBe('github.com');

    (api.browser.windows as unknown as { getLastFocused?: unknown }).getLastFocused = origGetLastFocused;
  });

  it('triggers scheduled focus blocks and continuous break reminder toasts', async () => {
    vi.useFakeTimers();
    const t0 = new Date(2026, 11, 12, 10, 0, 0, 0).getTime();
    vi.setSystemTime(t0);

    const scheduleSettings = {
      ...DEFAULT_SETTINGS,
      breakReminder: { enabled: true, intervalMinutes: 5, delivery: 'in_page' as const },
      focusSchedules: [
        {
          id: 'morning',
          name: 'Morning Deep Work',
          enabled: true,
          days: [0, 1, 2, 3, 4, 5, 6],
          startMinutes: 9 * 60,
          endMinutes: 12 * 60,
          blockedCategoryIds: ['social'],
        },
      ],
    };

    const schedBlock = computeBlockStatus(
      'reddit.com',
      undefined,
      scheduleSettings,
      { active: false, mode: 'focus', startedAt: null, endsAt: null, durationMinutes: 25, blockedCategoryIds: [] },
      {},
      t0,
    );
    expect(schedBlock.blocked).toBe(true);
    expect(schedBlock.reasonType).toBe('scheduled_focus');
    expect(schedBlock.scheduleName).toBe('Morning Deep Work');

    const engine = new ScreenlyTrackerEngine();
    await engine.init();
    await engine.handleMessage({ type: 'UPDATE_SETTINGS', settings: scheduleSettings });
    await engine.evaluateTab(mockActiveTabs[0], t0);

    // Advance 5 minutes across 5 heartbeats (within MAX_UNFLUSHED_GAP_MS) to trigger 5m break reminder
    for (let i = 1; i <= 5; i++) {
      const nextTime = t0 + i * 65_000;
      vi.setSystemTime(nextTime);
      await engine.flushElapsed(nextTime);
    }

    expect(
      sentTabMessages.some(
        (m) => (m.message as { type?: string }).type === 'SCREENLY_SHOW_BREAK_TOAST',
      ),
    ).toBe(true);

    // Retention auto-cleanup prunes records older than 30 days
    const sample: Record<string, DailyRecord> = {
      '2026-10-01': { date: '2026-10-01', domains: { 'github.com': 600 }, hours: {}, updatedAt: 1 },
      '2026-12-10': { date: '2026-12-10', domains: { 'github.com': 600 }, hours: {}, updatedAt: 2 },
    };
    const pruned = await pruneRecordsByRetention(sample, '30d', '2026-12-12');
    expect(pruned.prunedCount).toBe(1);
    expect(pruned.records['2026-10-01']).toBeUndefined();
    expect(pruned.records['2026-12-10']).toBeDefined();
  });

  it('preserves active live session and prevents visit inflation when opening/closing the extension popup', async () => {
    vi.useFakeTimers();
    const t0 = new Date(2026, 11, 12, 12, 0, 0, 0).getTime();
    vi.setSystemTime(t0);

    const engine = new ScreenlyTrackerEngine();
    await engine.init();
    await engine.evaluateTab(mockActiveTabs[0], t0);

    // Chrome blurs browser window when popup opens
    mockWindowFocused = false;
    await engine.onWindowFocusChanged(-1);

    // 40ms later Popup opens & queries snapshot while connected
    vi.setSystemTime(t0 + 40);
    await engine.onPopupConnected();
    const snap = (await engine.handleMessage(
      { type: 'GET_LIVE_SNAPSHOT' },
      { url: 'chrome-extension://test/popup.html' },
    )) as {
      session: { active: boolean; domain: string | null };
      todayRecord: DailyRecord;
    };

    expect(snap.session.active).toBe(true);
    expect(snap.session.domain).toBe('github.com');
    expect(snap.todayRecord.visits?.['github.com']).toBe(1);

    // Popup closes and focus returns to browser window — should NOT count as a second visit
    engine.onPopupDisconnected();
    mockWindowFocused = true;
    vi.setSystemTime(t0 + 3000);
    await engine.onWindowFocusChanged(1);

    const afterClose = (await engine.handleMessage({ type: 'GET_LIVE_SNAPSHOT' })) as {
      todayRecord: DailyRecord;
    };
    expect(afterClose.todayRecord.visits?.['github.com']).toBe(1);
  });

  it('resumes active tracking automatically on heartbeat after focus or schedule block ends', async () => {
    vi.useFakeTimers();
    const t0 = new Date(2026, 11, 12, 11, 59, 0, 0).getTime();
    vi.setSystemTime(t0);

    mockActiveTabs = [
      {
        id: 22,
        windowId: 1,
        index: 0,
        highlighted: true,
        pinned: false,
        incognito: false,
        active: true,
        url: 'https://reddit.com/r/typescript',
        title: 'TypeScript',
        audible: false,
      },
    ];

    const engine = new ScreenlyTrackerEngine();
    await engine.init();
    await engine.handleMessage({
      type: 'UPDATE_SETTINGS',
      settings: {
        ...DEFAULT_SETTINGS,
        focusSchedules: [
          {
            id: 'noon',
            name: 'Pre-Lunch Block',
            enabled: true,
            days: [0, 1, 2, 3, 4, 5, 6],
            startMinutes: 11 * 60,
            endMinutes: 12 * 60,
            blockedCategoryIds: ['social'],
          },
        ],
      },
    });
    await engine.evaluateTab(mockActiveTabs[0], t0);

    // Blocked at 11:59
    const duringBlock = (await engine.handleMessage({ type: 'GET_LIVE_SNAPSHOT' })) as {
      session: { active: boolean };
    };
    expect(duringBlock.session.active).toBe(false);

    // At 12:00:05 schedule expires; heartbeat should clear block and resume tracking automatically
    vi.setSystemTime(t0 + 65_000);
    await engine.onAlarm({ name: 'screenly_heartbeat', scheduledTime: t0 + 65_000 });
    const afterSchedule = (await engine.handleMessage({ type: 'GET_LIVE_SNAPSHOT' })) as {
      session: { active: boolean; domain: string | null };
    };
    expect(afterSchedule.session.active).toBe(true);
    expect(afterSchedule.session.domain).toBe('reddit.com');
  });

  it('resets all settings and active focus state via RESET_ALL_SETTINGS without erasing tracked data', async () => {
    const engine = new ScreenlyTrackerEngine();
    await engine.init();
    await engine.evaluateTab(mockActiveTabs[0], Date.now());
    await engine.flushElapsed(Date.now() + 25_000, { persistNow: true });

    await engine.handleMessage({
      type: 'UPDATE_SETTINGS',
      settings: {
        ...DEFAULT_SETTINGS,
        globalDailyLimitSeconds: 5400,
        appearance: { theme: 'light', accent: 'emerald' },
      },
    });
    await engine.handleMessage({ type: 'START_FOCUS', durationMinutes: 25 });

    const resetRes = (await engine.handleMessage({ type: 'RESET_ALL_SETTINGS' })) as {
      ok: boolean;
      settings: typeof DEFAULT_SETTINGS;
    };
    expect(resetRes.ok).toBe(true);
    expect(resetRes.settings.appearance).toEqual(DEFAULT_SETTINGS.appearance);
    expect(resetRes.settings.globalDailyLimitSeconds).toBeNull();

    const snapAfter = (await engine.handleMessage({ type: 'GET_LIVE_SNAPSHOT' })) as {
      focus: { active: boolean };
      todayRecord: DailyRecord;
    };
    expect(snapAfter.focus.active).toBe(false);
    expect(snapAfter.todayRecord.domains['github.com']).toBeGreaterThanOrEqual(25);
  });
});
