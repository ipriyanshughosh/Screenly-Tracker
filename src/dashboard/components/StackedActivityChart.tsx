import React, { useMemo, useState } from 'react';
import { ExpandButton } from '../../components/ExpandButton';
import type { StackedBarItem } from '../../shared/analytics';
import { formatDuration } from '../../shared/time';
import type { DateRangeMode } from '../../shared/types';

interface StackedActivityChartProps {
  bars: StackedBarItem[];
  averageSeconds: number;
  limitSeconds: number | null;
  mode: DateRangeMode;
  className?: string;
  expanded?: boolean;
  onExpand?: () => void;
}

export const StackedActivityChart: React.FC<StackedActivityChartProps> = React.memo(({
  bars,
  averageSeconds,
  limitSeconds,
  mode,
  className = '',
  expanded = false,
  onExpand,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const showDailyThresholds = mode !== 'day';

  const { maxVal, yTicks } = useMemo(() => {
    const barMax = Math.max(0, ...bars.map((b) => b.totalSeconds));
    const refMax = showDailyThresholds
      ? Math.max(barMax, limitSeconds ?? 0, averageSeconds)
      : barMax;

    const minCeiling = mode === 'day' ? 1800 : 3600;
    const rawMax = Math.max(minCeiling, refMax * 1.15);
    const step =
      rawMax <= 3600
        ? 900
        : rawMax <= 7200
          ? 1800
          : rawMax <= 18000
            ? 3600
            : 7200;
    const roundedMax = Math.ceil(rawMax / step) * step;
    const ticks = [0, roundedMax * 0.5, roundedMax];
    return { maxVal: roundedMax, yTicks: ticks };
  }, [bars, limitSeconds, averageSeconds, showDailyThresholds, mode]);

  const chartHeight = expanded ? 280 : 224;
  const avgY = maxVal > 0 ? chartHeight - (averageSeconds / maxVal) * chartHeight : chartHeight;
  const limitY =
    limitSeconds && maxVal > 0 ? chartHeight - (limitSeconds / maxVal) * chartHeight : null;

  const hoveredBar = hoveredIdx !== null ? bars[hoveredIdx] : null;

  return (
    <section
      className={`screenly-card screenly-card-enter h-full p-5 flex flex-col justify-between gap-3 relative min-h-0 ${className}`}
      style={{ animationDelay: '50ms' }}
    >
      {/* Header */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white shrink-0">
            {mode === 'day' ? 'Hourly Activity' : 'Daily Activity'}
          </h2>
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-zinc-400">
              {showDailyThresholds && averageSeconds > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="tabular-nums">Avg {formatDuration(averageSeconds)}</span>
                </span>
              )}
              {showDailyThresholds && limitSeconds && limitSeconds > 0 && (
                <span className="inline-flex items-center gap-1.5 text-red-400">
                  <span className="w-3 h-0.5 bg-red-500 rounded-full" />
                  <span className="tabular-nums">Limit {formatDuration(limitSeconds)}</span>
                </span>
              )}
            </div>
            {onExpand && !expanded && <ExpandButton onClick={onExpand} label="Activity Chart" />}
          </div>
        </div>
        <p className="text-xs text-zinc-400">
          {mode === 'week'
            ? 'Mon–Sun by category'
            : mode === 'day'
              ? 'Hourly activity by category'
              : 'Daily activity by month'}
        </p>
      </div>

      {/* Chart Area */}
      <div className="relative pt-1 pb-0.5 my-auto">
        {hoveredBar && (
          <div className="screenly-popover-enter screenly-popover-surface absolute top-0 right-2 z-30 rounded-xl px-3 py-2 pointer-events-none min-w-[175px]">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-1.5 mb-1.5">
              <span className="text-xs font-semibold text-white">
                {hoveredBar.subLabel ?? hoveredBar.label}
              </span>
              <span className="text-xs font-bold text-white tabular-nums">
                {formatDuration(hoveredBar.totalSeconds)}
              </span>
            </div>
            {hoveredBar.segments.length === 0 ? (
              <div className="text-[11px] text-zinc-500">No tracked activity</div>
            ) : (
              <div className="flex flex-col gap-1">
                {hoveredBar.segments.map((seg) => (
                  <div key={seg.categoryId} className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-zinc-300 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="truncate max-w-[110px]">{seg.categoryName}</span>
                    </span>
                    <span className="text-zinc-200 font-medium tabular-nums">
                      {formatDuration(seg.seconds)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2">
          {/* Y-Axis Labels */}
          <div
            className="flex flex-col justify-between items-end pr-1 text-[10px] text-zinc-500 tabular-nums shrink-0 w-9"
            style={{ height: chartHeight }}
          >
            <span>{formatDuration(yTicks[2])}</span>
            <span>{formatDuration(yTicks[1])}</span>
            <span>0m</span>
          </div>

          {/* Plot Canvas */}
          <div className="relative flex-1 min-w-0">
            <div className="relative w-full" style={{ height: chartHeight }}>
              {[0, 0.5, 1].map((pos) => (
                <div
                  key={pos}
                  className="absolute left-0 right-0 border-t border-white/[0.06]"
                  style={{ top: `${pos * 100}%` }}
                />
              ))}

              {showDailyThresholds && averageSeconds > 0 && (
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-zinc-500/80 pointer-events-none z-10"
                  style={{ top: Math.max(0, Math.min(chartHeight, avgY)) }}
                />
              )}

              {showDailyThresholds && limitY !== null && (
                <div
                  className="absolute left-0 right-0 border-t-[1.5px] border-red-500/90 pointer-events-none z-10"
                  style={{ top: Math.max(0, Math.min(chartHeight, limitY)) }}
                />
              )}

              <div
                className="relative z-10 h-full grid items-end gap-1.5 sm:gap-2.5 px-1"
                style={{
                  gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`,
                }}
              >
                {bars.map((bar, idx) => {
                  const totalHeightPx =
                    maxVal > 0 ? Math.round((bar.totalSeconds / maxVal) * chartHeight) : 0;
                  const isHovered = hoveredIdx === idx;
                  const barMaxWidth =
                    mode === 'week' ? 'max-w-[36px]' : mode === 'day' ? 'max-w-[14px]' : 'max-w-[12px]';

                  return (
                    <div
                      key={bar.key}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => setHoveredIdx(hoveredIdx === idx ? null : idx)}
                      className="h-full flex flex-col justify-end items-center cursor-pointer"
                    >
                      <div
                        className={`w-full ${barMaxWidth} flex flex-col-reverse gap-[1.5px] ${
                          hoveredIdx !== null && !isHovered ? 'opacity-45' : 'opacity-100'
                        }`}
                        style={{
                          height: Math.max(bar.totalSeconds > 0 ? 4 : 0, totalHeightPx),
                          transition:
                            'opacity 160ms ease, height 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      >
                        {bar.segments.map((seg) => {
                          const segPct =
                            bar.totalSeconds > 0 ? (seg.seconds / bar.totalSeconds) * 100 : 0;
                          return (
                            <div
                              key={seg.categoryId}
                              style={{
                                height: `${segPct}%`,
                                backgroundColor: seg.color,
                                minHeight: seg.seconds > 0 ? '2px' : 0,
                              }}
                              className="w-full rounded-[3px]"
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              className="grid gap-1.5 sm:gap-2.5 px-1 mt-2"
              style={{
                gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`,
              }}
            >
              {bars.map((bar, idx) => (
                <div
                  key={bar.key}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <span
                    className={`text-[10px] tabular-nums leading-none ${
                      hoveredIdx === idx ? 'text-white font-semibold' : 'text-zinc-500'
                    }`}
                  >
                    {bar.label}
                  </span>
                  {showDailyThresholds && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full transition-opacity ${
                        bar.exceedsLimit ? 'bg-red-500 opacity-100' : 'opacity-0'
                      }`}
                      title={bar.exceedsLimit ? 'Exceeded daily limit' : undefined}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Dedicated Right Gutter for Avg / Limit Labels — never overlaps any bar */}
          {showDailyThresholds && (averageSeconds > 0 || limitY !== null) && (
            <div className="relative shrink-0 w-9" style={{ height: chartHeight }}>
              {(() => {
                const clampedAvg =
                  averageSeconds > 0 ? Math.max(8, Math.min(chartHeight - 8, avgY)) : null;
                const clampedLimit =
                  limitY !== null ? Math.max(8, Math.min(chartHeight - 8, limitY)) : null;

                let avgTop = clampedAvg;
                let limitTop = clampedLimit;
                if (avgTop !== null && limitTop !== null && Math.abs(avgTop - limitTop) < 18) {
                  if (limitTop <= avgTop) {
                    limitTop = Math.max(8, limitTop - 9);
                    avgTop = Math.min(chartHeight - 8, limitTop + 18);
                  } else {
                    avgTop = Math.max(8, avgTop - 9);
                    limitTop = Math.min(chartHeight - 8, avgTop + 18);
                  }
                }

                return (
                  <>
                    {avgTop !== null && (
                      <span
                        className="absolute left-0 -translate-y-1/2 text-[10px] font-medium text-zinc-400 tabular-nums leading-none"
                        style={{ top: avgTop }}
                      >
                        Avg
                      </span>
                    )}
                    {limitTop !== null && (
                      <span
                        className="absolute left-0 -translate-y-1/2 text-[10px] font-medium text-red-400 tabular-nums leading-none"
                        style={{ top: limitTop }}
                      >
                        Limit
                      </span>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </section>
  );
});
