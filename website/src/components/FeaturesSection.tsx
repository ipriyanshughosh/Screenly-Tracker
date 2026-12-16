import React, { useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { DomainClassifierWidget } from './DomainClassifierWidget';
import { ScrollReveal } from './ScrollReveal';
import { SlidingTabs } from './SlidingTabs';

type CapabilityGroup = 'engine' | 'focus' | 'rules' | 'storage';

const CAPABILITY_TABS: Array<{
  id: CapabilityGroup;
  label: string;
  headline: string;
  summary: string;
  points: Array<{ title: string; detail: string }>;
}> = [
  {
    id: 'engine',
    label: 'Live Engine',
    headline: 'Event-Driven Tracking',
    summary: 'Lifecycle listeners instead of heavy polling—full technical guide lives on GitHub.',
    points: [
      { title: '5s Batched Writes', detail: 'Instant flush on tab switch with minimal disk writes.' },
      { title: 'Sleep-Gap Cap', detail: '3m max unfushed delta prevents sleep-wake spikes.' },
      { title: 'Idle & Media Aware', detail: 'Pauses when idle unless audio/video tabs stay active.' },
      { title: '1s Real-Time Sync', detail: 'Popup & Dashboard update live with 1-click force sync.' },
    ],
  },
  {
    id: 'focus',
    label: 'Focus & Limits',
    headline: 'Mindful Guardrails',
    summary: 'Calm interruptions designed to protect flow without lockouts.',
    points: [
      { title: '5s Breathing Overlay', detail: 'Closed Shadow DOM pause before optional +5 min extensions.' },
      { title: 'Pomodoro & Schedules', detail: 'Recurring Focus windows plus quick timer presets.' },
      { title: 'Layered Caps', detail: 'Separate global daily, category, and per-site budgets.' },
      { title: 'Break Nudges', detail: 'Subtle eye-rest toast reminders with 15m snooze.' },
    ],
  },
  {
    id: 'rules',
    label: 'Customization',
    headline: 'Tailored to Your Workflow',
    summary: 'Personalize dark or light themes, accent colors, categories, and card layout.',
    points: [
      { title: '#1–#6 Block Ordering', detail: 'Rearrange all 6 Bento cards right inside Settings.' },
      { title: 'Themes & Neon Palettes', detail: 'Switch OLED Dark or Clean Light with Violet Lime & Neon Luxe.' },
      { title: 'Rename & Color Categories', detail: 'Customize groups, swatches, and productivity weights.' },
      { title: 'Domain, Title & Rules', detail: 'Switch tracking granularity or ignore internal hosts.' },
    ],
  },
  {
    id: 'storage',
    label: 'Local Backups',
    headline: '100% On-Device Data',
    summary: 'Zero servers or logins—your logs remain portable files you control.',
    points: [
      { title: 'Storage + IndexedDB', detail: 'Fast daily preferences paired with local hourly history.' },
      { title: 'JSON & CSV Export', detail: 'Export anytime or restore using Merge / Replace modes.' },
      { title: 'Auto Retention', detail: 'Keep logs forever or auto-prune at 30d, 90d, or 1y.' },
      { title: 'Reset Settings Only', detail: 'Restore defaults safely while preserving all tracked stats.' },
    ],
  },
];

export const FeaturesSection: React.FC = () => {
  const [group, setGroup] = useState<CapabilityGroup>('engine');
  const active = CAPABILITY_TABS.find((t) => t.id === group) ?? CAPABILITY_TABS[0];

  const tabIcon = (id: CapabilityGroup) => {
    switch (id) {
      case 'engine':
        return <Cpu className="w-3.5 h-3.5" />;
      case 'focus':
        return <ShieldCheck className="w-3.5 h-3.5" />;
      case 'rules':
        return <Sliders className="w-3.5 h-3.5" />;
      case 'storage':
        return <Database className="w-3.5 h-3.5" />;
    }
  };

  return (
    <section id="features" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <ScrollReveal>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-highlight)] block mb-2">
              02 · Overview
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
              Minimalist Power, Crisp Overview
            </h2>
          </div>

          <SlidingTabs
            ariaLabel="Screenly Capability Categories"
            value={group}
            onChange={setGroup}
            className="grid grid-cols-2 sm:grid-cols-4 lg:inline-flex w-full lg:w-auto"
            buttonClassName="px-2.5 sm:px-3 py-1.5 text-xs"
            items={CAPABILITY_TABS.map((tab) => ({
              id: tab.id,
              label: tab.label,
              icon: tabIcon(tab.id),
            }))}
          />
        </div>

      <div className="screenly-card p-5 sm:p-6 mb-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-highlight)]">
              <Activity className="w-4 h-4" />
              <span>{active.label}</span>
            </div>
            <h3 className="text-xl font-bold text-[var(--text-primary)]">{active.headline}</h3>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {active.summary}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-[var(--text-muted)]">
              <span className="px-2 py-0.5 rounded bg-[var(--bg-subcard)] border border-[var(--border-hairline)] font-mono">
                Alt+F Focus
              </span>
              <span className="px-2 py-0.5 rounded bg-[var(--bg-subcard)] border border-[var(--border-hairline)] font-mono">
                Alt+P Pause
              </span>
              <span className="px-2 py-0.5 rounded bg-[var(--bg-subcard)] border border-[var(--border-hairline)] font-mono">
                Esc Close
              </span>
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {active.points.map((pt) => (
              <div key={pt.title} className="screenly-subcard p-3.5 space-y-1">
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">{pt.title}</h4>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{pt.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <DomainClassifierWidget />
      </ScrollReveal>
    </section>
  );
};
