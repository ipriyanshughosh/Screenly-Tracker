import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  EyeOff,
  Flame,
  Gauge,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { CategoryPill } from '../../components/CategoryPill';
import { getLimitStatusInfo, ProgressRing } from '../../components/ProgressRing';
import { SegmentedControl } from '../../components/SegmentedControl';
import { SiteIcon } from '../../components/SiteIcon';
import { buildCategoryBreakdown, computeDonutSlices, type DashboardAnalytics } from '../../shared/analytics';
import { isDomainIgnored, resolveDomainCategory } from '../../shared/categorization';
import { formatDuration, formatHourLabel, getRangeDateKeys, toDateKey } from '../../shared/time';
import { useModalFocusTrap } from '../../shared/useModalFocusTrap';
import type {
  CategoryValence,
  DailyRecord,
  DateRangeMode,
  DomainMeta,
  TrackerSettings,
} from '../../shared/types';
import { ActivityHeatmap } from './ActivityHeatmap';
import { StackedActivityChart } from './StackedActivityChart';

export type ExpandedCardId =
  | 'summary'
  | 'limit'
  | 'activity'
  | 'heatmap'
  | 'categories'
  | 'sites';

interface ExpandedCardModalProps {
  cardId: ExpandedCardId | null;
  mode: DateRangeMode;
  anchorKey: string;
  rangeLabel: { primary: string; secondary: string };
  analytics: DashboardAnalytics;
  recordsMap: Record<string, DailyRecord>;
  domainMeta?: Record<string, DomainMeta>;
  todayUsedSeconds: number;
  todayRecord: DailyRecord;
  settings: TrackerSettings;
  activeDomain?: string | null;
  onClose: () => void;
  onRecategorizeDomain: (domain: string, categoryId: string) => void;
  onSetSiteLimit: (domain: string, limitSeconds: number | null) => Promise<void>;
  onToggleIgnoreDomain?: (domain: string) => Promise<void>;
  onOpenLimitsSettings: () => void;
}

const TITLES: Record<ExpandedCardId, { title: string; subtitle: string }> = {
  summary: {
    title: 'Summary & Smart Highlights',
    subtitle: 'Comprehensive period metrics and behavioral insights',
  },
  limit: {
    title: "Today's Limits & Pacing",
    subtitle: 'Global daily allowance plus active category and per-site limits',
  },
  activity: {
    title: 'Activity Breakdown',
    subtitle: 'Stacked screen time across categories with average and daily limit lines',
  },
  heatmap: {
    title: 'Activity by Hour Heatmap',
    subtitle: 'Day-of-week and hourly intensity breakdown with peak windows',
  },
  categories: {
    title: 'Categories Breakdown',
    subtitle: 'Interactive time distribution and top contributors per category',
  },
  sites: {
    title: 'Most Used Sites & Limits',
    subtitle: 'Search domains, recategorize inline, and manage per-site daily limits',
  },
};

export const ExpandedCardModal: React.FC<ExpandedCardModalProps> = ({
  cardId,
  mode,
  anchorKey,
  rangeLabel,
  analytics,
  recordsMap,
  domainMeta = {},
  todayUsedSeconds,
  todayRecord,
  settings,
  activeDomain = null,
  onClose,
  onRecategorizeDomain,
  onSetSiteLimit,
  onToggleIgnoreDomain,
  onOpenLimitsSettings,
}) => {
  const [siteSearch, setSiteSearch] = useState('');
  const [valenceFilter, setValenceFilter] = useState<'all' | CategoryValence>('all');
  const [editingLimitDomain, setEditingLimitDomain] = useState<string | null>(null);
  const [limitMinutesInput, setLimitMinutesInput] = useState<string>('30');
  const [catScope, setCatScope] = useState<'period' | 'day'>(() => {
    try {
      return localStorage.getItem('screenly_category_scope') === 'day' ? 'day' : 'period';
    } catch {
      return 'period';
    }
  });
  const handleCatScopeChange = (next: 'period' | 'day') => {
    setCatScope(next);
    try {
      localStorage.setItem('screenly_category_scope', next);
    } catch {
      // Ignore storage failures
    }
  };
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useModalFocusTrap(Boolean(cardId), modalRef, onClose);

  useEffect(() => {
    setSiteSearch('');
    setValenceFilter('all');
    setEditingLimitDomain(null);
    setHoveredCatId(null);
  }, [cardId]);

  const catBreakdown = useMemo(() => {
    const effectiveScope = mode === 'day' ? 'day' : catScope;
    const keys =
      effectiveScope === 'day'
        ? [mode === 'day' ? anchorKey : toDateKey(new Date())]
        : getRangeDateKeys(mode === 'day' ? 'week' : mode, anchorKey);
    return buildCategoryBreakdown(keys, recordsMap, settings, domainMeta);
  }, [catScope, mode, anchorKey, recordsMap, domainMeta, settings]);

  const peakHourSlots = useMemo(() => {
    const flat = analytics.heatmapMatrix
      .flat()
      .filter((c) => c.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 6);
    return flat;
  }, [analytics.heatmapMatrix]);

  const filteredSites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    return analytics.siteList.filter((s) => {
      if (valenceFilter !== 'all' && (s.category.valence ?? 'neutral') !== valenceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.displayLabel.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q) ||
        s.category.name.toLowerCase().includes(q)
      );
    });
  }, [analytics.siteList, siteSearch, valenceFilter]);

  if (!cardId || typeof document === 'undefined') return null;

  const meta = TITLES[cardId];
  const periodWord = mode === 'day' ? 'yesterday' : mode === 'week' ? 'last week' : 'last month';
  const delta = analytics.deltaPercent;
  const limitStatus = getLimitStatusInfo(
    todayUsedSeconds,
    settings.globalDailyLimitSeconds,
    settings.trackingPaused,
  );

  // All sub-limits for Expanded Limit view
  const allCategoryLimits = settings.categories
    .filter((c) => c.dailyLimitSeconds && c.dailyLimitSeconds > 0)
    .map((cat) => {
      let used = 0;
      for (const [dom, secs] of Object.entries(todayRecord.domains)) {
        if (resolveDomainCategory(dom, settings, domainMeta[dom]?.lastTitle).id === cat.id) used += secs;
      }
      return {
        id: `cat:${cat.id}`,
        label: cat.name,
        kind: 'Category',
        color: cat.color,
        used,
        limit: cat.dailyLimitSeconds!,
      };
    });

  const allSiteLimits = Object.values(settings.domainRules)
    .filter((r) => r.dailyLimitSeconds && r.dailyLimitSeconds > 0)
    .map((rule) => ({
      id: `site:${rule.domain}`,
      label: rule.domain,
      kind: 'Site',
      color: resolveDomainCategory(rule.domain, settings, domainMeta[rule.domain]?.lastTitle).color,
      used: todayRecord.domains[rule.domain] ?? 0,
      limit: rule.dailyLimitSeconds!,
    }));

  const combinedSubLimits = [...allCategoryLimits, ...allSiteLimits];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 sm:p-6"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="screenly-modal-zoom screenly-modal-surface w-full max-w-4xl max-h-[88vh] rounded-[22px] flex flex-col overflow-hidden outline-none"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-white">{meta.title}</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/[0.05] border border-white/[0.08] text-zinc-400">
                {rangeLabel.primary} · {rangeLabel.secondary}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expanded view"
            className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-300 hover:text-white active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="screenly-scroll overscroll-contain flex-1 overflow-y-auto p-6 pr-4">
          {cardId === 'summary' && (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    {mode === 'day' ? 'Day Total' : 'Daily Average'}
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-1.5">
                    {formatDuration(analytics.dailyAverageSeconds)}
                  </div>
                  {delta !== null && (
                    <div
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold mt-1.5 ${
                        delta < 0 ? 'text-emerald-400' : delta > 0 ? 'text-rose-400' : 'text-zinc-400'
                      }`}
                    >
                      {delta < 0 ? (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      ) : delta > 0 ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : null}
                      {Math.abs(delta)}% vs {periodWord}
                    </div>
                  )}
                </div>

                <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Total Period Time
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-1.5">
                    {formatDuration(analytics.totalSeconds)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1.5 tabular-nums">
                    {analytics.activeDaysCount} active {analytics.activeDaysCount === 1 ? 'day' : 'days'}
                  </div>
                </div>

                <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Busiest Day
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-1.5">
                    {analytics.busiestDay ? analytics.busiestDay.label : '—'}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1.5 tabular-nums">
                    {analytics.busiestDay ? formatDuration(analytics.busiestDay.seconds) : 'No data'}
                  </div>
                </div>

                <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-4">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Most Used Site
                  </div>
                  <div className="text-lg font-bold text-white truncate mt-2">
                    {analytics.mostUsedSite?.displayLabel ?? '—'}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1.5 tabular-nums">
                    {analytics.mostUsedSite
                      ? `${formatDuration(analytics.mostUsedSite.seconds)} (${analytics.mostUsedSite.percentageOfTotal}%)`
                      : 'No data'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                      Productivity Score
                    </div>
                    <div className="text-lg font-bold text-white tabular-nums mt-1">
                      {analytics.productivity.score !== null
                        ? `${analytics.productivity.score}% Productive`
                        : 'Neutral'}
                    </div>
                    <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5 truncate">
                      {formatDuration(analytics.productivity.productiveSeconds)} work ·{' '}
                      {formatDuration(analytics.productivity.distractingSeconds)} off-task
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                    <Gauge className="w-4 h-4 text-emerald-500" />
                  </div>
                </div>
                <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                      Daily Goal Streak
                    </div>
                    <div className="text-lg font-bold text-white tabular-nums mt-1">
                      {analytics.streak.currentStreakDays}d current · {analytics.streak.longestStreakDays}d best
                    </div>
                    <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5 truncate">
                      Consecutive within-limit days
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4 text-amber-500" />
                  </div>
                </div>
                <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                      Tab Context Switches
                    </div>
                    <div className="text-lg font-bold text-white tabular-nums mt-1">
                      {analytics.tabSwitchesTotal} switches
                    </div>
                    <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5 truncate">
                      Focus transitions tracked
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4 text-blue-500" />
                  </div>
                </div>
              </div>

              <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3.5">
                  <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-color)' }} />
                  <span>Smart Highlights</span>
                </div>
                <div className="flex flex-col gap-3">
                  {analytics.highlights.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center gap-3 bg-white/[0.03] border border-white/[0.06] rounded-xl px-4 py-3 text-sm text-zinc-200"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          h.tone === 'positive'
                            ? 'bg-emerald-400'
                            : h.tone === 'warning'
                              ? 'bg-rose-400'
                              : h.tone === 'info'
                                ? 'bg-blue-400'
                                : 'bg-zinc-400'
                        }`}
                      />
                      <span>{h.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {cardId === 'limit' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-5 flex flex-col items-center justify-center bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-6 gap-4">
                <ProgressRing
                  usedSeconds={todayUsedSeconds}
                  limitSeconds={settings.globalDailyLimitSeconds}
                  paused={settings.trackingPaused}
                  size={196}
                  strokeWidth={14}
                />
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
                  style={{
                    color: limitStatus.color,
                    backgroundColor: limitStatus.bg,
                    borderColor: limitStatus.border,
                  }}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: limitStatus.color }} />
                  {limitStatus.label}
                </span>
                <p className="text-xs text-zinc-400 text-center tabular-nums">
                  {settings.globalDailyLimitSeconds
                    ? `${formatDuration(todayUsedSeconds)} used of ${formatDuration(settings.globalDailyLimitSeconds)} daily goal`
                    : `${formatDuration(todayUsedSeconds)} tracked today (no daily limit set)`}
                </p>
              </div>

              <div className="md:col-span-7 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Active Category &amp; Site Limits ({combinedSubLimits.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenLimitsSettings();
                    }}
                    className="screenly-glass-btn px-3 py-1.5 rounded-xl text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Configure Limits
                  </button>
                </div>

                {combinedSubLimits.length === 0 ? (
                  <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-6 text-center text-xs text-zinc-500">
                    No category or per-site limits configured yet. Click Configure Limits to set custom allowances.
                  </div>
                ) : (
                  <div className="screenly-scroll flex flex-col gap-2.5 max-h-[340px] overflow-y-auto pr-2">
                    {combinedSubLimits.map((item) => {
                      const ratio = Math.min(1, Math.max(0.02, item.used / item.limit));
                      const over = item.used >= item.limit;
                      return (
                        <div
                          key={item.id}
                          className="bg-[#0B0B0D] border border-white/[0.08] rounded-xl p-3.5 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-2 font-medium text-zinc-100">
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: item.color }}
                              />
                              {item.label}
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] text-zinc-400">
                                {item.kind}
                              </span>
                            </span>
                            <span className={`tabular-nums ${over ? 'text-rose-400 font-semibold' : 'text-zinc-300'}`}>
                              {formatDuration(item.used)} / {formatDuration(item.limit)}
                            </span>
                          </div>
                          <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                            <div
                              className="h-full w-full rounded-full"
                              style={{
                                backgroundColor: over ? '#EF4444' : item.color,
                                transformOrigin: 'left',
                                transform: `scaleX(${ratio})`,
                                transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {cardId === 'activity' && (
            <div className="flex flex-col gap-5">
              <StackedActivityChart
                bars={analytics.stackedBars}
                averageSeconds={analytics.dailyAverageSeconds}
                limitSeconds={settings.globalDailyLimitSeconds}
                mode={mode}
                expanded
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {analytics.stackedBars
                  .filter((b) => b.totalSeconds > 0 || mode === 'week')
                  .slice(0, 14)
                  .map((bar) => (
                    <div
                      key={bar.key}
                      className="bg-[#0B0B0D] border border-white/[0.08] rounded-xl p-2.5 text-center"
                    >
                      <div className="text-[10px] text-zinc-500">{bar.subLabel ?? bar.label}</div>
                      <div
                        className={`text-xs font-semibold tabular-nums mt-1 ${
                          bar.exceedsLimit ? 'text-rose-400' : 'text-white'
                        }`}
                      >
                        {formatDuration(bar.totalSeconds)}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {cardId === 'heatmap' && (
            <div className="flex flex-col gap-5">
              <ActivityHeatmap matrix={analytics.heatmapMatrix} expanded />
              <div className="bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <span>Top Peak Activity Windows</span>
                </div>
                {peakHourSlots.length === 0 ? (
                  <p className="text-xs text-zinc-500">No hourly activity recorded yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {peakHourSlots.map((slot) => (
                      <div
                        key={`${slot.weekdayIndex}-${slot.hour}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-100">
                            {slot.weekdayLabel} · {formatHourLabel(slot.hour)}
                          </div>
                          {slot.topDomain && (
                            <div className="text-[10px] text-zinc-400 truncate">Top: {slot.topDomain}</div>
                          )}
                        </div>
                        <span className="font-semibold text-blue-400 tabular-nums shrink-0">
                          {formatDuration(slot.seconds)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {cardId === 'categories' && (
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400">
                  Hover any slice or row to inspect detailed category totals
                </span>
                {mode !== 'day' ? (
                  <SegmentedControl
                    size="sm"
                    value={catScope}
                    onChange={handleCatScopeChange}
                    options={[
                      { value: 'period', label: mode === 'month' ? 'Month' : 'Week' },
                      { value: 'day', label: 'Day' },
                    ]}
                  />
                ) : (
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/[0.05] border border-white/[0.08] text-zinc-300">
                    Day
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                <div className="md:col-span-5 flex items-center justify-center bg-[#0B0B0D] border border-white/[0.08] rounded-2xl p-6">
                  {(() => {
                    const size = 216;
                    const center = size / 2;
                    const outerRadius = 99;
                    const innerRadius = 78;
                    const midRadius = (outerRadius + innerRadius) / 2;
                    const trackWidth = outerRadius - innerRadius;
                    const hovered = hoveredCatId
                      ? catBreakdown.items.find((i) => i.category.id === hoveredCatId)
                      : null;
                    const slices = computeDonutSlices(
                      catBreakdown.items,
                      catBreakdown.totalSeconds,
                      center,
                      center,
                      innerRadius,
                      outerRadius,
                      1.6,
                      2.5,
                    );
                    return (
                      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
                        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
                          <circle cx={center} cy={center} r={midRadius} fill="none" stroke="var(--ring-track)" strokeWidth={trackWidth} />
                          {slices.map((slice) => {
                            const active = hoveredCatId === slice.category.id;
                            return (
                              <path
                                key={slice.category.id}
                                d={slice.path}
                                fill={slice.category.color}
                                fillRule={slice.isFullCircle ? 'evenodd' : undefined}
                                onMouseEnter={() => setHoveredCatId(slice.category.id)}
                                onMouseLeave={() => setHoveredCatId(null)}
                                className="cursor-pointer"
                                style={{
                                  transformOrigin: `${center}px ${center}px`,
                                  transform: active ? 'scale(1.03)' : 'scale(1)',
                                  opacity: hoveredCatId && !active ? 0.32 : 1,
                                  transition: 'opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                                }}
                              />
                            );
                          })}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 pointer-events-none">
                          <span className="text-[11px] uppercase tracking-wider text-zinc-500">
                            {hovered ? hovered.category.name : 'Total'}
                          </span>
                          <span className="text-2xl font-bold text-white tabular-nums mt-0.5">
                            {formatDuration(hovered ? hovered.seconds : catBreakdown.totalSeconds)}
                          </span>
                          {hovered && (
                            <span className="text-xs font-semibold mt-0.5" style={{ color: hovered.category.color }}>
                              {hovered.percentage}%
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="md:col-span-7 flex flex-col gap-2.5">
                  {catBreakdown.items.length === 0 ? (
                    <div className="text-xs text-zinc-500 text-center py-8">No category activity in this view.</div>
                  ) : (
                    catBreakdown.items.map((item) => (
                      <div
                        key={item.category.id}
                        onMouseEnter={() => setHoveredCatId(item.category.id)}
                        onMouseLeave={() => setHoveredCatId(null)}
                        className="bg-[#0B0B0D] border border-white/[0.08] rounded-xl px-4 py-3 flex items-center justify-between gap-3 hover:border-white/[0.16] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: item.category.color }} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{item.category.name}</div>
                            {item.category.dailyLimitSeconds && (
                              <div className="text-[10px] text-zinc-400">
                                Limit: {formatDuration(item.category.dailyLimitSeconds)}/day
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums text-xs shrink-0">
                          <span className="font-semibold text-white">{formatDuration(item.seconds)}</span>
                          <span className="text-zinc-400 w-9 text-right">{item.percentage}%</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {cardId === 'sites' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={siteSearch}
                    onChange={(e) => setSiteSearch(e.target.value)}
                    placeholder="Search domains, titles, or categories..."
                    className="w-full bg-[#0A0A0C] border border-white/[0.1] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white/25"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'productive', label: 'Productive' },
                      { id: 'neutral', label: 'Neutral' },
                      { id: 'distracting', label: 'Distracting' },
                    ] as const
                  ).map((f) => {
                    const active = valenceFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setValenceFilter(f.id)}
                        style={
                          active
                            ? {
                                borderColor: 'var(--accent-color)',
                                backgroundColor: 'var(--accent-soft)',
                              }
                            : { borderColor: 'var(--border-hairline)' }
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                          active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                  <span className="text-xs text-zinc-400 tabular-nums ml-1">
                    {filteredSites.length}/{analytics.siteList.length}
                  </span>
                </div>
              </div>

              {filteredSites.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500">No matching domains found.</div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {filteredSites.map((site) => {
                    const ratio = Math.max(0.03, Math.min(1, site.percentageOfMax / 100));
                    const isActive = activeDomain === site.domain;
                    const isEditingLimit = editingLimitDomain === site.domain;
                    return (
                      <div
                        key={site.key}
                        className="bg-[#0B0B0D] border border-white/[0.08] rounded-xl p-3.5 flex flex-col gap-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <SiteIcon
                              domain={site.domain}
                              favIconDataUri={site.favIconDataUri}
                              accentColor={site.category.color}
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-white truncate block">
                                {site.displayLabel}
                              </span>
                              <span className="text-[10px] text-zinc-400 truncate block tabular-nums">
                                {site.subLabel ? `${site.subLabel} · ` : ''}
                                {site.visits} {site.visits === 1 ? 'visit' : 'visits'} · avg{' '}
                                {formatDuration(site.avgSessionSeconds)}
                              </span>
                            </div>
                            {isActive && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-emerald-500/15 text-emerald-400">
                                Live
                              </span>
                            )}
                            {site.dailyLimitSeconds ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/12 border border-amber-500/30 text-amber-300 tabular-nums">
                                Limit: {formatDuration(site.dailyLimitSeconds)}/day
                              </span>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <CategoryPill
                              category={site.category}
                              categories={settings.categories}
                              editable
                              onSelectCategory={(catId) => onRecategorizeDomain(site.domain, catId)}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingLimit) {
                                  setEditingLimitDomain(null);
                                } else {
                                  setEditingLimitDomain(site.domain);
                                  setLimitMinutesInput(
                                    site.dailyLimitSeconds
                                      ? String(Math.round(site.dailyLimitSeconds / 60))
                                      : '30',
                                  );
                                }
                              }}
                              className="screenly-glass-btn px-2.5 py-1 rounded-lg text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer"
                            >
                              {site.dailyLimitSeconds ? 'Edit Limit' : 'Set Limit'}
                            </button>
                            {onToggleIgnoreDomain && (
                              <button
                                type="button"
                                onClick={() => void onToggleIgnoreDomain(site.domain)}
                                title={
                                  isDomainIgnored(site.domain, settings.ignoreDomains)
                                    ? 'Remove from Ignore List'
                                    : 'Exclude domain from future tracking'
                                }
                                aria-label={
                                  isDomainIgnored(site.domain, settings.ignoreDomains)
                                    ? `Unignore ${site.domain}`
                                    : `Ignore ${site.domain}`
                                }
                                className={`screenly-glass-btn px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                                  isDomainIgnored(site.domain, settings.ignoreDomains)
                                    ? '!bg-amber-500/15 !border-amber-500/40 text-amber-300'
                                    : 'text-zinc-400 hover:text-rose-400'
                                }`}
                              >
                                <EyeOff className="w-3 h-3" />
                                <span className="hidden sm:inline">
                                  {isDomainIgnored(site.domain, settings.ignoreDomains)
                                    ? 'Ignored'
                                    : 'Ignore'}
                                </span>
                              </button>
                            )}
                            <span className="text-xs font-semibold text-white tabular-nums w-14 text-right">
                              {formatDuration(site.seconds)}
                            </span>
                          </div>
                        </div>

                        {isEditingLimit && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/[0.06]">
                            <span className="text-[11px] text-zinc-400">Daily limit (minutes):</span>
                            <input
                              type="number"
                              min={1}
                              max={720}
                              value={limitMinutesInput}
                              onChange={(e) => setLimitMinutesInput(e.target.value)}
                              className="w-20 bg-[#141416] border border-white/[0.12] rounded-lg px-2 py-1 text-xs text-white tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const mins = Number(limitMinutesInput);
                                await onSetSiteLimit(site.domain, mins > 0 ? mins * 60 : null);
                                setEditingLimitDomain(null);
                              }}
                              className="screenly-primary-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                            {site.dailyLimitSeconds ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onSetSiteLimit(site.domain, null);
                                  setEditingLimitDomain(null);
                                }}
                                className="px-2.5 py-1 rounded-lg text-[11px] text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              >
                                Remove Limit
                              </button>
                            ) : null}
                          </div>
                        )}

                        <div className="h-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden">
                          <div
                            className="h-full w-full rounded-full"
                            style={{
                              backgroundColor: site.category.color,
                              transformOrigin: 'left',
                              transform: `scaleX(${ratio})`,
                              transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
