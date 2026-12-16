import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CategoryPill } from '../../components/CategoryPill';
import { ExpandButton } from '../../components/ExpandButton';
import { SiteIcon } from '../../components/SiteIcon';
import type { SiteUsageItem } from '../../shared/analytics';
import { formatDuration } from '../../shared/time';
import type { Category } from '../../shared/types';

interface MostUsedSitesCardProps {
  sites: SiteUsageItem[];
  categories: Category[];
  activeDomain?: string | null;
  className?: string;
  onRecategorizeDomain: (domain: string, categoryId: string) => void;
  onExpand?: () => void;
}

export const MostUsedSitesCard: React.FC<MostUsedSitesCardProps> = React.memo(({
  sites,
  categories,
  activeDomain = null,
  className = '',
  onRecategorizeDomain,
  onExpand,
}) => {
  const [query, setQuery] = useState('');

  const filteredSites = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      (s) =>
        s.displayLabel.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q) ||
        s.category.name.toLowerCase().includes(q),
    );
  }, [sites, query]);

  return (
    <section
      className={`screenly-card screenly-card-enter h-full p-5 flex flex-col gap-3 min-h-0 ${className}`}
      style={{ animationDelay: '130ms' }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Most Used Sites</h2>
            <span className="text-[11px] text-zinc-500 tabular-nums">({sites.length})</span>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5 truncate">
            Tap category pill to recategorize
          </p>
        </div>

        {onExpand && <ExpandButton onClick={onExpand} label="Most Used Sites" />}
      </div>

      {sites.length > 5 && (
        <div className="relative shrink-0">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter domains..."
            className="w-full bg-[#0A0A0C] border border-white/[0.08] rounded-xl pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-white/25 transition-colors"
          />
        </div>
      )}

      {filteredSites.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-center text-xs text-zinc-500 py-6">
          {sites.length === 0
            ? 'No domains tracked in this period yet.'
            : 'No domains match your filter.'}
        </div>
      ) : (
        <div className="screenly-scroll flex-1 min-h-0 max-h-[280px] min-[1200px]:max-h-none overflow-y-auto pr-2 flex flex-col gap-2.5">
          {filteredSites.map((site) => {
            const isActive = activeDomain === site.domain;
            const ratio = Math.max(0.04, Math.min(1, site.percentageOfMax / 100));
            return (
              <div key={site.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <SiteIcon
                      domain={site.domain}
                      favIconDataUri={site.favIconDataUri}
                      accentColor={site.category.color}
                      size="sm"
                    />
                    <span
                      className="text-xs font-medium text-zinc-100 truncate"
                      title={site.displayLabel}
                    >
                      {site.displayLabel}
                    </span>
                    {isActive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                        title="Currently active"
                      />
                    )}
                  </div>
                  <span className="text-xs font-semibold text-zinc-200 tabular-nums shrink-0">
                    {formatDuration(site.seconds)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pl-8">
                  <div className="text-[10px] text-zinc-500 truncate min-w-0 tabular-nums">
                    {site.subLabel
                      ? `${site.subLabel} · ${site.visits}× (avg ${formatDuration(site.avgSessionSeconds)})`
                      : `${site.visits} ${site.visits === 1 ? 'visit' : 'visits'} · avg ${formatDuration(site.avgSessionSeconds)}`}
                  </div>
                  <div className="shrink-0">
                    <CategoryPill
                      category={site.category}
                      categories={categories}
                      editable
                      compact
                      onSelectCategory={(catId) => onRecategorizeDomain(site.domain, catId)}
                    />
                  </div>
                </div>

                <div className="h-[3px] w-full bg-white/[0.06] rounded-full overflow-hidden">
                  <div
                    className="h-full w-full rounded-full"
                    style={{
                      backgroundColor: site.category.color,
                      transformOrigin: 'left',
                      transform: `scaleX(${ratio})`,
                      transition: 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});
