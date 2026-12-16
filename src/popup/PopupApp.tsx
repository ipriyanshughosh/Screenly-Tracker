import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Flame, Pause, Play, Square } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { SnowfallOverlay } from '../components/SnowfallOverlay';
import { CategoryPill } from '../components/CategoryPill';
import { FooterSignature } from '../components/FooterSignature';
import { getLimitStatusInfo, ProgressRing } from '../components/ProgressRing';
import { RefreshButton } from '../components/RefreshButton';
import { SiteIcon } from '../components/SiteIcon';
import { buildSiteUsageList } from '../shared/analytics';
import { browser, openOrFocusDashboard } from '../shared/browserApi';
import { cleanPageTitle, makeTitleEntryKey } from '../shared/categorization';
import { STORAGE_KEYS } from '../shared/constants';
import { sendBgMessage } from '../shared/messaging';
import { applyAppearance, resolveHolidayPreferences } from '../shared/theme';
import { formatCountdown, formatDuration } from '../shared/time';
import type { DailyRecord, LiveSnapshot } from '../shared/types';

export const PopupApp: React.FC = () => {
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState(true);

  const applySnapshot = useCallback((snap: LiveSnapshot) => {
    setSnapshot(snap);
    setTickNow(snap.now);
    setLoading(false);
    applyAppearance(snap.settings.appearance);
  }, []);

  const fetchSnapshot = useCallback(async () => {
    try {
      const snap = await sendBgMessage({ type: 'GET_LIVE_SNAPSHOT' });
      applySnapshot(snap);
    } catch {
      setLoading(false);
    }
  }, [applySnapshot]);

  const handleForceSync = useCallback(async () => {
    const snap = await sendBgMessage({ type: 'FORCE_SYNC' });
    applySnapshot(snap);
  }, [applySnapshot]);

  useEffect(() => {
    let popupPort: browser.Runtime.Port | null = null;
    try {
      if (typeof browser.runtime?.connect === 'function') {
        popupPort = browser.runtime.connect({ name: 'screenly_popup' });
      }
    } catch {
      // Non-fatal in unsupported contexts
    }

    void fetchSnapshot();
    const timer = setInterval(() => setTickNow(Date.now()), 1000);
    // Fast 3s sync while popup is open + storage listener for instant updates
    const refreshTimer = setInterval(() => void fetchSnapshot(), 3_000);

    const onStorageChange = (
      changes: Record<string, browser.Storage.StorageChange>,
      area: string,
    ) => {
      if (area !== 'local') return;
      if (
        changes[STORAGE_KEYS.SETTINGS] ||
        changes[STORAGE_KEYS.FOCUS_STATE] ||
        changes[STORAGE_KEYS.LIVE_SESSION] ||
        changes[STORAGE_KEYS.DAILY_SUMMARIES]
      ) {
        void fetchSnapshot();
      }
    };

    browser.storage.onChanged.addListener(onStorageChange);
    return () => {
      clearInterval(timer);
      clearInterval(refreshTimer);
      browser.storage.onChanged.removeListener(onStorageChange);
      try {
        popupPort?.disconnect();
      } catch {
        // Ignore already disconnected port
      }
    };
  }, [fetchSnapshot]);

  const computed = useMemo(() => {
    if (!snapshot) return null;

    const { session, todayRecord, settings, focus, domainMeta, now } = snapshot;
    const isActivelyTracking = Boolean(session.active && session.domain && !settings.trackingPaused);
    const todayStartDate = new Date(tickNow);
    todayStartDate.setHours(0, 0, 0, 0);
    const effectiveStartMs = Math.max(now, todayStartDate.getTime());
    const extraSecs = isActivelyTracking
      ? Math.max(0, Math.min(180, (tickNow - effectiveStartMs) / 1000))
      : 0;

    const liveTodayRecord: DailyRecord = {
      ...todayRecord,
      domains: { ...todayRecord.domains },
      titles: todayRecord.titles ? { ...todayRecord.titles } : {},
    };

    if (isActivelyTracking && session.domain && extraSecs > 0) {
      liveTodayRecord.domains[session.domain] =
        (liveTodayRecord.domains[session.domain] ?? 0) + extraSecs;
      const cleanTitle = cleanPageTitle(session.title, session.domain);
      const tKey = makeTitleEntryKey(session.domain, cleanTitle);
      liveTodayRecord.titles![tKey] = {
        domain: session.domain,
        title: cleanTitle,
        seconds: (liveTodayRecord.titles![tKey]?.seconds ?? 0) + extraSecs,
      };
    }

    const totalSeconds = Object.values(liveTodayRecord.domains).reduce((acc, v) => acc + v, 0);
    const siteList = buildSiteUsageList([liveTodayRecord], domainMeta, settings);
    const topSites = siteList.slice(0, 5).map((item) => ({
      ...item,
      isActive: isActivelyTracking && session.domain === item.domain,
    }));

    const maxSiteSeconds = topSites[0]?.seconds ?? 0;
    const limitStatus = getLimitStatusInfo(
      totalSeconds,
      settings.globalDailyLimitSeconds,
      settings.trackingPaused,
    );

    const focusRemainingSecs =
      focus.active && focus.endsAt ? Math.max(0, Math.ceil((focus.endsAt - tickNow) / 1000)) : 0;

    const activeLabel =
      isActivelyTracking && session.domain
        ? settings.displayMode === 'domain'
          ? session.domain
          : cleanPageTitle(session.title, session.domain)
        : null;

    return {
      isActivelyTracking,
      activeLabel,
      totalSeconds,
      topSites,
      maxSiteSeconds,
      limitStatus,
      focusActive: focus.active && focusRemainingSecs > 0,
      focusRemainingSecs,
    };
  }, [snapshot, tickNow]);

  const handleTogglePause = useCallback(async () => {
    if (!snapshot) return;
    await sendBgMessage({
      type: 'TOGGLE_PAUSE',
      paused: !snapshot.settings.trackingPaused,
    });
    await fetchSnapshot();
  }, [snapshot, fetchSnapshot]);

  const handleToggleFocus = useCallback(async () => {
    if (!snapshot) return;
    if (computed?.focusActive) {
      await sendBgMessage({ type: 'STOP_FOCUS' });
    } else {
      await sendBgMessage({
        type: 'START_FOCUS',
        durationMinutes: snapshot.settings.focusDefaultMinutes,
        blockedCategoryIds: snapshot.settings.focusBlockedCategoryIds,
      });
    }
    await fetchSnapshot();
  }, [snapshot, computed?.focusActive, fetchSnapshot]);

  // Keyboard shortcuts (Alt+F, Alt+P)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        e.preventDefault();
        void handleToggleFocus();
      } else if (k === 'p') {
        e.preventDefault();
        void handleTogglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleFocus, handleTogglePause]);

  const handleRecategorize = async (domain: string, categoryId: string) => {
    if (!snapshot) return;
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            settings: {
              ...prev.settings,
              domainRules: {
                ...prev.settings.domainRules,
                [domain]: {
                  domain,
                  categoryId,
                  dailyLimitSeconds: prev.settings.domainRules[domain]?.dailyLimitSeconds ?? null,
                  updatedAt: Date.now(),
                },
              },
            },
          }
        : prev,
    );
    await sendBgMessage({ type: 'SET_DOMAIN_CATEGORY', domain, categoryId });
  };

  const handleOpenDashboard = async () => {
    await openOrFocusDashboard();
    window.close();
  };

  const logoStatus = snapshot?.settings.trackingPaused
    ? 'paused'
    : computed?.focusActive
      ? 'focus'
      : 'active';

  const liveSecondsRemainder = computed ? Math.floor(computed.totalSeconds) % 60 : 0;
  const holidayPref = useMemo(
    () => resolveHolidayPreferences(snapshot?.settings.appearance, new Date(tickNow)),
    [snapshot?.settings.appearance, tickNow],
  );

  useEffect(() => {
    if (snapshot?.settings.appearance) {
      applyAppearance(snapshot.settings.appearance);
    }
  }, [snapshot?.settings.appearance, holidayPref.inSeason, holidayPref.hatEnabled, holidayPref.snowEnabled]);

  return (
    <div
      className="relative screenly-popup-root p-2 flex flex-col select-none overflow-x-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <SnowfallOverlay compact enabled={holidayPref.snowEnabled} />

      {/* Symmetrical Rounded Studio Popup Frame (fits comfortably under 600px popup ceiling with zero outer scrollbar) */}
      <div
        className="relative z-10 w-full rounded-[22px] p-2.5 flex flex-col gap-2"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-hairline-strong)',
          boxShadow: 'var(--card-shadow)',
        }}
      >
        {/* Header — Clean Centered Brand + Status + Refresh */}
        <header className="flex items-center justify-between gap-2.5 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <AnimatedLogo
              size="sm"
              status={logoStatus}
              showHolidayHat={holidayPref.hatEnabled}
            />
            <h1 className="screenly-wordmark text-[18px] leading-none text-white whitespace-nowrap">
              Screenly
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {computed && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap"
                style={{
                  color: computed.limitStatus.color,
                  backgroundColor: computed.limitStatus.bg,
                  borderColor: computed.limitStatus.border,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: computed.limitStatus.color }}
                />
                {computed.limitStatus.label}
              </span>
            )}
            <RefreshButton compact onRefresh={handleForceSync} />
          </div>
        </header>

        {/* Hero Metric */}
        <section className="screenly-card screenly-card-enter !rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex flex-col justify-between min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Today&apos;s Screen Time
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-[30px] font-bold text-white tabular-nums tracking-tight leading-none">
                {loading && !computed ? '0m' : computed ? formatDuration(computed.totalSeconds) : '0m'}
              </span>
              {computed?.isActivelyTracking && computed.totalSeconds >= 60 && (
                <span className="text-[11px] font-medium text-emerald-400/90 tabular-nums">
                  {String(liveSecondsRemainder).padStart(2, '0')}s
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400 mt-1">
              {snapshot?.settings.globalDailyLimitSeconds
                ? `Goal: ${formatDuration(snapshot.settings.globalDailyLimitSeconds)}`
                : 'Daily limit off'}
            </p>
          </div>

          <ProgressRing
            usedSeconds={computed?.totalSeconds ?? 0}
            limitSeconds={snapshot?.settings.globalDailyLimitSeconds ?? null}
            paused={snapshot?.settings.trackingPaused}
            size={72}
            strokeWidth={6}
            compact
          />
        </section>

        {/* Top 5 Sites Today — Two-Line Spacious Symmetry */}
        <section
          className="screenly-card screenly-card-enter !rounded-2xl p-3 overflow-hidden"
          style={{ animationDelay: '40ms' }}
        >
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-semibold text-zinc-200">Most Used Today</h2>
            <span className="text-[10px] text-zinc-500 tabular-nums">
              {computed?.topSites.length ?? 0} {computed?.topSites.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {!computed || computed.topSites.length === 0 ? (
            <div className="py-5 text-center text-xs text-zinc-500">
              Browse any website to start logging local time.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 max-h-[218px] overflow-y-auto screenly-scroll">
              {computed.topSites.map((site) => {
                const barRatio =
                  computed.maxSiteSeconds > 0
                    ? Math.max(0.05, Math.min(1, site.seconds / computed.maxSiteSeconds))
                    : 0.05;
                return (
                  <div
                    key={site.key}
                    className="screenly-subcard rounded-xl px-2.5 py-1.5 flex flex-col gap-1"
                  >
                    {/* Line 1: Icon + Full Domain Name + Live indicator + Time */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <SiteIcon
                          domain={site.domain}
                          favIconDataUri={site.favIconDataUri}
                          accentColor={site.category.color}
                          size="sm"
                        />
                        <span
                          className="text-xs font-semibold text-zinc-100 truncate"
                          title={`${site.displayLabel} · ${site.visits} ${site.visits === 1 ? 'Time Opened' : 'Times Opened'} (avg ${formatDuration(site.avgSessionSeconds)})`}
                        >
                          {site.displayLabel}
                        </span>
                        {site.isActive && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                            title="Currently active"
                          />
                        )}
                      </div>
                      <span className="text-xs font-semibold text-zinc-100 tabular-nums shrink-0">
                        {formatDuration(site.seconds)}
                      </span>
                    </div>

                    {/* Line 2: Visit count + Compact Category selector */}
                    <div className="flex items-center justify-between gap-2 pl-7">
                      <span className="text-[10px] text-zinc-400 tabular-nums truncate">
                        {site.visits} {site.visits === 1 ? 'Time Opened' : 'Times Opened'}
                      </span>
                      <CategoryPill
                        category={site.category}
                        categories={snapshot?.settings.categories ?? []}
                        editable
                        compact
                        onSelectCategory={(catId) => handleRecategorize(site.domain, catId)}
                      />
                    </div>

                    {/* Proportional Bar */}
                    <div className="h-[3px] w-full bg-white/[0.06] rounded-full overflow-hidden">
                      <div
                        className="h-full w-full rounded-full"
                        style={{
                          backgroundColor: site.category.color,
                          transformOrigin: 'left',
                          transform: `scaleX(${barRatio})`,
                          transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Quick Controls — Single-line crisp symmetry */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleToggleFocus}
            title="Shortcut: Alt+F"
            className={`screenly-glass-btn flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              computed?.focusActive
                ? '!bg-purple-500/20 !border-purple-400/45 text-purple-200'
                : 'text-zinc-200'
            }`}
          >
            {computed?.focusActive ? (
              <>
                <Square className="w-3 h-3 fill-current text-purple-400 shrink-0" />
                <span className="tabular-nums">Focus {formatCountdown(computed.focusRemainingSecs)}</span>
              </>
            ) : (
              <>
                <Flame className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span>Focus ({snapshot?.settings.focusDefaultMinutes ?? 25}m)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleTogglePause}
            title="Shortcut: Alt+P"
            className={`screenly-glass-btn flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              snapshot?.settings.trackingPaused
                ? '!bg-amber-500/20 !border-amber-400/45 text-amber-200'
                : 'text-zinc-200'
            }`}
          >
            {snapshot?.settings.trackingPaused ? (
              <>
                <Play className="w-3 h-3 fill-current text-amber-400 shrink-0" />
                <span>Resume Tracking</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span>Pause Tracking</span>
              </>
            )}
          </button>
        </div>

        {/* Primary CTA + Signature */}
        <button
          type="button"
          onClick={handleOpenDashboard}
          className="screenly-primary-btn w-full py-2 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>View Detailed Report</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <FooterSignature compact />
      </div>
    </div>
  );
};
