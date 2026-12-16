import React from 'react';
import { ArrowDownRight, ArrowUpRight, Flame, Sparkles } from 'lucide-react';
import { ExpandButton } from '../../components/ExpandButton';
import type { DashboardAnalytics } from '../../shared/analytics';
import { formatDuration } from '../../shared/time';
import type { DateRangeMode } from '../../shared/types';

interface SummaryCardProps {
  analytics: DashboardAnalytics;
  mode: DateRangeMode;
  className?: string;
  onExpand?: () => void;
}

export const SummaryCard: React.FC<SummaryCardProps> = React.memo(({
  analytics,
  mode,
  className = '',
  onExpand,
}) => {
  const periodWord = mode === 'day' ? 'yesterday' : mode === 'week' ? 'last week' : 'last month';
  const delta = analytics.deltaPercent;
  const isDecrease = delta !== null && delta < 0;
  const isIncrease = delta !== null && delta > 0;

  return (
    <section
      className={`screenly-card screenly-card-enter h-full p-5 flex flex-col justify-between gap-4 min-h-0 ${className}`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h2 className="text-sm font-semibold text-white">Usage Summary</h2>
            <span className="text-[11px] font-medium text-zinc-500">
              · {mode === 'day' ? 'Selected Day' : 'Daily Avg'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <span className="text-3xl font-bold text-white tabular-nums tracking-tight leading-none">
              {formatDuration(analytics.dailyAverageSeconds)}
            </span>
            {delta !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${
                  isDecrease
                    ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-400'
                    : isIncrease
                      ? 'bg-rose-500/12 border-rose-500/35 text-rose-400'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                }`}
              >
                {isDecrease ? (
                  <ArrowDownRight className="w-3 h-3" />
                ) : isIncrease ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : null}
                {Math.abs(delta)}% vs {periodWord}
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/[0.04] border border-white/[0.08] text-zinc-400">
                Baseline
              </span>
            )}
            {analytics.streak.currentStreakDays > 0 && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/12 border border-amber-500/35 text-amber-400 tabular-nums"
                title={`Longest goal streak: ${analytics.streak.longestStreakDays} days`}
              >
                <Flame className="w-3 h-3" />
                {analytics.streak.currentStreakDays}d streak
              </span>
            )}
          </div>
        </div>

        {onExpand && <ExpandButton onClick={onExpand} label="Summary & Highlights" />}
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-2.5 shrink-0">
        <div className="bg-[#0B0B0D] border border-white/[0.07] rounded-xl px-3 py-2.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 whitespace-nowrap">
            Total Time
          </div>
          <div className="text-sm font-semibold text-white tabular-nums mt-0.5 whitespace-nowrap">
            {formatDuration(analytics.totalSeconds)}
          </div>
        </div>

        <div className="bg-[#0B0B0D] border border-white/[0.07] rounded-xl px-3 py-2.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 whitespace-nowrap">
            Busiest Day
          </div>
          <div className="text-sm font-semibold text-white tabular-nums mt-0.5 whitespace-nowrap">
            {analytics.busiestDay
              ? `${analytics.busiestDay.label} · ${formatDuration(analytics.busiestDay.seconds)}`
              : '—'}
          </div>
        </div>

        <div className="col-span-2 bg-[#0B0B0D] border border-white/[0.07] rounded-xl px-3 py-2 flex items-center justify-between gap-3">
          <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 whitespace-nowrap shrink-0">
            Most Used
          </span>
          <span
            className="text-sm font-semibold text-white text-right break-words min-w-0"
            title={analytics.mostUsedSite?.displayLabel}
          >
            {analytics.mostUsedSite ? analytics.mostUsedSite.displayLabel : '—'}
          </span>
        </div>
      </div>

      {/* Smart Highlights (concise <= 5 points) */}
      <div className="screenly-scroll border-t border-white/[0.07] pt-2.5 flex-1 min-h-0 overflow-y-auto pr-2">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
          <Sparkles className="w-3 h-3" style={{ color: 'var(--accent-color)' }} />
          <span>Smart Highlights</span>
        </div>
        <ul className="flex flex-col gap-1.5">
          {analytics.highlights.map((item) => {
            const dotColor =
              item.tone === 'positive'
                ? 'bg-emerald-400'
                : item.tone === 'warning'
                  ? 'bg-rose-400'
                  : item.tone === 'info'
                    ? 'bg-blue-400'
                    : 'bg-zinc-400';

            return (
              <li
                key={item.id}
                className="flex items-start gap-2 text-xs text-zinc-300 leading-snug"
              >
                <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${dotColor}`} />
                <span>{item.text}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
});
