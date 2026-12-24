import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Play,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
} from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { FooterSignature } from '../components/FooterSignature';
import { RefreshButton } from '../components/RefreshButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { SnowfallOverlay } from '../components/SnowfallOverlay';
import { computeDashboardAnalytics } from '../shared/analytics';
import { browser } from '../shared/browserApi';
import { cleanPageTitle, makeTitleEntryKey, resolveDomainCategoryId } from '../shared/categorization';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../shared/constants';
import { sendBgMessage } from '../shared/messaging';
import {
  getDailyRecords,
  getDomainMeta,
  getFocusState,
  getSettings,
  loadSamplePreviewData,
} from '../shared/storage';
import { applyAppearance, normalizeDashboardOrder, resolveHolidayPreferences } from '../shared/theme';
import {
  formatCountdown,
  formatRangeLabel,
  shiftAnchorKey,
  toDateKey,
} from '../shared/time';
import type {
  DailyRecord,
  DashboardCardId,
  DateRangeMode,
  DomainMeta,
  FocusState,
  LiveSession,
  TrackerSettings,
} from '../shared/types';
import { ActivityHeatmap } from './components/ActivityHeatmap';
import { CategoriesDonutCard } from './components/CategoriesDonutCard';
import type { ExpandedCardId } from './components/ExpandedCardModal';
import { MostUsedSitesCard } from './components/MostUsedSitesCard';
import { ProductivityScoreBar } from './components/ProductivityScoreBar';
import type { SettingsTab } from './components/SettingsModal';
import { StackedActivityChart } from './components/StackedActivityChart';
import { SummaryCard } from './components/SummaryCard';
import { TodayLimitCard } from './components/TodayLimitCard';

// Lazy-load heavy modals to keep initial Dashboard bundle fast and lean
const FocusModal = lazy(() =>
  import('../components/FocusModal').then((m) => ({ default: m.FocusModal })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const ExpandedCardModal = lazy(() =>
  import('./components/ExpandedCardModal').then((m) => ({ default: m.ExpandedCardModal })),
);
const ReportCardModal = lazy(() =>
  import('./components/ReportCardModal').then((m) => ({ default: m.ReportCardModal })),
);

const DASHBOARD_MODE_STORAGE_KEY = 'screenly_dashboard_mode';

function readStoredDashboardMode(): DateRangeMode {
  try {
    const saved = localStorage.getItem(DASHBOARD_MODE_STORAGE_KEY);
    if (saved === 'day' || saved === 'week' || saved === 'month') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'week';
}

export const DashboardApp: React.FC = () => {
  const [mode, setMode] = useState<DateRangeMode>(() => readStoredDashboardMode());
  const handleModeChange = useCallback((next: DateRangeMode) => {
    setMode(next);
    try {
      localStorage.setItem(DASHBOARD_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);
  const [anchorKey, setAnchorKey] = useState<string>(() => toDateKey(new Date()));
  const [recordsMap, setRecordsMap] = useState<Record<string, DailyRecord>>({});
  const [domainMeta, setDomainMeta] = useState<Record<string, DomainMeta>>({});
  const [settings, setSettings] = useState<TrackerSettings>(DEFAULT_SETTINGS);
  const [activeScheduleName, setActiveScheduleName] = useState<string | null>(null);
  const [focus, setFocus] = useState<FocusState>({
    active: false,
    mode: 'focus',
    startedAt: null,
    endsAt: null,
    durationMinutes: 25,
    blockedCategoryIds: ['social', 'video'],
  });
  const [session, setSession] = useState<LiveSession | null>(null);
  const [snapshotTime, setSnapshotTime] = useState<number>(() => Date.now());
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [initialLoaded, setInitialLoaded] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsOpenRef = React.useRef(settingsOpen);
  settingsOpenRef.current = settingsOpen;
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('appearance');
  const [reportCardOpen, setReportCardOpen] = useState(false);
  const [focusModalOpen, setFocusModalOpen] = useState(false);
  const [expandedCard, setExpandedCard] = useState<ExpandedCardId | null>(null);

  const loadAll = useCallback(async (forceSync = false) => {
    try {
      const snap = await sendBgMessage({
        type: forceSync ? 'FORCE_SYNC' : 'GET_LIVE_SNAPSHOT',
      });
      const [allRecords, allMeta] = await Promise.all([getDailyRecords(), getDomainMeta()]);
      setRecordsMap({ ...allRecords, [snap.todayRecord.date]: snap.todayRecord });
      setDomainMeta({ ...allMeta, ...snap.domainMeta });
      setSettings(snap.settings);
      if (!settingsOpenRef.current) {
        applyAppearance(snap.settings.appearance);
      }
      setFocus(snap.focus);
      setActiveScheduleName(snap.activeScheduleName);
      setSession(snap.session);
      setSnapshotTime(snap.now);
      setTickNow(snap.now);
    } catch {
      const [recs, meta, s, f] = await Promise.all([
        getDailyRecords(),
        getDomainMeta(),
        getSettings(),
        getFocusState(),
      ]);
      setRecordsMap(recs);
      setDomainMeta(meta);
      setSettings(s);
      if (!settingsOpenRef.current) {
        applyAppearance(s.appearance);
      }
      setFocus(f);
    } finally {
      setInitialLoaded(true);
    }
  }, []);

  const handleForceSync = useCallback(async () => {
    await loadAll(true);
  }, [loadAll]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
      window.scrollTo(0, 0);
    }
    void loadAll();
    const secTimer = setInterval(() => setTickNow(Date.now()), 1000);
    // Fast 5s background sync + instant sync when returning to the tab
    const syncTimer = setInterval(() => void loadAll(), 5_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadAll();
      }
    };

    const onStorageChange = (
      changes: Record<string, browser.Storage.StorageChange>,
      area: string,
    ) => {
      if (area !== 'local') return;
      if (changes[STORAGE_KEYS.SETTINGS]?.newValue) {
        const nextS = changes[STORAGE_KEYS.SETTINGS].newValue as TrackerSettings;
        setSettings(nextS);
        if (!settingsOpenRef.current) {
          applyAppearance(nextS.appearance);
        }
      }
      if (changes[STORAGE_KEYS.DAILY_RECORDS]?.newValue) {
        setRecordsMap(changes[STORAGE_KEYS.DAILY_RECORDS].newValue as Record<string, DailyRecord>);
      }
      if (changes[STORAGE_KEYS.FOCUS_STATE]?.newValue) {
        setFocus(changes[STORAGE_KEYS.FOCUS_STATE].newValue as FocusState);
      }
      if (changes[STORAGE_KEYS.LIVE_SESSION]?.newValue) {
        setSession(changes[STORAGE_KEYS.LIVE_SESSION].newValue as LiveSession);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    browser.storage.onChanged.addListener(onStorageChange);
    return () => {
      clearInterval(secTimer);
      clearInterval(syncTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      browser.storage.onChanged.removeListener(onStorageChange);
    };
  }, [loadAll]);

  const todayKey = toDateKey(new Date(tickNow));
  const isActivelyTracking = Boolean(session?.active && session?.domain && !settings.trackingPaused);

  const liveRecordsMap = useMemo(() => {
    if (!isActivelyTracking || !session?.domain) {
      return recordsMap;
    }
    const todayStart = new Date(tickNow);
    todayStart.setHours(0, 0, 0, 0);
    const effectiveSnapMs = Math.max(snapshotTime, todayStart.getTime());
    const extraSecs = Math.max(0, Math.min(180, (tickNow - effectiveSnapMs) / 1000));
    if (extraSecs <= 0) return recordsMap;

    const curToday = recordsMap[todayKey] ?? {
      date: todayKey,
      domains: {},
      hours: {},
      titles: {},
      tabSwitches: 0,
      updatedAt: tickNow,
    };
    const currentHour = String(new Date(tickNow).getHours());
    const cleanTitle = cleanPageTitle(session.title, session.domain);
    const tKey = makeTitleEntryKey(session.domain, cleanTitle);

    const nextToday: DailyRecord = {
      ...curToday,
      domains: {
        ...curToday.domains,
        [session.domain]: (curToday.domains[session.domain] ?? 0) + extraSecs,
      },
      hours: {
        ...curToday.hours,
        [currentHour]: {
          ...(curToday.hours[currentHour] ?? {}),
          [session.domain]: (curToday.hours[currentHour]?.[session.domain] ?? 0) + extraSecs,
        },
      },
      titles: {
        ...(curToday.titles ?? {}),
        [tKey]: {
          domain: session.domain,
          title: cleanTitle,
          seconds: (curToday.titles?.[tKey]?.seconds ?? 0) + extraSecs,
        },
      },
    };
    return { ...recordsMap, [todayKey]: nextToday };
  }, [recordsMap, isActivelyTracking, session, tickNow, snapshotTime, todayKey]);

  const stableHeatmapAnalytics = useMemo(
    () => computeDashboardAnalytics(mode, anchorKey, recordsMap, domainMeta, settings, todayKey),
    [mode, anchorKey, recordsMap, domainMeta, settings, todayKey],
  );

  const analytics = useMemo(
    () => computeDashboardAnalytics(mode, anchorKey, liveRecordsMap, domainMeta, settings, todayKey),
    [mode, anchorKey, liveRecordsMap, domainMeta, settings, todayKey],
  );

  const todayRecord = liveRecordsMap[todayKey] ?? {
    date: todayKey,
    domains: {},
    hours: {},
    titles: {},
    tabSwitches: 0,
    updatedAt: tickNow,
  };
  const todayUsedSeconds = Object.values(todayRecord.domains).reduce((acc, v) => acc + v, 0);

  const rangeLabel = useMemo(
    () => formatRangeLabel(mode, anchorKey, todayKey),
    [mode, anchorKey, todayKey],
  );
  const canStepForward = shiftAnchorKey(mode, anchorKey, 1) <= todayKey || anchorKey < todayKey;
  const focusRemainingSecs =
    focus.active && focus.endsAt ? Math.max(0, Math.ceil((focus.endsAt - tickNow) / 1000)) : 0;
  const isFocusRunning = focus.active && focusRemainingSecs > 0;

  const hasAnyHistory = Object.keys(liveRecordsMap).length > 0;

  const handleRecategorizeDomain = useCallback(async (domain: string, categoryId: string) => {
    setSettings((prev) => ({
      ...prev,
      domainRules: {
        ...prev.domainRules,
        [domain]: {
          domain,
          categoryId,
          dailyLimitSeconds: prev.domainRules[domain]?.dailyLimitSeconds ?? null,
          updatedAt: Date.now(),
        },
      },
    }));
    await sendBgMessage({ type: 'SET_DOMAIN_CATEGORY', domain, categoryId });
  }, []);

  const handleSetSiteLimit = useCallback(
    async (domain: string, limitSeconds: number | null) => {
      const nextSettings: TrackerSettings = {
        ...settings,
        domainRules: {
          ...settings.domainRules,
          [domain]: {
            domain,
            categoryId:
              settings.domainRules[domain]?.categoryId ??
              resolveDomainCategoryId(domain, settings, domainMeta[domain]?.lastTitle),
            dailyLimitSeconds: limitSeconds,
            updatedAt: Date.now(),
          },
        },
      };
      setSettings(nextSettings);
      await sendBgMessage({ type: 'UPDATE_SETTINGS', settings: nextSettings });
    },
    [settings, domainMeta],
  );

  const handleToggleIgnoreDomain = useCallback(
    async (domain: string) => {
      const exists = settings.ignoreDomains.includes(domain);
      const nextIgnore = exists
        ? settings.ignoreDomains.filter((d) => d !== domain)
        : [...settings.ignoreDomains, domain];
      const nextSettings: TrackerSettings = {
        ...settings,
        ignoreDomains: nextIgnore,
      };
      setSettings(nextSettings);
      await sendBgMessage({ type: 'UPDATE_SETTINGS', settings: nextSettings });
    },
    [settings],
  );

  const handleTogglePause = useCallback(async () => {
    await sendBgMessage({ type: 'TOGGLE_PAUSE', paused: !settings.trackingPaused });
    await loadAll();
  }, [settings.trackingPaused, loadAll]);

  const handleStartFocus = useCallback(
    async (minutes: number, blockedIds: string[]) => {
      await sendBgMessage({
        type: 'START_FOCUS',
        durationMinutes: minutes,
        blockedCategoryIds: blockedIds,
      });
      await loadAll();
    },
    [loadAll],
  );

  const handleStopFocus = useCallback(async () => {
    await sendBgMessage({ type: 'STOP_FOCUS' });
    await loadAll();
  }, [loadAll]);

  // Global Keyboard Shortcuts: Alt+F (Focus), Alt+P (Pause/Resume), Esc (close modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isTyping) return;

      if (e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'f') {
          e.preventDefault();
          if (isFocusRunning) {
            void handleStopFocus();
          } else {
            void handleStartFocus(settings.focusDefaultMinutes, settings.focusBlockedCategoryIds);
          }
        } else if (k === 'p') {
          e.preventDefault();
          void handleTogglePause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isFocusRunning,
    handleStartFocus,
    handleStopFocus,
    handleTogglePause,
    settings.focusDefaultMinutes,
    settings.focusBlockedCategoryIds,
  ]);

  const openSettings = (tab: SettingsTab) => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const holidayPref = useMemo(
    () => resolveHolidayPreferences(settings.appearance, new Date(tickNow)),
    [settings.appearance, tickNow],
  );

  const savedTheme = settings.appearance.theme;
  const savedAccent = settings.appearance.accent;
  const holidayInSeason = holidayPref.inSeason;
  const holidayHat = holidayPref.hatEnabled;
  const holidaySnow = holidayPref.snowEnabled;

  useEffect(() => {
    // Do not overwrite unsaved theme/accent live preview while SettingsModal is open
    if (!settingsOpen) {
      applyAppearance(settings.appearance);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsOpen, savedTheme, savedAccent, holidayInSeason, holidayHat, holidaySnow]);

  return (
    <div className="relative min-h-screen bg-black text-zinc-100 flex flex-col">
      <SnowfallOverlay enabled={holidayPref.snowEnabled} />
      <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-6 pt-3.5 sm:pt-5 pb-2 flex-1 flex flex-col gap-3 sm:gap-4">
        {/* Top Navigation Bar */}
        <header className="screenly-card screenly-card-enter px-3.5 sm:px-4 xl:px-5 py-2.5 sm:py-3 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 xl:gap-3">
          <div className="flex items-center gap-2.5 shrink-0 min-w-0">
            <AnimatedLogo
              size="md"
              status={settings.trackingPaused ? 'paused' : isFocusRunning ? 'focus' : 'active'}
              showHolidayHat={holidayPref.hatEnabled}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="screenly-wordmark text-[17px] text-white">Screenly</h1>
                {isActivelyTracking ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 border border-emerald-500/30 text-emerald-400 whitespace-nowrap">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
                    </span>
                    Live
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/[0.05] border border-white/[0.08] text-zinc-400 whitespace-nowrap">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    100% Local
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 truncate max-w-[155px] xl:max-w-[195px]">
                {settings.trackingPaused
                  ? 'Tracking paused'
                  : isActivelyTracking && session?.domain
                    ? `Active on ${session.domain}`
                    : 'Mindful Screen Time & Focus'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5 sm:gap-1 bg-[#0A0A0C] border border-white/[0.08] rounded-xl p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
              <button
                type="button"
                onClick={() => setAnchorKey((k) => shiftAnchorKey(mode, k, -1))}
                className="p-1 sm:p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] active:scale-95 transition-all cursor-pointer"
                aria-label="Previous period"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-1.5 sm:px-2 text-center min-w-[104px] xl:min-w-[132px]">
                <div className="text-xs font-semibold text-white leading-tight whitespace-nowrap">
                  {rangeLabel.primary}
                </div>
                <div className="text-[10px] text-zinc-500 leading-tight mt-0.5 whitespace-nowrap">
                  {rangeLabel.secondary}
                </div>
              </div>
              <button
                type="button"
                disabled={!canStepForward}
                onClick={() => setAnchorKey((k) => shiftAnchorKey(mode, k, 1))}
                className="p-1 sm:p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                aria-label="Next period"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <SegmentedControl
              ariaLabel="Date range granularity"
              value={mode}
              onChange={handleModeChange}
              options={[
                { value: 'day', label: 'Day' },
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
              ]}
            />
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 xl:gap-2 shrink-0 whitespace-nowrap">
            <RefreshButton showSyncedLabel onRefresh={handleForceSync} />

            <button
              type="button"
              onClick={() => setReportCardOpen(true)}
              title="Generate Shareable Report Card (PNG / PDF)"
              className="screenly-glass-btn inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-medium text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Award className="w-3.5 h-3.5 text-purple-400 shrink-0" />
              <span>Report Card</span>
            </button>

            {isFocusRunning ? (
              <button
                type="button"
                onClick={handleStopFocus}
                title="Shortcut: Alt+F"
                className="screenly-glass-btn inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl !bg-purple-500/20 !border-purple-400/45 text-xs font-semibold text-purple-200 cursor-pointer tabular-nums whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current text-purple-400 shrink-0" />
                <span>Focus {formatCountdown(focusRemainingSecs)} · Stop</span>
              </button>
            ) : activeScheduleName ? (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl bg-purple-500/15 border border-purple-500/35 text-xs font-medium text-purple-400 whitespace-nowrap"
                title="Scheduled Focus active"
              >
                <Flame className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span>{activeScheduleName}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setFocusModalOpen(true)}
                title="Focus Mode (Alt+F)"
                className="screenly-glass-btn inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-medium text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span>Focus</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTogglePause}
              title="Pause / Resume (Alt+P)"
              className={`screenly-glass-btn inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap ${
                settings.trackingPaused
                  ? '!bg-amber-500/20 !border-amber-400/45 text-amber-200'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              {settings.trackingPaused ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-current text-amber-400 shrink-0" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>Pause</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => openSettings('appearance')}
              className="screenly-glass-btn p-2 rounded-xl text-zinc-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Open Settings"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {initialLoaded && !hasAnyHistory && (
          <div className="screenly-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-zinc-300">
              <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-color)' }} />
              <span>
                Fresh local workspace — browse any site to record real activity automatically, or load a 14-day sample dataset to preview charts right away.
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                await loadSamplePreviewData();
                await sendBgMessage({ type: 'RELOAD_FROM_STORAGE' }).catch(() => undefined);
                await loadAll();
              }}
              className="screenly-primary-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
            >
              Preview with Sample Data
            </button>
          </div>
        )}

        {/* Full-Width Productivity Score Strip */}
        <ProductivityScoreBar
          analytics={analytics}
          onExpandSummary={() => setExpandedCard('summary')}
        />

        {/* Unified Symmetrical 2-Row x 3-Column Bento Grid (Ordered Dynamically) */}
        <main className="screenly-bento-grid">
          {normalizeDashboardOrder(settings.appearance.dashboardCardOrder).map(
            (cardId: DashboardCardId) => {
              switch (cardId) {
                case 'summary':
                  return (
                    <SummaryCard
                      key="summary"
                      analytics={analytics}
                      mode={mode}
                      onExpand={() => setExpandedCard('summary')}
                    />
                  );
                case 'limit':
                  return (
                    <TodayLimitCard
                      key="limit"
                      todayUsedSeconds={todayUsedSeconds}
                      todayRecord={todayRecord}
                      domainMeta={domainMeta}
                      settings={settings}
                      onOpenLimitsSettings={() => openSettings('limits')}
                      onExpand={() => setExpandedCard('limit')}
                    />
                  );
                case 'activity':
                  return (
                    <StackedActivityChart
                      key="activity"
                      bars={analytics.stackedBars}
                      averageSeconds={analytics.dailyAverageSeconds}
                      limitSeconds={settings.globalDailyLimitSeconds}
                      mode={mode}
                      onExpand={() => setExpandedCard('activity')}
                    />
                  );
                case 'heatmap':
                  return (
                    <ActivityHeatmap
                      key="heatmap"
                      matrix={stableHeatmapAnalytics.heatmapMatrix}
                      onExpand={() => setExpandedCard('heatmap')}
                    />
                  );
                case 'categories':
                  return (
                    <CategoriesDonutCard
                      key="categories"
                      mode={mode}
                      anchorKey={anchorKey}
                      recordsMap={liveRecordsMap}
                      domainMeta={domainMeta}
                      settings={settings}
                      onExpand={() => setExpandedCard('categories')}
                    />
                  );
                case 'sites':
                  return (
                    <MostUsedSitesCard
                      key="sites"
                      sites={analytics.siteList}
                      categories={settings.categories}
                      activeDomain={isActivelyTracking ? session?.domain : null}
                      onRecategorizeDomain={handleRecategorizeDomain}
                      onExpand={() => setExpandedCard('sites')}
                    />
                  );
              }
            },
          )}
        </main>
      </div>

      {/* Signature Footer */}
      <FooterSignature />

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {expandedCard && (
          <ExpandedCardModal
            cardId={expandedCard}
            mode={mode}
            anchorKey={anchorKey}
            rangeLabel={rangeLabel}
            analytics={analytics}
            recordsMap={liveRecordsMap}
            domainMeta={domainMeta}
            todayUsedSeconds={todayUsedSeconds}
            todayRecord={todayRecord}
            settings={settings}
            activeDomain={isActivelyTracking ? session?.domain : null}
            onClose={() => setExpandedCard(null)}
            onRecategorizeDomain={handleRecategorizeDomain}
            onSetSiteLimit={handleSetSiteLimit}
            onToggleIgnoreDomain={handleToggleIgnoreDomain}
            onOpenLimitsSettings={() => openSettings('limits')}
          />
        )}

        {focusModalOpen && (
          <FocusModal
            isOpen={focusModalOpen}
            categories={settings.categories}
            defaultMinutes={settings.focusDefaultMinutes}
            defaultBlockedIds={settings.focusBlockedCategoryIds}
            onClose={() => setFocusModalOpen(false)}
            onStart={handleStartFocus}
          />
        )}

        {reportCardOpen && (
          <ReportCardModal
            isOpen={reportCardOpen}
            todayKey={todayKey}
            recordsMap={liveRecordsMap}
            domainMeta={domainMeta}
            settings={settings}
            onClose={() => setReportCardOpen(false)}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            isOpen={settingsOpen}
            initialTab={settingsTab}
            settings={settings}
            dailyRecords={recordsMap}
            domainMeta={domainMeta}
            onClose={() => setSettingsOpen(false)}
            onSaveSettings={async (next) => {
              await sendBgMessage({ type: 'UPDATE_SETTINGS', settings: next });
              await loadAll();
            }}
            onDataMutated={() => loadAll()}
          />
        )}
      </Suspense>
    </div>
  );
};
