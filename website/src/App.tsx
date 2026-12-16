import React, { useEffect } from 'react';
import { ArrowDown, Download, Lock, Sparkles, Zap } from 'lucide-react';
import { applyWebsiteTheme } from './data/screenlyData';
import { FaqAndFooter } from './components/FaqAndFooter';
import { FeaturesSection } from './components/FeaturesSection';
import { InstallOpenSourceSection } from './components/InstallOpenSourceSection';
import { InteractiveDemo } from './components/InteractiveDemo';
import { Navbar } from './components/Navbar';
import { PrivacyArchitectureSection } from './components/PrivacyArchitectureSection';
import { ShowcaseGallery } from './components/ShowcaseGallery';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { WebsiteLogo } from './components/WebsiteLogo';

const CORE_SPECS = [
  { label: 'Debounced Sync', value: '< 5 sec', icon: Zap },
  { label: 'Offline Categorizer', value: '240+ Sites', icon: Sparkles },
  { label: 'Cloud Telemetry', value: '0 Bytes', icon: Lock },
];

export const App: React.FC = () => {
  useEffect(() => {
    applyWebsiteTheme();
  }, []);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  return (
    <div id="top" className="min-h-screen relative">
      <SnowfallOverlay />

      <Navbar />

      <main className="relative z-10">
        {/* HERO SECTION */}
        <section className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-10 text-center">
          <div className="flex flex-col items-center max-w-3xl mx-auto">
            <div className="mb-3">
              <WebsiteLogo size="xl" />
            </div>

            <div
              className="screenly-wordmark screenly-wordmark-reveal text-5xl sm:text-7xl leading-none select-none mb-4"
              style={{ color: 'var(--accent-highlight)' }}
            >
              Screenly
            </div>

            <div className="inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline-strong)] text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] mb-5 whitespace-nowrap max-w-full">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--accent-highlight)' }}
              />
              <span className="truncate">
                Mindful Browser Extension · Open Source
              </span>
            </div>

            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.06] text-[var(--text-primary)]">
              Mindful Screen Time.{' '}
              <span
                className="inline-block"
                style={{ color: 'var(--accent-highlight)' }}
              >
                Zero Compromise.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed mt-4 max-w-xl">
              Real-time browser tracking, Bento analytics, Pomodoro focus limits, and 100% local
              storage across Chrome, Firefox, Edge, and Brave.
            </p>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
              <a
                href="#install"
                className="screenly-primary-btn h-11 px-6 rounded-full inline-flex items-center gap-2 text-sm font-semibold"
              >
                <Download className="w-4 h-4" />
                <span>Download Extension</span>
              </a>

              <a
                href="#install"
                className="screenly-glass-btn h-11 px-5 rounded-full inline-flex items-center gap-2 text-sm font-semibold"
              >
                <span>How to Install</span>
                <ArrowDown className="w-4 h-4" />
              </a>
            </div>

            {/* Browser Support */}
            <div className="flex flex-wrap items-center justify-center gap-2 mt-6 text-[11px] font-medium text-[var(--text-muted)]">
              {['Chrome', 'Firefox', 'Edge', 'Brave', 'Arc'].map((browser) => (
                <span
                  key={browser}
                  className="px-2.5 py-1 rounded-full bg-[var(--bg-subcard)] border border-[var(--border-hairline)]"
                >
                  {browser}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mt-10 max-w-3xl mx-auto">
            {CORE_SPECS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="screenly-card p-3.5 sm:p-4 text-left flex items-center gap-3"
                >
                  <span
                    className="w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-highlight)',
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-base sm:text-lg font-bold tabular-nums text-[var(--text-primary)] leading-tight">
                      {item.value}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">{item.label}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <InteractiveDemo />

        <FeaturesSection />

        <PrivacyArchitectureSection />

        <ShowcaseGallery />

        <InstallOpenSourceSection />

        <FaqAndFooter />
      </main>
    </div>
  );
};

export default App;
