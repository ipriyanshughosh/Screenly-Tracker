import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { ExpandButton } from '../../components/ExpandButton';
import { getLimitStatusInfo, ProgressRing } from '../../components/ProgressRing';
import { resolveDomainCategory } from '../../shared/categorization';
import { formatDuration } from '../../shared/time';
import type { DailyRecord, DomainMeta, TrackerSettings } from '../../shared/types';

interface TodayLimitCardProps {
  todayUsedSeconds: number;
  todayRecord: DailyRecord;
  domainMeta?: Record<string, DomainMeta>;
  settings: TrackerSettings;
  className?: string;
  onOpenLimitsSettings: () => void;
  onExpand?: () => void;
}

export const TodayLimitCard: React.FC<TodayLimitCardProps> = React.memo(({
  todayUsedSeconds,
  todayRecord,
  domainMeta = {},
  settings,
  className = '',
  onOpenLimitsSettings,
  onExpand,
}) => {
  const limitSeconds = settings.globalDailyLimitSeconds;
  const status = getLimitStatusInfo(todayUsedSeconds, limitSeconds, settings.trackingPaused);

  const categoryLimits = settings.categories
    .filter((c) => c.dailyLimitSeconds && c.dailyLimitSeconds > 0)
    .map((cat) => {
      let used = 0;
      for (const [dom, secs] of Object.entries(todayRecord.domains)) {
        if (resolveDomainCategory(dom, settings, domainMeta[dom]?.lastTitle).id === cat.id) used += secs;
      }
      return {
        id: cat.id,
        label: cat.name,
        color: cat.color,
        used,
        limit: cat.dailyLimitSeconds!,
      };
    });

  const siteLimits = Object.values(settings.domainRules)
    .filter((r) => r.dailyLimitSeconds && r.dailyLimitSeconds > 0)
    .map((rule) => ({
      id: rule.domain,
      label: rule.domain,
      color: resolveDomainCategory(rule.domain, settings, domainMeta[rule.domain]?.lastTitle).color,
      used: todayRecord.domains[rule.domain] ?? 0,
      limit: rule.dailyLimitSeconds!,
    }));

  const subLimits = [...categoryLimits, ...siteLimits].slice(0, 2);

  return (
    <section
      className={`screenly-card screenly-card-enter h-full p-5 flex flex-col justify-between gap-3 min-h-0 ${className}`}
      style={{ animationDelay: '60ms' }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Today&apos;s Limit</h2>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0"
              style={{
                color: status.color,
                backgroundColor: status.bg,
                borderColor: status.border,
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: status.color }} />
              {status.label}
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5 truncate">
            {limitSeconds ? (
              status.isOver ? (
                `${formatDuration(todayUsedSeconds)} used of ${formatDuration(limitSeconds)}`
              ) : (
                `${formatDuration(status.remainingSeconds)} left of ${formatDuration(limitSeconds)}`
              )
            ) : (
              <>
                <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-color)' }}>
                  {formatDuration(todayUsedSeconds)}
                </span>{' '}
                tracked today · Limit off
              </>
            )}
          </p>
        </div>

        {onExpand && <ExpandButton onClick={onExpand} label="Today's Limit" />}
      </div>

      {/* Ring */}
      <div className="flex items-center justify-center my-auto py-1">
        <ProgressRing
          usedSeconds={todayUsedSeconds}
          limitSeconds={limitSeconds}
          paused={settings.trackingPaused}
          size={142}
          strokeWidth={11}
        />
      </div>

      {/* Sub-limits or Adjust button */}
      {subLimits.length > 0 ? (
        <div className="border-t border-white/[0.07] pt-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] text-zinc-500">
            <span className="uppercase tracking-wider font-semibold">Active Sub-Limits</span>
            <button
              type="button"
              onClick={onOpenLimitsSettings}
              className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              Manage
            </button>
          </div>
          {subLimits.map((item) => {
            const ratio = Math.min(1, Math.max(0.02, item.used / item.limit));
            const over = item.used >= item.limit;
            return (
              <div key={item.id} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-300 truncate">{item.label}</span>
                  <span className={`tabular-nums ${over ? 'text-rose-400 font-semibold' : 'text-zinc-400'}`}>
                    {formatDuration(item.used)} / {formatDuration(item.limit)}
                  </span>
                </div>
                <div className="h-1 bg-white/[0.06] rounded-full overflow-hidden">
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
      ) : (
        <button
          type="button"
          onClick={onOpenLimitsSettings}
          className="screenly-glass-btn w-full py-2 px-3 rounded-xl text-xs text-zinc-300 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Adjust Daily &amp; Site Limits</span>
        </button>
      )}
    </section>
  );
});
