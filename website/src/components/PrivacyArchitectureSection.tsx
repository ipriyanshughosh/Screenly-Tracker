import React from 'react';
import { Check, Lock, Shield, X } from 'lucide-react';
import { PERMISSION_CARDS } from '../data/screenlyData';
import { ScrollReveal } from './ScrollReveal';

const COMPARISON_ROWS: Array<{
  label: string;
  screenlyText: string;
  cloudStatus: 'no' | 'limited';
  cloudText: string;
}> = [
  {
    label: 'Local storage & IndexedDB history',
    screenlyText: 'Local Only',
    cloudStatus: 'no',
    cloudText: 'Cloud Sync',
  },
  {
    label: "CSP connect-src 'none' network lock",
    screenlyText: 'Enforced',
    cloudStatus: 'no',
    cloudText: 'Outbound Calls',
  },
  {
    label: 'Zero account sign-up or telemetry SDKs',
    screenlyText: 'Zero Telemetry',
    cloudStatus: 'no',
    cloudText: 'Tracking ID',
  },
  {
    label: 'Full JSON backup & open MIT code',
    screenlyText: 'Portable',
    cloudStatus: 'limited',
    cloudText: 'Restricted',
  },
  {
    label: 'Chrome, Firefox, Edge & Brave',
    screenlyText: 'Cross-Browser',
    cloudStatus: 'limited',
    cloudText: 'Limited',
  },
];

export const PrivacyArchitectureSection: React.FC = () => {
  return (
    <section id="privacy" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <ScrollReveal>
        <div className="mb-6">
        <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-highlight)] block mb-2">
          03 · Privacy
        </span>
        <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
          Zero Cloud. Full Local Ownership.
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Left: Comparison */}
        <div className="screenly-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Screenly vs Cloud Trackers
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold shrink-0">
                <Lock className="w-3 h-3" />
                Zero Network
              </span>
            </div>

            <div className="screenly-subcard p-3 font-mono text-[11px] sm:text-xs">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Content Security Policy
              </div>
              <div className="text-emerald-400 whitespace-normal break-words sm:whitespace-nowrap leading-relaxed">
                script-src &apos;self&apos;; object-src &apos;self&apos;; connect-src
                &apos;none&apos;;
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {COMPARISON_ROWS.map((row) => (
              <div
                key={row.label}
                className="screenly-subcard p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                  {row.label}
                </span>
                <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold whitespace-nowrap">
                    <Check className="w-3 h-3" />
                    {row.screenlyText}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap ${
                      row.cloudStatus === 'no'
                        ? 'bg-rose-500/12 text-rose-400'
                        : 'bg-amber-500/12 text-amber-400'
                    }`}
                  >
                    {row.cloudStatus === 'no' && <X className="w-3 h-3" />}
                    {row.cloudText}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Permissions Audit */}
        <div className="screenly-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Browser Permissions Explained
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Minimal access strictly for local tracking &amp; overlays.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--bg-subcard)] border border-[var(--border-hairline)] text-[var(--text-secondary)] shrink-0">
              <Shield className="w-3.5 h-3.5 text-[var(--accent-highlight)]" />
              MIT Auditable
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 content-start">
            {PERMISSION_CARDS.map((item) => (
              <div
                key={item.perm}
                className="screenly-subcard p-3.5 flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <code className="text-[11px] font-bold text-[var(--text-primary)] bg-[var(--bg-control)] px-2 py-0.5 rounded-md border border-[var(--border-hairline)]">
                    {item.perm}
                  </code>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-highlight)]">
                    {item.scope}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {item.reason}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
      </ScrollReveal>
    </section>
  );
};
