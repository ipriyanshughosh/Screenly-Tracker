import React, { useState } from 'react';
import { ExpandButton } from '../../components/ExpandButton';
import type { HeatmapCell } from '../../shared/analytics';
import { formatDuration, formatHourLabel } from '../../shared/time';

interface ActivityHeatmapProps {
  matrix: HeatmapCell[][];
  className?: string;
  expanded?: boolean;
  onExpand?: () => void;
}

const LEVEL_COLORS: Record<HeatmapCell['level'], string> = {
  0: 'var(--heat-0)',
  1: 'var(--heat-1)',
  2: 'var(--heat-2)',
  3: 'var(--heat-3)',
  4: 'var(--heat-4)',
};

const HOUR_GROUP_LABELS = ['12 AM', '3 AM', '6 AM', '9 AM', '12 PM', '3 PM', '6 PM', '9 PM'];

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = React.memo(({
  matrix,
  className = '',
  expanded = false,
  onExpand,
}) => {
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);

  return (
    <section
      className={`screenly-card screenly-card-enter h-full p-5 flex flex-col justify-between gap-3 relative min-h-0 ${className}`}
      style={{ animationDelay: '100ms' }}
    >
      {/* Header */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white shrink-0">Activity by Hour</h2>
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 text-[10px] text-zinc-500">
              <span>Less</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className="w-2.5 h-2.5 rounded-[3px] border border-white/5"
                  style={{ backgroundColor: LEVEL_COLORS[lvl] }}
                />
              ))}
              <span>More</span>
            </div>
            {onExpand && !expanded && <ExpandButton onClick={onExpand} label="Activity Heatmap" />}
          </div>
        </div>
        <p className="text-xs text-zinc-400">
          {selectedCell
            ? `${selectedCell.weekdayLabel} · ${formatHourLabel(selectedCell.hour)} – ${formatHourLabel((selectedCell.hour + 1) % 24)} · ${
                selectedCell.seconds > 0
                  ? `${formatDuration(selectedCell.seconds)}${selectedCell.topDomain ? ` · Top: ${selectedCell.topDomain}` : ''}`
                  : 'No activity'
              }`
            : 'Mon–Sun · 12 AM – 11 PM'}
        </p>
      </div>

      {/* Heatmap Matrix */}
      <div className="screenly-scroll overflow-x-auto my-auto pb-1">
        <div className={expanded ? 'min-w-[460px]' : 'w-full min-w-0'}>
          {/* 8 crisp 3-hour blocks displaying full AM / PM text without wrapping */}
          <div className="flex items-center mb-1.5">
            <div className="w-6 sm:w-8 shrink-0" />
            <div
              className="flex-1 grid gap-[1.5px] sm:gap-[3px]"
              style={{ gridTemplateColumns: 'repeat(8, minmax(0, 1fr))' }}
            >
              {HOUR_GROUP_LABELS.map((label) => (
                <div
                  key={label}
                  className="text-[7px] min-[400px]:text-[8px] sm:text-[9px] text-zinc-500 tabular-nums text-left whitespace-nowrap leading-none"
                >
                  {label}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-[2px] sm:gap-[3px]">
            {matrix.map((row, wIdx) => (
              <div key={wIdx} className="flex items-center">
                <span className="w-6 sm:w-8 shrink-0 text-[9px] sm:text-[10px] text-zinc-500 font-medium">
                  {row[0]?.weekdayLabel}
                </span>
                <div
                  className="flex-1 grid gap-[1.5px] sm:gap-[3px]"
                  style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
                >
                  {row.map((cell) => {
                    const isSelected =
                      selectedCell?.weekdayIndex === cell.weekdayIndex &&
                      selectedCell?.hour === cell.hour;

                    return (
                      <div
                        key={cell.hour}
                        onMouseEnter={() => setSelectedCell(cell)}
                        onMouseLeave={() => setSelectedCell(null)}
                        onClick={() => setSelectedCell(isSelected ? null : cell)}
                        className={`aspect-square rounded-[3px] transition-transform duration-100 cursor-pointer ${
                          isSelected ? 'scale-[1.08] z-10' : ''
                        }`}
                        style={{
                          backgroundColor: LEVEL_COLORS[cell.level],
                          border:
                            cell.level === 0
                              ? '1px solid var(--border-hairline)'
                              : '1px solid rgba(255,255,255,0.08)',
                          boxShadow: isSelected ? '0 0 0 1.5px var(--accent-color)' : undefined,
                        }}
                        aria-label={`${cell.weekdayLabel} ${formatHourLabel(cell.hour)}: ${formatDuration(cell.seconds)}`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
});
