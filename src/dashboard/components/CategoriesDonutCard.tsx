import React, { useMemo, useState } from 'react';
import { ExpandButton } from '../../components/ExpandButton';
import { SegmentedControl } from '../../components/SegmentedControl';
import { buildCategoryBreakdown, computeDonutSlices } from '../../shared/analytics';
import { formatDuration, getRangeDateKeys, toDateKey } from '../../shared/time';
import type { DailyRecord, DateRangeMode, DomainMeta, TrackerSettings } from '../../shared/types';

interface CategoriesDonutCardProps {
  mode: DateRangeMode;
  anchorKey: string;
  recordsMap: Record<string, DailyRecord>;
  domainMeta?: Record<string, DomainMeta>;
  settings: TrackerSettings;
  className?: string;
  onExpand?: () => void;
}

const CATEGORY_SCOPE_STORAGE_KEY = 'screenly_category_scope';

function readStoredCategoryScope(): 'period' | 'day' {
  try {
    return localStorage.getItem(CATEGORY_SCOPE_STORAGE_KEY) === 'day' ? 'day' : 'period';
  } catch {
    return 'period';
  }
}

export const CategoriesDonutCard: React.FC<CategoriesDonutCardProps> = React.memo(({
  mode,
  anchorKey,
  recordsMap,
  domainMeta = {},
  settings,
  className = '',
  onExpand,
}) => {
  const [scope, setScope] = useState<'period' | 'day'>(() => readStoredCategoryScope());
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const handleScopeChange = (next: 'period' | 'day') => {
    setScope(next);
    try {
      localStorage.setItem(CATEGORY_SCOPE_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const periodLabel = mode === 'month' ? 'Month' : 'Week';
  const effectiveScope = mode === 'day' ? 'day' : scope;

  const { totalSeconds, items } = useMemo(() => {
    const keys =
      effectiveScope === 'day'
        ? [mode === 'day' ? anchorKey : toDateKey(new Date())]
        : getRangeDateKeys(mode === 'day' ? 'week' : mode, anchorKey);
    return buildCategoryBreakdown(keys, recordsMap, settings, domainMeta);
  }, [effectiveScope, mode, anchorKey, recordsMap, domainMeta, settings]);

  const size = 148;
  const center = size / 2;
  const outerRadius = 68;
  const innerRadius = 53;
  const midRadius = (outerRadius + innerRadius) / 2;
  const ringTrackWidth = outerRadius - innerRadius;

  const hoveredItem = hoveredId ? items.find((it) => it.category.id === hoveredId) ?? null : null;
  const slices = useMemo(
    () => computeDonutSlices(items, totalSeconds, center, center, innerRadius, outerRadius, 1.4, 2.5),
    [items, totalSeconds, center],
  );

  return (
    <section
      className={`screenly-card screenly-card-enter h-full p-5 flex flex-col justify-between gap-3 min-h-0 ${className}`}
      style={{ animationDelay: '90ms' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <h2 className="text-sm font-semibold text-white">Categories</h2>

        <div className="flex items-center gap-2 shrink-0">
          {mode !== 'day' ? (
            <SegmentedControl
              size="sm"
              ariaLabel="Category timeframe"
              value={effectiveScope}
              onChange={handleScopeChange}
              options={[
                { value: 'period', label: periodLabel },
                { value: 'day', label: 'Day' },
              ]}
            />
          ) : (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/[0.05] border border-white/[0.08] text-zinc-300">
              Day
            </span>
          )}
          {onExpand && <ExpandButton onClick={onExpand} label="Categories Breakdown" />}
        </div>
      </div>

      {/* Donut Chart */}
      <div className="flex items-center justify-center shrink-0">
        <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
            <circle
              cx={center}
              cy={center}
              r={midRadius}
              fill="none"
              stroke="var(--ring-track)"
              strokeWidth={ringTrackWidth}
            />
            {slices.map((slice) => {
              const isHovered = hoveredId === slice.category.id;
              const dimmed = hoveredId !== null && !isHovered;
              return (
                <path
                  key={slice.category.id}
                  d={slice.path}
                  fill={slice.category.color}
                  fillRule={slice.isFullCircle ? 'evenodd' : undefined}
                  onMouseEnter={() => setHoveredId(slice.category.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="cursor-pointer"
                  style={{
                    transformOrigin: `${center}px ${center}px`,
                    transform: isHovered ? 'scale(1.03)' : 'scale(1)',
                    opacity: dimmed ? 0.32 : 1,
                    transition: 'opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              );
            })}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
            <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 truncate max-w-[90px]">
              {hoveredItem ? hoveredItem.category.name.split('&')[0].trim() : 'Total'}
            </span>
            <span className="text-[19px] font-bold text-white tabular-nums leading-tight mt-0.5">
              {formatDuration(hoveredItem ? hoveredItem.seconds : totalSeconds)}
            </span>
            {hoveredItem && (
              <span
                className="text-[11px] font-semibold tabular-nums mt-0.5"
                style={{ color: hoveredItem.category.color }}
              >
                {hoveredItem.percentage}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Scroll-contained Category List */}
      {items.length === 0 ? (
        <div className="text-xs text-zinc-500 text-center py-2">
          No category usage for this {effectiveScope === 'day' ? 'day' : periodLabel.toLowerCase()}.
        </div>
      ) : (
        <div className="screenly-scroll flex-1 min-h-0 overflow-y-auto pr-2 flex flex-col gap-1">
          {items.map((item) => {
            const isHovered = hoveredId === item.category.id;
            return (
              <div
                key={item.category.id}
                onMouseEnter={() => setHoveredId(item.category.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg transition-colors duration-150 cursor-default ${
                  isHovered ? 'bg-white/[0.06]' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.category.color }}
                  />
                  <span className="text-xs text-zinc-200 font-medium truncate">
                    {item.category.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums text-xs">
                  <span className="text-zinc-200 font-semibold">
                    {formatDuration(item.seconds)}
                  </span>
                  <span className="text-zinc-500 w-7 text-right">{item.percentage}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});
