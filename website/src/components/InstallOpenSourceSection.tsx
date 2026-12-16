import React, { useState } from 'react';
import { Check, Chrome, Code2, Compass, Copy, Download, ExternalLink, Flame, Shield } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';
import { SlidingTabs } from './SlidingTabs';

type BrowserTab = 'chromium' | 'firefox' | 'edge' | 'source';

const BROWSER_GUIDES: Record<
  BrowserTab,
  {
    title: string;
    subtitle: string;
    outputFolder: string;
    steps: string[];
    urlHint: string;
  }
> = {
  chromium: {
    title: 'Google Chrome, Brave, Arc & Vivaldi',
    subtitle: 'Standard Chromium bundle ready to load unpacked.',
    outputFolder: 'screenly-chromium',
    urlHint: 'chrome://extensions',
    steps: [
      'Click Download Chromium ZIP below and extract the folder on your device.',
      'Open chrome://extensions (or brave://extensions / arc://extensions).',
      'Toggle Developer mode ON in the top-right corner.',
      'Click Load unpacked and pick the extracted folder — no Web Store account needed.',
    ],
  },
  firefox: {
    title: 'Mozilla Firefox',
    subtitle: 'Built natively for Gecko MV3 with zero external network requests.',
    outputFolder: 'screenly-firefox',
    urlHint: 'about:debugging#/runtime/this-firefox',
    steps: [
      'Download Firefox ZIP below and extract it locally.',
      'Open about:debugging#/runtime/this-firefox in Firefox.',
      'Click Load Temporary Add-on and select manifest.json inside the extracted folder.',
      'Runs cleanly on Firefox with strict local storage & zero telemetry.',
    ],
  },
  edge: {
    title: 'Microsoft Edge',
    subtitle: 'Runs cleanly via the Chromium extension bundle.',
    outputFolder: 'screenly-chromium',
    urlHint: 'edge://extensions',
    steps: [
      'Download Chromium ZIP below and unzip locally.',
      'Open edge://extensions in Microsoft Edge.',
      'Enable Developer mode in the left panel.',
      'Click Load unpacked and select the extracted folder.',
    ],
  },
  source: {
    title: 'Build From Open Source',
    subtitle: 'Full code & docs live cleanly on GitHub (MIT License).',
    outputFolder: 'dist/chromium & dist/firefox',
    urlHint: 'git clone https://github.com/ipriyanshughosh/Screenly-Tracker.git',
    steps: [
      'Clone https://github.com/ipriyanshughosh/Screenly-Tracker.git locally.',
      'Install dependencies with npm install.',
      'Verify types and tests via npm run typecheck && npm test.',
      'Build both extension packages using npm run build.',
    ],
  },
};

export const InstallOpenSourceSection: React.FC = () => {
  const [browserTab, setBrowserTab] = useState<BrowserTab>('chromium');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const guide = BROWSER_GUIDES[browserTab];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  return (
    <section id="install" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <ScrollReveal>
        <div className="screenly-card p-5 sm:p-7">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
            <div>
              <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-highlight)] block mb-2">
                05 · Download &amp; Install
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
                Install in 30 Seconds
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5 max-w-xl">
                Not on the Chrome or Firefox Web Store yet — install directly in seconds using the verified local ZIP packages below.
              </p>
            </div>

            <SlidingTabs
              ariaLabel="Target browser installation guide"
              value={browserTab}
              onChange={setBrowserTab}
              className="grid grid-cols-2 sm:grid-cols-4 lg:inline-flex w-full lg:w-auto"
              buttonClassName="px-2.5 sm:px-3 py-1.5 text-xs"
              items={[
                { id: 'chromium', label: 'Chrome / Brave', mobileLabel: 'Chrome', icon: <Chrome className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'firefox', label: 'Firefox', mobileLabel: 'Firefox', icon: <Flame className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'edge', label: 'Edge', icon: <Compass className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'source', label: 'Source Build', mobileLabel: 'Source', icon: <Code2 className="w-3.5 h-3.5 shrink-0" /> },
              ]}
            />
          </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Steps + Direct ZIPs */}
          <div className="lg:col-span-7 screenly-subcard p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    {guide.title}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{guide.subtitle}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-[var(--bg-control)] border border-[var(--border-hairline)] text-[var(--accent-highlight)]">
                  {guide.outputFolder}
                </span>
              </div>

              <ol className="space-y-2">
                {guide.steps.map((step, i) => (
                  <li key={step} className="flex items-start gap-2.5 text-xs sm:text-sm">
                    <span className="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-highlight)] font-bold text-[11px] inline-flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span className="text-[var(--text-secondary)] leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>

              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-control)] border border-[var(--border-hairline)]">
                <code className="text-xs font-mono text-[var(--text-primary)] truncate">
                  {guide.urlHint}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(browserTab, guide.urlHint)}
                  className="screenly-glass-btn px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedId === browserTab ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Version-Free Direct Download Buttons */}
            <div className="pt-1 flex flex-wrap gap-2.5">
              <a
                href="./downloads/screenly-chromium.zip"
                download="screenly-chromium.zip"
                className="screenly-primary-btn px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Chromium ZIP</span>
              </a>
              <a
                href="./downloads/screenly-firefox.zip"
                download="screenly-firefox.zip"
                className="screenly-glass-btn px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Firefox ZIP</span>
              </a>
            </div>
          </div>

          {/* Compact Trust Panel */}
          <div className="lg:col-span-5 screenly-subcard p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                <Shield className="w-4 h-4" />
                Open Source &amp; Auditable
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Complete documentation, privacy charter, and source code are published cleanly on
                GitHub under the MIT license.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <a
                  href="https://github.com/ipriyanshughosh/Screenly-Tracker/blob/main/LICENSE"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-[var(--bg-control)] border border-[var(--border-hairline)] hover:border-[var(--border-hairline-strong)] transition-colors block"
                >
                  <div className="font-semibold text-[var(--text-primary)]">LICENSE</div>
                  <div className="text-[11px] text-[var(--text-muted)]">MIT Open Source</div>
                </a>
                <a
                  href="https://github.com/ipriyanshughosh/Screenly-Tracker/blob/main/PRIVACY.md"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-[var(--bg-control)] border border-[var(--border-hairline)] hover:border-[var(--border-hairline-strong)] transition-colors block"
                >
                  <div className="font-semibold text-[var(--text-primary)]">PRIVACY.md</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Zero Cloud Charter</div>
                </a>
                <a
                  href="https://github.com/ipriyanshughosh/Screenly-Tracker/blob/main/README.md"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-[var(--bg-control)] border border-[var(--border-hairline)] hover:border-[var(--border-hairline-strong)] transition-colors block"
                >
                  <div className="font-semibold text-[var(--text-primary)]">README.md</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Full Architecture Docs</div>
                </a>
                <a
                  href="https://github.com/ipriyanshughosh/Screenly-Tracker/releases"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-[var(--bg-control)] border border-[var(--border-hairline)] hover:border-[var(--border-hairline-strong)] transition-colors block"
                >
                  <div className="font-semibold text-[var(--text-primary)]">Releases</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Chromium &amp; Firefox ZIPs</div>
                </a>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <a
                href="https://github.com/ipriyanshughosh/Screenly-Tracker"
                target="_blank"
                rel="noopener noreferrer"
                className="screenly-primary-btn flex-1 py-2.5 px-3 rounded-xl text-center text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span>View Source on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href="#live-demo"
                className="screenly-glass-btn flex-1 py-2.5 px-3 rounded-xl text-center text-xs font-semibold"
              >
                Try Live Playground
              </a>
            </div>
          </div>
        </div>

        {/* Always-Visible Side-by-Side Installation Guide (No Web Store Required) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <div className="screenly-subcard p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-highlight)]">
              <Chrome className="w-4 h-4 shrink-0" />
              <span>Chromium Guide (Chrome / Brave / Edge / Arc)</span>
            </div>
            <ol className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              <li>1. Download &amp; unzip <code className="font-mono text-[var(--text-primary)]">screenly-chromium.zip</code>.</li>
              <li>2. Visit <code className="font-mono text-[var(--text-primary)]">chrome://extensions</code> (or <code className="font-mono text-[var(--text-primary)]">brave://extensions</code>).</li>
              <li>3. Turn on <strong>Developer mode</strong> (top right), click <strong>Load unpacked</strong>, and select the unzipped folder.</li>
            </ol>
          </div>

          <div className="screenly-subcard p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-highlight)]">
              <Flame className="w-4 h-4 shrink-0" />
              <span>Firefox Guide</span>
            </div>
            <ol className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              <li>1. Download &amp; extract <code className="font-mono text-[var(--text-primary)]">screenly-firefox.zip</code> cleanly.</li>
              <li>2. Open <code className="font-mono text-[var(--text-primary)]">about:debugging#/runtime/this-firefox</code> in Firefox.</li>
              <li>3. Click <strong>Load Temporary Add-on</strong> and select <code className="font-mono text-[var(--text-primary)]">manifest.json</code> from the extracted folder.</li>
            </ol>
          </div>
        </div>
      </div>
      </ScrollReveal>
    </section>
  );
};
