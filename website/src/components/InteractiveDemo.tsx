import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  BarChart3,
  Clock,
  Coffee,
  Download,
  Flame,
  LayoutGrid,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Target,
  Timer,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  INITIAL_SAMPLE_SITES,
  SAMPLE_HEATMAP,
  WEEKLY_DAY_LABELS,
  WEEKLY_HISTORY_DAYS,
  formatDurationCompact,
  type SiteSample,
} from '../data/screenlyData';
import { PortalCategoryMenu } from './PortalCategoryMenu';
import { ScrollReveal } from './ScrollReveal';
import { SlidingTabs } from './SlidingTabs';
import { WebsiteLogo } from './WebsiteLogo';

type DemoTab = 'dashboard' | 'popup' | 'guardrails';
type RangeMode = 'day' | 'week' | 'month';
type CardId = 'summary' | 'activity' | 'categories' | 'limit' | 'heatmap' | 'sites';

const HOUR_LABELS_COMPACT = ['12 AM', '4 AM', '8 AM', '12 PM', '4 PM', '8 PM', '11 PM'];

function formatLiveCounter(totalSec: number): { main: string; sec: string } {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return {
    main: h > 0 ? `${h}h ${m}m` : `${m}m`,
    sec: `${String(s).padStart(2, '0')}s`,
  };
}

export const InteractiveDemo: React.FC = () => {
  const [activeTab, setActiveTab] = useState<DemoTab>('dashboard');
  const [rangeMode, setRangeMode] = useState<RangeMode>('week');
  const [donutMode, setDonutMode] = useState<'week' | 'day'>('week');
  const [sites, setSites] = useState<SiteSample[]>(INITIAL_SAMPLE_SITES);
  const [activeSiteExtraSec, setActiveSiteExtraSec] = useState(39);
  const [trackingPaused, setTrackingPaused] = useState(false);
  const [focusActive, setFocusActive] = useState(false);
  const [focusRemainingSec, setFocusRemainingSec] = useState(25 * 60);
  const [goalMinutes, setGoalMinutes] = useState(240); // 4h goal
  const [syncSpinning, setSyncSpinning] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [expandedCard, setExpandedCard] = useState<CardId | null>(null);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredHeatCell, setHoveredHeatCell] = useState<{
    dayIdx: number;
    hourIdx: number;
    level: number;
  } | null>(null);

  // Guardrails Sandbox states
  const [overlayOpen, setOverlayOpen] = useState(true);
  const [overlayReason, setOverlayReason] = useState<'limit' | 'focus'>('focus');
  const [breathCountdown, setBreathCountdown] = useState(5);
  const [overrideNotice, setOverrideNotice] = useState<string | null>(null);
  const [breakToastOpen, setBreakToastOpen] = useState(true);

  // Real 1-second UI ticker matching Screenly's live sync architecture
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!trackingPaused) {
        setActiveSiteExtraSec((s) => s + 1);
      }
      if (focusActive) {
        setFocusRemainingSec((rem) => (rem > 1 ? rem - 1 : 25 * 60));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [trackingPaused, focusActive]);

  // Breathing 5s countdown inside Guardrails preview
  useEffect(() => {
    if (!overlayOpen || breathCountdown <= 0) return;
    const t = window.setTimeout(() => {
      setBreathCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [overlayOpen, breathCountdown]);

  // Close Expanded card modal on Esc & lock background page scroll
  useEffect(() => {
    if (!expandedCard) return;
    const rootEl = document.documentElement;
    const bodyEl = document.body;
    const prevRoot = rootEl.style.overflow;
    const prevBody = bodyEl.style.overflow;
    rootEl.style.overflow = 'hidden';
    bodyEl.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedCard(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      rootEl.style.overflow = prevRoot;
      bodyEl.style.overflow = prevBody;
      window.removeEventListener('keydown', onKey);
    };
  }, [expandedCard]);

  const liveSites = useMemo(() => {
    return sites.map((site, idx) =>
      idx === 0 ? { ...site, seconds: site.seconds + activeSiteExtraSec } : site,
    );
  }, [sites, activeSiteExtraSec]);

  const todayTotalSec = useMemo(
    () => liveSites.reduce((sum, s) => sum + s.seconds, 0),
    [liveSites],
  );

  // Build dynamic Mon-Sun dataset where Sun = liveSites
  const weeklyDays = useMemo(() => {
    const todayByCat: Record<string, number> = {};
    for (const s of liveSites) {
      todayByCat[s.categoryId] = (todayByCat[s.categoryId] ?? 0) + s.seconds / 60;
    }
    return [
      ...WEEKLY_HISTORY_DAYS,
      {
        label: 'Sun',
        dateLabel: 'Today',
        byCategory: todayByCat,
      },
    ];
  }, [liveSites]);

  // Category aggregation for Donut + Productivity Score
  const categoryBreakdown = useMemo(() => {
    const sourceMap: Record<string, number> = {};
    if (donutMode === 'day') {
      for (const s of liveSites) {
        sourceMap[s.categoryId] = (sourceMap[s.categoryId] ?? 0) + s.seconds;
      }
    } else {
      for (const day of weeklyDays) {
        for (const [catId, mins] of Object.entries(day.byCategory)) {
          sourceMap[catId] = (sourceMap[catId] ?? 0) + mins * 60;
        }
      }
    }

    const totalSec = Object.values(sourceMap).reduce((a, b) => a + b, 0);
    const rows = CATEGORIES.map((cat) => {
      const seconds = Math.round(sourceMap[cat.id] ?? 0);
      return {
        ...cat,
        seconds,
        pct: totalSec > 0 ? Math.round((seconds / totalSec) * 100) : 0,
      };
    })
      .filter((r) => r.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds);

    let prodSec = 0;
    let neutralSec = 0;
    let distractSec = 0;
    for (const r of rows) {
      if (r.valence === 'productive') prodSec += r.seconds;
      else if (r.valence === 'distracting') distractSec += r.seconds;
      else neutralSec += r.seconds;
    }

    const prodScore = totalSec > 0 ? Math.round((prodSec / totalSec) * 100) : 0;

    return {
      rows,
      totalSec,
      prodSec,
      neutralSec,
      distractSec,
      prodScore,
    };
  }, [donutMode, liveSites, weeklyDays]);

  const weeklyTotals = useMemo(() => {
    const dayTotalsMins = weeklyDays.map((d) =>
      Object.values(d.byCategory).reduce((sum, m) => sum + m, 0),
    );
    const sumMins = dayTotalsMins.reduce((a, b) => a + b, 0);
    const avgMins = Math.round(sumMins / dayTotalsMins.length);
    const maxMins = Math.max(...dayTotalsMins, goalMinutes > 0 ? goalMinutes + 25 : 260, 260);
    return { dayTotalsMins, sumMins, avgMins, maxMins };
  }, [weeklyDays, goalMinutes]);

  const displayedTotalSec =
    rangeMode === 'day'
      ? todayTotalSec
      : rangeMode === 'month'
        ? Math.round(weeklyTotals.sumMins * 60 * 3.8)
        : Math.round(weeklyTotals.sumMins * 60);

  const handleRecategorize = (domain: string, nextCategoryId: string) => {
    setSites((prev) =>
      prev.map((s) => (s.domain === domain ? { ...s, categoryId: nextCategoryId } : s)),
    );
  };

  const handleManualSync = () => {
    setSyncSpinning(true);
    setSyncNotice('Flushed active session locally');
    window.setTimeout(() => setSyncSpinning(false), 500);
    window.setTimeout(() => setSyncNotice(null), 2200);
  };

  const handleToggleFocus = () => {
    setFocusActive((prev) => {
      if (!prev) setFocusRemainingSec(25 * 60);
      return !prev;
    });
  };

  const handleExportSampleJson = () => {
    const payload = {
      app: 'Screenly : Mindful Screen Time Tracker',
      exportedAt: new Date().toISOString(),
      privacy: '100% Local Export — Zero Cloud Telemetry',
      todayTotalSeconds: todayTotalSec,
      productivityScorePct: categoryBreakdown.prodScore,
      sites: liveSites,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `screenly-sample-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const triggerOverlayPreview = (reason: 'limit' | 'focus') => {
    setOverlayReason(reason);
    setBreathCountdown(5);
    setOverrideNotice(null);
    setOverlayOpen(true);
  };

  // Limit SVG math
  const limitSeconds = goalMinutes > 0 ? goalMinutes * 60 : null;
  const limitPct = limitSeconds ? Math.min(100, Math.round((todayTotalSec / limitSeconds) * 100)) : 0;
  const remainingSec = limitSeconds ? limitSeconds - todayTotalSec : 0;
  const isOverLimit = limitSeconds !== null && remainingSec < 0;
  const limitColor =
    limitSeconds === null
      ? 'var(--accent-color)'
      : isOverLimit
        ? '#F43F5E'
        : limitPct >= 85
          ? '#F59E0B'
          : '#10B981';

  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    limitSeconds === null
      ? ringCircumference * 0.72
      : ringCircumference * (1 - limitPct / 100);

  // Category Donut SVG segments (symmetric subtle gap without clipping)
  const donutSegments = useMemo(() => {
    const radius = 50;
    const circ = 2 * Math.PI * radius;
    const total = categoryBreakdown.totalSec || 1;
    const rows = categoryBreakdown.rows.slice(0, 6);
    const gapPx = rows.length > 1 ? 4.5 : 0;
    let offset = 0;

    return rows.map((row) => {
      const sliceLen = (row.seconds / total) * circ;
      const drawLen = Math.max(2, sliceLen - gapPx);
      const seg = {
        ...row,
        drawLen,
        circ,
        offset: -offset,
      };
      offset += sliceLen;
      return seg;
    });
  }, [categoryBreakdown]);

  const liveTodayFormatted = formatLiveCounter(todayTotalSec);
  const logoStatus = trackingPaused ? 'paused' : focusActive ? 'focus' : 'active';

  return (
    <section id="live-demo" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-14 sm:py-18">
      <ScrollReveal>
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-7">
        <div>
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-color)] block mb-2">
            01 · Interactive Playground
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            Try Screenly Before Installing
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-2 max-w-xl">
            Click any site pill to recategorize live, inspect the 1s timer, or test Focus guardrails.
          </p>
        </div>

        {/* Mode Switcher Pill — sliding indicator */}
        <SlidingTabs
          ariaLabel="Interactive Demo View"
          value={activeTab}
          onChange={setActiveTab}
          className="grid grid-cols-3 md:inline-flex w-full md:w-auto"
          buttonClassName="px-2 sm:px-3.5 py-2 text-[11px] sm:text-xs"
          items={[
            { id: 'dashboard', label: 'Bento Dashboard', mobileLabel: 'Bento', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
            { id: 'popup', label: 'Toolbar Popup', mobileLabel: 'Popup', icon: <Clock className="w-3.5 h-3.5 shrink-0" /> },
            { id: 'guardrails', label: 'Mindful Overlay', mobileLabel: 'Overlay', icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> },
          ]}
        />
      </div>

      {/* TAB 1: SYMMETRICAL 2x3 BENTO DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="screenly-card p-4 sm:p-6">
          {/* Simulated Dashboard Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-3 min-w-0">
              <WebsiteLogo size="md" status={logoStatus} />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="screenly-wordmark text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    Screenly
                  </span>
                  {(trackingPaused || focusActive) && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
                        trackingPaused
                          ? 'border-zinc-500/30 text-[var(--text-muted)] bg-zinc-500/10'
                          : 'border-purple-500/40 text-purple-400 bg-purple-500/15'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          trackingPaused ? 'bg-zinc-400' : 'bg-purple-400 animate-pulse'
                        }`}
                      />
                      {trackingPaused
                        ? 'Paused'
                        : `Focus ${Math.floor(focusRemainingSec / 60)}:${String(focusRemainingSec % 60).padStart(2, '0')}`}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {syncNotice ?? 'Dec 7 – Dec 13 · Simulated Local Session'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
              {/* Day | Week | Month */}
              <SlidingTabs
                ariaLabel="Date range mode"
                value={rangeMode}
                onChange={setRangeMode}
                className="inline-flex !p-0.5 !rounded-xl"
                buttonClassName="px-2.5 py-1 text-xs !rounded-lg"
                items={[
                  { id: 'day', label: 'Day' },
                  { id: 'week', label: 'Week' },
                  { id: 'month', label: 'Month' },
                ]}
              />

              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleManualSync}
                  className="screenly-glass-btn h-8 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                  title="Force Flush Active Session"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncSpinning ? 'screenly-spin-once' : ''}`} />
                  <span className="hidden sm:inline">Sync</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleFocus}
                  className={`screenly-glass-btn h-8 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                    focusActive ? 'border-purple-500/50 text-purple-400' : ''
                  }`}
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span>{focusActive ? 'End Focus' : 'Focus'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTrackingPaused((p) => !p)}
                  className="screenly-glass-btn h-8 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                >
                  {trackingPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{trackingPaused ? 'Resume' : 'Pause'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportSampleJson}
                  className="screenly-glass-btn h-8 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                  title="Download sample local JSON report"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sample JSON</span>
                </button>
              </div>
            </div>
          </div>

          {/* Productivity Score Long Bar */}
          <div className="screenly-subcard px-3.5 sm:px-4 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap">
                Productivity Score
              </span>
              <span className="text-base sm:text-lg font-bold tabular-nums text-[var(--text-primary)]">
                {categoryBreakdown.prodScore}%
              </span>
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 whitespace-nowrap shrink-0">
                {categoryBreakdown.prodScore >= 60 ? 'Focused Flow' : 'Balanced Mix'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Work {formatDurationCompact(categoryBreakdown.prodSec)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-zinc-400" />
                Neutral {formatDurationCompact(categoryBreakdown.neutralSec)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Off-task {formatDurationCompact(categoryBreakdown.distractSec)}
              </span>
            </div>
          </div>

          {/* Symmetrical 2x3 Bento Grid */}
          <div className="screenly-bento-grid">
            {/* ROW 1, COL 1: Usage Summary */}
            <article className="screenly-card p-5 flex flex-col justify-between min-h-[340px]">
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Usage Summary
                    </h3>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Daily average &amp; smart highlights
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedCard('summary')}
                    className="screenly-glass-btn w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Expand Usage Summary"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-3xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                    {formatDurationCompact(weeklyTotals.avgMins * 60)}
                  </span>
                  <span className="text-xs font-medium text-emerald-400">↓ 11% from last week</span>
                </div>

                <div className="grid grid-cols-1 min-[440px]:grid-cols-[0.8fr_1.1fr_1.1fr] gap-2 mt-4">
                  <div className="screenly-subcard p-2.5 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap">
                      Total
                    </div>
                    <div className="text-xs font-semibold tabular-nums mt-0.5 text-[var(--text-primary)] whitespace-nowrap">
                      {formatDurationCompact(displayedTotalSec)}
                    </div>
                  </div>
                  <div className="screenly-subcard p-2.5 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap">
                      Busiest Day
                    </div>
                    <div className="text-xs font-semibold tabular-nums mt-0.5 text-[var(--text-primary)] whitespace-nowrap">
                      Tue · 5h 39m
                    </div>
                  </div>
                  <div className="screenly-subcard p-2.5 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap">
                      Most Used
                    </div>
                    <div
                      title={liveSites[0].domain}
                      className="text-xs font-semibold mt-0.5 text-[var(--text-primary)] truncate"
                    >
                      {liveSites[0].domain}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Smart Highlights
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>5-day balanced goal streak active</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Activity className="w-3.5 h-3.5 text-[var(--accent-color)] shrink-0" />
                  <span>Peak focus window: 9 AM – 11 AM</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <BarChart3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>301 tab context switches tracked</span>
                </div>
              </div>
            </article>

            {/* ROW 1, COL 2: Daily Activity Stacked Bar Chart */}
            <article className="screenly-card p-5 flex flex-col justify-between min-h-[340px]">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Daily Activity
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">Mon–Sun by category</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-subcard)] border border-[var(--border-hairline)] text-[var(--text-secondary)] tabular-nums">
                    Average {formatDurationCompact(weeklyTotals.avgMins * 60)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedCard('activity')}
                    className="screenly-glass-btn w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Expand Daily Activity"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Stacked Chart Area */}
              <div className="relative flex-1 min-h-[210px] flex flex-col justify-end pt-6 pb-1">
                {/* Average & Limit horizontal reference guides */}
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-zinc-500/45 pointer-events-none flex justify-end"
                  style={{
                    bottom: `${Math.min(92, (weeklyTotals.avgMins / weeklyTotals.maxMins) * 100)}%`,
                  }}
                >
                  <span className="-mt-4 text-[10px] font-medium px-1.5 rounded bg-[var(--bg-card)] text-[var(--text-muted)]">
                    Average
                  </span>
                </div>

                {goalMinutes > 0 && (
                  <div
                    className="absolute left-0 right-0 border-t border-rose-500/60 pointer-events-none flex justify-start"
                    style={{
                      bottom: `${Math.min(94, (goalMinutes / weeklyTotals.maxMins) * 100)}%`,
                    }}
                  >
                    <span className="-mt-4 text-[10px] font-medium px-1.5 rounded bg-[var(--bg-card)] text-rose-400">
                      Limit
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-[185px] relative z-10">
                  {weeklyDays.map((day, dayIdx) => {
                    const entries = Object.entries(day.byCategory).filter(([, m]) => m > 0);
                    const dayMins = entries.reduce((sum, [, m]) => sum + m, 0);
                    const totalHeightPct = Math.max(8, (dayMins / weeklyTotals.maxMins) * 100);
                    const exceeded = goalMinutes > 0 && dayMins > goalMinutes;

                    return (
                      <div
                        key={day.label}
                        className="h-full flex flex-col items-center justify-end relative group"
                        onMouseEnter={() => setHoveredDayIdx(dayIdx)}
                        onMouseLeave={() => setHoveredDayIdx(null)}
                      >
                        {hoveredDayIdx === dayIdx && (
                          <div className="screenly-popover-surface absolute -top-11 px-2.5 py-1 rounded-lg text-[10px] font-medium whitespace-nowrap z-20 pointer-events-none shadow-lg">
                            {day.dateLabel}: {formatDurationCompact(dayMins * 60)}
                          </div>
                        )}
                        <div
                          className="w-full max-w-[34px] flex flex-col-reverse gap-[2px] rounded-md overflow-hidden transition-transform duration-150 group-hover:scale-[1.04]"
                          style={{ height: `${Math.min(100, totalHeightPct)}%` }}
                        >
                          {entries.map(([catId, mins]) => {
                            const cat = CATEGORIES.find((c) => c.id === catId);
                            const segPct = (mins / Math.max(dayMins, 1)) * 100;
                            return (
                              <div
                                key={catId}
                                style={{
                                  height: `${segPct}%`,
                                  minHeight: '3px',
                                  backgroundColor: cat?.color ?? '#71717A',
                                  borderRadius: '4px',
                                }}
                              />
                            );
                          })}
                        </div>
                        <div className="mt-2 flex flex-col items-center gap-0.5">
                          <span className="text-[11px] font-medium text-[var(--text-muted)]">
                            {day.label}
                          </span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              exceeded ? 'bg-rose-500' : 'bg-transparent'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </article>

            {/* ROW 1, COL 3: Categories Breakdown Donut */}
            <article className="screenly-card p-5 flex flex-col justify-between min-h-[340px]">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">Categories</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">Category share breakdown</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <SlidingTabs
                    ariaLabel="Categories timeframe"
                    value={donutMode}
                    onChange={setDonutMode}
                    className="inline-flex !p-0.5 !rounded-lg"
                    buttonClassName="px-2 py-0.5 text-[10px] !rounded-md"
                    items={[
                      { id: 'week', label: 'Week' },
                      { id: 'day', label: 'Day' },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => setExpandedCard('categories')}
                    className="screenly-glass-btn w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Expand Categories Breakdown"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-center my-1 relative">
                <svg viewBox="0 0 132 132" className="w-32 h-32 -rotate-90">
                  <circle
                    cx="66"
                    cy="66"
                    r="50"
                    fill="none"
                    stroke="var(--ring-track)"
                    strokeWidth="12"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.id}
                      cx="66"
                      cy="66"
                      r="50"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={`${seg.drawLen} ${seg.circ}`}
                      strokeDashoffset={seg.offset}
                      className="transition-all duration-300"
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                    {formatDurationCompact(categoryBreakdown.totalSec)}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                    {donutMode} total
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 mt-2">
                {categoryBreakdown.rows.slice(0, 5).map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate text-[var(--text-secondary)]">{cat.name}</span>
                    </span>
                    <span className="text-[var(--text-primary)] font-medium shrink-0">
                      {formatDurationCompact(cat.seconds)} · {cat.pct}%
                    </span>
                  </div>
                ))}
              </div>
            </article>

            {/* ROW 2, COL 1: Today's Limit Ring + Interactive Goal Control */}
            <article className="screenly-card p-5 flex flex-col justify-between min-h-[340px]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Today&apos;s Limit
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Daily mindfulness target
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedCard('limit')}
                  className="screenly-glass-btn w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Expand Today's Limit"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-col items-center justify-center my-2 relative">
                <svg viewBox="0 0 132 132" className="w-36 h-36 -rotate-90">
                  <circle
                    cx="66"
                    cy="66"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--ring-track)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="66"
                    cy="66"
                    r={ringRadius}
                    fill="none"
                    stroke={limitColor}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                    style={{
                      transition: 'stroke-dashoffset 220ms cubic-bezier(0.22, 1, 0.36, 1), stroke 200ms ease',
                    }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  <span className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {liveTodayFormatted.main}
                  </span>
                  <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                    +{liveTodayFormatted.sec} live
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {limitSeconds === null
                      ? 'Daily limit disabled'
                      : isOverLimit
                        ? `${formatDurationCompact(Math.abs(remainingSec))} over limit`
                        : `${formatDurationCompact(remainingSec)} left of ${formatDurationCompact(limitSeconds)}`}
                  </span>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor:
                        limitSeconds === null
                          ? 'var(--accent-soft)'
                          : isOverLimit
                            ? 'rgba(244, 63, 94, 0.16)'
                            : 'rgba(16, 185, 129, 0.16)',
                      color: limitColor,
                    }}
                  >
                    {limitSeconds === null ? 'Tracking' : isOverLimit ? 'Over limit' : 'Locked in'}
                  </span>
                </div>

                {/* Live Interactive Goal Adjuster */}
                <div className="screenly-subcard px-3 py-2.5 flex items-center justify-between gap-3">
                  <label
                    htmlFor="demo-goal-slider"
                    className="text-[11px] font-medium text-[var(--text-muted)] shrink-0 tabular-nums min-w-[68px]"
                  >
                    Goal: {goalMinutes === 0 ? 'Off' : formatDurationCompact(goalMinutes * 60)}
                  </label>
                  <input
                    id="demo-goal-slider"
                    type="range"
                    min={0}
                    max={360}
                    step={15}
                    value={goalMinutes}
                    onChange={(e) => setGoalMinutes(Number(e.target.value))}
                    style={{
                      ['--range-pct' as string]: `${(goalMinutes / 360) * 100}%`,
                    }}
                    className="screenly-range-slider cursor-pointer"
                  />
                </div>
              </div>
            </article>

            {/* ROW 2, COL 2: Activity by Hour Heatmap */}
            <article className="screenly-card p-5 flex flex-col justify-between min-h-[340px]">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Activity by Hour
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Mon–Sun · 12 AM – 11 PM
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedCard('heatmap')}
                  className="screenly-glass-btn w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Expand Activity by Hour"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="w-full min-w-0 flex-1 flex flex-col justify-center">
                <div className="space-y-1.5">
                  {SAMPLE_HEATMAP.map((row, dayIdx) => (
                    <div key={WEEKLY_DAY_LABELS[dayIdx]} className="flex items-center gap-2">
                      <span className="w-7 text-[10px] font-medium text-[var(--text-muted)] shrink-0">
                        {WEEKLY_DAY_LABELS[dayIdx]}
                      </span>
                      <div
                        className="grid gap-[2px] sm:gap-[3px] flex-1 min-w-0"
                        style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
                      >
                        {row.map((level, hourIdx) => {
                          const bg =
                            level === 0
                              ? 'var(--heat-0)'
                              : level === 1
                                ? 'var(--heat-1)'
                                : level === 2
                                  ? 'var(--heat-2)'
                                  : level === 3
                                    ? 'var(--heat-3)'
                                    : 'var(--heat-4)';
                          return (
                            <button
                              key={hourIdx}
                              type="button"
                              onMouseEnter={() =>
                                setHoveredHeatCell({ dayIdx, hourIdx, level })
                              }
                              onMouseLeave={() => setHoveredHeatCell(null)}
                              onClick={() =>
                                setHoveredHeatCell({ dayIdx, hourIdx, level })
                              }
                              className="aspect-square w-full rounded-[3px] transition-transform duration-150 hover:scale-110 cursor-pointer"
                              style={{ backgroundColor: bg }}
                              aria-label={`${WEEKLY_DAY_LABELS[dayIdx]} hour ${hourIdx}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] mt-2 pl-9">
                  {HOUR_LABELS_COMPACT.map((lbl) => (
                    <span key={lbl} className="hidden sm:inline">
                      {lbl}
                    </span>
                  ))}
                  <span className="sm:hidden">12 AM</span>
                  <span className="sm:hidden">12 PM</span>
                  <span className="sm:hidden">11 PM</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 mt-2 border-t border-[var(--border-hairline)] text-[11px]">
                <span className="text-[var(--text-secondary)] truncate">
                  {hoveredHeatCell ? (
                    `${WEEKLY_DAY_LABELS[hoveredHeatCell.dayIdx]} ${
                      hoveredHeatCell.hourIdx === 0
                        ? '12 AM'
                        : hoveredHeatCell.hourIdx < 12
                          ? `${hoveredHeatCell.hourIdx} AM`
                          : hoveredHeatCell.hourIdx === 12
                            ? '12 PM'
                            : `${hoveredHeatCell.hourIdx - 12} PM`
                    } · ${hoveredHeatCell.level * 14}m active`
                  ) : (
                    <>
                      <span className="hidden min-[360px]:inline">Hover or tap any hour square</span>
                      <span className="min-[360px]:hidden">Tap any hour cell</span>
                    </>
                  )}
                </span>
                <div className="flex items-center gap-1 shrink-0 text-[10px] text-[var(--text-muted)]">
                  <span>Less</span>
                  {[0, 1, 2, 3, 4].map((lv) => (
                    <span
                      key={lv}
                      className="w-2.5 h-2.5 rounded-[2px]"
                      style={{ backgroundColor: `var(--heat-${lv})` }}
                    />
                  ))}
                  <span>More</span>
                </div>
              </div>
            </article>

            {/* ROW 2, COL 3: Most Used Sites with Portal Category Editing */}
            <article className="screenly-card p-5 flex flex-col justify-between min-h-[340px] overflow-hidden">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Most Used Sites
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Tap any category pill to re-tag live
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedCard('sites')}
                  className="screenly-glass-btn w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Expand Most Used Sites"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 rounded-2xl overflow-hidden">
                <div className="h-full overflow-y-auto screenly-scroll space-y-2.5 max-h-[260px]">
                {liveSites.map((site, idx) => {
                  const cat = CATEGORIES.find((c) => c.id === site.categoryId) ?? CATEGORIES[10];
                  const maxSec = liveSites[0].seconds || 1;
                  const barPct = Math.max(6, Math.round((site.seconds / maxSec) * 100));

                  return (
                    <div
                      key={site.domain}
                      className="screenly-subcard p-2.5 space-y-1.5"
                    >
                      {/* Row 1: Icon + Domain + Live indicator + Time */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[11px] font-bold shrink-0"
                            style={{
                              backgroundColor: `${cat.color}22`,
                              color: cat.color,
                            }}
                          >
                            {site.domain[0].toUpperCase()}
                          </span>
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {site.domain}
                          </span>
                          {idx === 0 && !trackingPaused && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"
                              title="Active live tab"
                            />
                          )}
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                          {formatDurationCompact(site.seconds)}
                        </span>
                      </div>

                      {/* Row 2: Visits + Inline Portal Category Pill */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                          {site.visits} Times Opened
                        </span>
                        <PortalCategoryMenu
                          categories={CATEGORIES}
                          selectedId={site.categoryId}
                          onSelect={(catId) => handleRecategorize(site.domain, catId)}
                          compact
                        />
                      </div>

                      {/* Proportional progress bar */}
                      <div
                        className="h-1.5 w-full rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--track-bg)' }}
                      >
                        <div
                          className="h-full rounded-full transition-[width] duration-300 ease-out"
                          style={{ width: `${barPct}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            </article>
          </div>
        </div>
      )}

      {/* TAB 2: COMPACT TOOLBAR POPUP SIMULATOR */}
      {activeTab === 'popup' && (
        <div className="flex flex-col items-center justify-center py-4">
          <div className="screenly-card w-full max-w-[440px] !rounded-[22px] p-4 space-y-3">
            {/* Popup Header — Clean Centered Brand + Status + Refresh */}
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <WebsiteLogo size="sm" status={logoStatus} />
                <span className="screenly-wordmark text-[17px] leading-none font-bold text-[var(--text-primary)] whitespace-nowrap">
                  Screenly
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                    trackingPaused
                      ? 'bg-zinc-500/15 border-zinc-500/30 text-[var(--text-muted)]'
                      : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      trackingPaused ? 'bg-zinc-400' : 'bg-emerald-400'
                    }`}
                  />
                  {trackingPaused ? 'Paused' : 'Active Tracking'}
                </span>
                <button
                  type="button"
                  onClick={handleManualSync}
                  className="screenly-glass-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                  aria-label="Sync Popup"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncSpinning ? 'screenly-spin-once' : ''}`} />
                </button>
              </div>
            </div>

            {/* Hero Today Ring + Metric */}
            <div className="screenly-subcard p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Today&apos;s Screen Time
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                    {liveTodayFormatted.main}
                  </span>
                  <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
                    {liveTodayFormatted.sec}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                  {limitSeconds === null
                    ? 'Goal: Disabled'
                    : isOverLimit
                      ? `${formatDurationCompact(Math.abs(remainingSec))} over ${formatDurationCompact(limitSeconds)}`
                      : `${formatDurationCompact(remainingSec)} left of ${formatDurationCompact(limitSeconds)}`}
                </div>
              </div>

              <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
                  <circle cx="32" cy="32" r="25" fill="none" stroke="var(--ring-track)" strokeWidth="6" />
                  <circle
                    cx="32"
                    cy="32"
                    r="25"
                    fill="none"
                    stroke={limitColor}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 25}
                    strokeDashoffset={
                      limitSeconds === null
                        ? 2 * Math.PI * 25 * 0.72
                        : 2 * Math.PI * 25 * (1 - limitPct / 100)
                    }
                  />
                </svg>
                <span className="absolute text-[11px] font-bold tabular-nums text-[var(--text-primary)]">
                  {limitSeconds === null ? 'On' : `${limitPct}%`}
                </span>
              </div>
            </div>

            {/* Top 5 Sites */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <span>Most Used Today</span>
                <span>5 items</span>
              </div>
              {liveSites.slice(0, 5).map((site) => {
                const cat = CATEGORIES.find((c) => c.id === site.categoryId) ?? CATEGORIES[10];
                const barPct = Math.max(8, Math.round((site.seconds / liveSites[0].seconds) * 100));
                return (
                  <div key={site.domain} className="screenly-subcard px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-5 h-5 rounded-md inline-flex items-center justify-center text-[10px] font-bold shrink-0"
                          style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                        >
                          {site.domain[0].toUpperCase()}
                        </span>
                        <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {site.domain}
                        </span>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                        {formatDurationCompact(site.seconds)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                        {site.visits} Times Opened
                      </span>
                      <PortalCategoryMenu
                        categories={CATEGORIES}
                        selectedId={site.categoryId}
                        onSelect={(catId) => handleRecategorize(site.domain, catId)}
                        compact
                      />
                    </div>
                    <div
                      className="h-1 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--track-bg)' }}
                    >
                      <div
                        className="h-full rounded-full transition-[width] duration-300 ease-out"
                        style={{ width: `${barPct}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Controls */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleToggleFocus}
                className={`screenly-glass-btn py-2 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer ${
                  focusActive ? 'border-purple-500/50 text-purple-400' : ''
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                <span>{focusActive ? 'Stop Focus' : 'Focus (25m)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setTrackingPaused((p) => !p)}
                className="screenly-glass-btn py-2 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                {trackingPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{trackingPaused ? 'Resume Tracking' : 'Pause Tracking'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="screenly-primary-btn w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              View Detailed Report →
            </button>

            <div className="text-center text-[10px] text-[var(--text-muted)]">
              Made With ❤️ By Priyanshu Ghosh
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MINDFUL GUARDRAILS & FOCUS SANDBOX */}
      {activeTab === 'guardrails' && (
        <div className="screenly-card p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-[var(--text-primary)]">
                Closed Shadow DOM Mindful Interruption Preview
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Zero harsh blockers—Screenly guides attention with a 5-second breathing pause before
                allowing an intentional +5 min extension.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => triggerOverlayPreview('focus')}
                className="screenly-glass-btn px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
              >
                Simulate Focus Block
              </button>
              <button
                type="button"
                onClick={() => triggerOverlayPreview('limit')}
                className="screenly-glass-btn px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
              >
                Simulate Daily Limit
              </button>
              <button
                type="button"
                onClick={() => setBreakToastOpen(true)}
                className="screenly-glass-btn px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>Trigger Break Toast</span>
              </button>
            </div>
          </div>

          {/* Simulated Webpage Frame */}
          <div className="relative rounded-2xl border border-[var(--border-hairline-strong)] overflow-hidden min-h-[380px] bg-[#070709] flex items-center justify-center p-4">
            {/* Background blurred mock browser page */}
            <div className="w-full max-w-xl text-center space-y-2 opacity-30 select-none pointer-events-none">
              <div className="text-xs uppercase tracking-widest text-zinc-400">
                youtube.com · Mock Active Webpage
              </div>
              <div className="h-44 rounded-2xl bg-zinc-800/80 border border-white/10 flex items-center justify-center text-zinc-400 text-sm">
                Distracting Video Feed Behind Calm Overlay
              </div>
            </div>

            {/* Active Mindful Overlay */}
            {overlayOpen ? (
              <div className="absolute inset-0 bg-black/82 backdrop-blur-md flex items-center justify-center p-4 z-10">
                <div className="w-full max-w-md rounded-2xl bg-[#121214] border border-white/15 p-6 text-center shadow-2xl space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-semibold text-zinc-300">
                    <span className="w-2 h-2 rounded-full bg-purple-400" />
                    {overlayReason === 'focus' ? 'Focus Mode Active' : 'Daily Site Limit Reached'}
                  </div>

                  {/* Animated Breathing Ring */}
                  <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
                    <div
                      className="absolute inset-0 rounded-full border-2 border-[var(--accent-color)]/50 screenly-breathe-ring"
                      style={{ backgroundColor: 'var(--accent-soft)' }}
                    />
                    <span className="relative text-xl font-bold tabular-nums text-white">
                      {breathCountdown > 0 ? `${breathCountdown}s` : 'Ready'}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-lg font-bold text-white">
                      Take a calm breath on youtube.com
                    </h4>
                    <p className="text-xs text-zinc-400 mt-1">
                      {breathCountdown > 0
                        ? `Mindful breathing pause unlocking options in ${breathCountdown}s...`
                        : 'Choose intentionally whether to return to work or take 5 extra minutes.'}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <button
                      type="button"
                      disabled={breathCountdown > 0}
                      onClick={() => {
                        setOverlayOpen(false);
                        setOverrideNotice('+5 min mindful override granted (simulation)');
                      }}
                      className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                        breathCountdown > 0
                          ? 'border-white/10 text-zinc-500 bg-white/5 cursor-not-allowed'
                          : 'border-white/20 text-white bg-white/10 hover:bg-white/15 cursor-pointer'
                      }`}
                    >
                      {breathCountdown > 0
                        ? `Wait ${breathCountdown}s for +5 min`
                        : '+5 min Override'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOverlayOpen(false);
                        setOverrideNotice('Returned mindfully to deep work');
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer"
                    >
                      Close &amp; Stay Focused
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10 p-4 text-center">
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-semibold">
                  {overrideNotice ?? 'Overlay Dismissed'}
                </span>
                <button
                  type="button"
                  onClick={() => triggerOverlayPreview('focus')}
                  className="screenly-primary-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Open Overlay Again
                </button>
              </div>
            )}

            {/* Corner Break Reminder Toast */}
            {breakToastOpen && (
              <div className="absolute bottom-4 right-4 z-20 w-[calc(100%-32px)] max-w-[300px] rounded-2xl bg-[#161619]/95 border border-white/15 p-3.5 shadow-xl text-left">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Coffee className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="text-xs font-semibold text-white">Time for a screen break</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBreakToastOpen(false)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                    aria-label="Close Break Toast"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  45m continuous browsing detected. Look 20ft away for 20 seconds.
                </p>
                <div className="flex gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={() => setBreakToastOpen(false)}
                    className="px-2.5 py-1 rounded-lg bg-white text-black text-[11px] font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakToastOpen(false)}
                    className="px-2.5 py-1 rounded-lg bg-white/10 text-zinc-200 text-[11px] font-medium cursor-pointer"
                  >
                    Snooze 15m
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expanded Card Zoom Modal (portaled outside ScrollReveal transform) */}
      {expandedCard &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/78 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
            onClick={() => setExpandedCard(null)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="screenly-modal-surface screenly-modal-zoom w-full max-w-2xl mx-auto rounded-3xl overflow-hidden flex flex-col max-h-[88vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-[var(--border-hairline)] shrink-0">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-color)]">
                    Expanded Detail View
                  </span>
                  <h4 className="text-lg font-bold text-[var(--text-primary)] capitalize">
                    {expandedCard === 'limit'
                      ? "Today's Limit & Goals"
                      : expandedCard === 'heatmap'
                        ? '24-Hour Weekly Heatmap'
                        : expandedCard === 'sites'
                          ? 'All Tracked Domains'
                          : `${expandedCard} Insights`}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedCard(null)}
                  className="screenly-glass-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                  aria-label="Close Expanded View"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 flex-1 overflow-y-auto screenly-scroll overscroll-contain">

                <div className="space-y-4 text-sm text-[var(--text-secondary)]">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="screenly-subcard p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Today Live</div>
                      <div className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                        {formatDurationCompact(todayTotalSec)}
                      </div>
                    </div>
                    <div className="screenly-subcard p-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Productivity Score</div>
                      <div className="text-base font-bold tabular-nums text-emerald-400">
                        {categoryBreakdown.prodScore}%
                      </div>
                    </div>
                    <div className="screenly-subcard p-3 col-span-2 sm:col-span-1">
                      <div className="text-[11px] text-[var(--text-muted)]">Weekly Total</div>
                      <div className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                        {formatDurationCompact(weeklyTotals.sumMins * 60)}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {liveSites.map((s) => {
                      const cat = CATEGORIES.find((c) => c.id === s.categoryId) ?? CATEGORIES[10];
                      return (
                        <div
                          key={s.domain}
                          className="screenly-subcard px-3.5 py-2.5 flex flex-nowrap items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span className="font-semibold text-[var(--text-primary)] truncate">
                              {s.domain}
                            </span>
                            <span className="text-xs text-[var(--text-muted)] hidden sm:inline truncate">
                              · {s.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
                            <span className="text-xs text-[var(--text-muted)] tabular-nums">
                              {s.visits} visits
                            </span>
                            <span className="text-xs font-bold tabular-nums text-[var(--text-primary)]">
                              {formatDurationCompact(s.seconds)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
      </ScrollReveal>
    </section>
  );
};
