import React, { useMemo, useState } from 'react';
import { Globe } from 'lucide-react';
import { classifyOfflineInput } from '../data/screenlyData';

const QUICK_TESTS = [
  'github.com',
  'youtube.com',
  'claude.ai',
  'stanford.edu',
  'dribbble.com',
  'news.ycombinator.com',
  'shop.example.com',
];

export const DomainClassifierWidget: React.FC = () => {
  const [query, setQuery] = useState('claude.ai');
  const result = useMemo(() => classifyOfflineInput(query || 'github.com'), [query]);

  const valenceBadge =
    result.category.valence === 'productive'
      ? { label: 'Productive', bg: 'rgba(16, 185, 129, 0.14)', text: '#10B981' }
      : result.category.valence === 'distracting'
        ? { label: 'Distracting', bg: 'rgba(244, 63, 94, 0.14)', text: '#F43F5E' }
        : { label: 'Neutral', bg: 'rgba(113, 113, 122, 0.16)', text: 'var(--text-secondary)' };

  return (
    <div className="screenly-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            Live Offline Domain Classifier (240+ Sites)
          </h3>
        </div>
        <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--bg-subcard)] border border-[var(--border-hairline)] text-[var(--text-muted)]">
          Zero Network Calls
        </span>
      </div>

      <p className="text-xs sm:text-sm text-[var(--text-secondary)] mb-4">
        Type any website URL or keyword to test Screenly&apos;s local dictionary, academic{' '}
        <code className="px-1 py-0.5 rounded bg-[var(--bg-subcard)] text-xs">.edu</code> /{' '}
        <code className="px-1 py-0.5 rounded bg-[var(--bg-subcard)] text-xs">.gov</code> detection,
        and keyword matching engine live.
      </p>

      <div className="flex flex-col sm:flex-row gap-2.5 mb-3">
        <div className="relative flex-1">
          <Globe className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Try youtube.com, linear.app, mit.edu, or myblog-docs.dev"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm bg-[var(--bg-subcard)] border border-[var(--border-hairline)] focus:outline-none focus:border-[var(--accent-color)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
      </div>

      {/* Quick chips */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {QUICK_TESTS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => setQuery(sample)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
              query.trim().toLowerCase() === sample
                ? 'bg-[var(--accent-soft)] border-[var(--accent-color)]/50 text-[var(--text-primary)]'
                : 'bg-[var(--bg-subcard)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {sample}
          </button>
        ))}
      </div>

      {/* Live Output Card */}
      <div className="screenly-subcard p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-[var(--text-muted)] mb-0.5">Resolved Classification</div>
          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
            {result.domain}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-0.5">{result.matchedBy}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
            style={{
              backgroundColor: `${result.category.color}1C`,
              borderColor: `${result.category.color}48`,
              color: 'var(--text-primary)',
            }}
          >
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: result.category.color }}
            />
            {result.category.name}
          </span>
          <span
            className="px-2.5 py-1 rounded-full text-[11px] font-semibold"
            style={{ backgroundColor: valenceBadge.bg, color: valenceBadge.text }}
          >
            {valenceBadge.label}
          </span>
        </div>
      </div>
    </div>
  );
};
