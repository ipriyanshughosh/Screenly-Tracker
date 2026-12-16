import React from 'react';
import { Gauge } from 'lucide-react';
import type { DashboardAnalytics } from '../../shared/analytics';
import { formatDuration } from '../../shared/time';

interface ProductivityScoreBarProps {
  analytics: DashboardAnalytics;
  onExpandSummary?: () => void;
}

export const ProductivityScoreBar: React.FC<ProductivityScoreBarProps> = React.memo(
  ({ analytics, onExpandSummary }) => {
    const prod = analytics.productivity.productiveSeconds;
    const neut = analytics.productivity.neutralSeconds;
    const dist = analytics.productivity.distractingSeconds;
    const sumAll = Math.max(1, prod + neut + dist);
    const hasAny = prod + neut + dist > 0;
    const score = analytics.productivity.score;

    const statusLabel =
      score === null
        ? 'Unscored'
        : score >= 65
          ? 'Focused'
          : score >= 40
            ? 'Balanced'
            : 'Distracted';

    const statusBadgeClass =
      score === null
        ? 'bg-white/[0.04] border-white/[0.08] text-zinc-400'
        : score >= 65
          ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-500'
          : score >= 40
            ? 'bg-blue-500/12 border-blue-500/35 text-blue-500'
            : 'bg-rose-500/12 border-rose-500/35 text-rose-500';

    const iconAccentClass =
      score === null
        ? 'text-zinc-400'
        : score >= 65
          ? 'text-emerald-500'
          : score >= 40
            ? 'text-blue-500'
            : 'text-rose-500';

    return (
      <section
        aria-label="Productivity Score Overview"
        className="screenly-card screenly-card-enter px-4 sm:px-5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-6"
      >
        {/* Left: Score Heading & Status Badge */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0B0B0D] border border-white/[0.08] flex items-center justify-center shrink-0">
              <Gauge className={`w-4 h-4 ${iconAccentClass}`} />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Productivity Score
              </span>
              <span className="text-xl font-bold text-white tabular-nums tracking-tight leading-none">
                {score !== null ? `${score}%` : '—'}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeClass}`}
              >
                {statusLabel}
              </span>
            </div>
          </div>
          {onExpandSummary && (
            <button
              type="button"
              onClick={onExpandSummary}
              className="lg:hidden text-[11px] font-medium text-zinc-400 hover:text-white underline-offset-2 hover:underline transition-colors cursor-pointer shrink-0"
            >
              Details
            </button>
          )}
        </div>

        {/* Center: Clean Symmetrical Ratio Bar */}
        <div className="flex-1 min-w-0 flex items-center">
          <div
            className="h-2 w-full rounded-full overflow-hidden bg-white/[0.06] flex gap-[2px]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={score ?? 0}
            aria-label="Productivity ratio bar"
          >
            {hasAny && prod > 0 && (
              <div
                className="h-full bg-emerald-500 rounded-[3px] transition-all duration-300"
                style={{ width: `${(prod / sumAll) * 100}%` }}
                title={`Work: ${formatDuration(prod)}`}
              />
            )}
            {hasAny && neut > 0 && (
              <div
                className="h-full bg-zinc-500/70 rounded-[3px] transition-all duration-300"
                style={{ width: `${(neut / sumAll) * 100}%` }}
                title={`Neutral: ${formatDuration(neut)}`}
              />
            )}
            {hasAny && dist > 0 && (
              <div
                className="h-full bg-rose-500 rounded-[3px] transition-all duration-300"
                style={{ width: `${(dist / sumAll) * 100}%` }}
                title={`Off-task: ${formatDuration(dist)}`}
              />
            )}
          </div>
        </div>

        {/* Right: Clean Legend & Desktop Details */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-x-4 gap-y-1.5 shrink-0 text-[11px] tabular-nums text-zinc-400">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>Work {formatDuration(prod)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-zinc-500/80 shrink-0" />
            <span>Neutral {formatDuration(neut)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            <span>Off-task {formatDuration(dist)}</span>
          </span>
          {onExpandSummary && (
            <button
              type="button"
              onClick={onExpandSummary}
              className="hidden lg:inline-block text-[11px] font-medium text-zinc-400 hover:text-white underline-offset-2 hover:underline transition-colors cursor-pointer whitespace-nowrap"
            >
              Details
            </button>
          )}
        </div>
      </section>
    );
  },
);
