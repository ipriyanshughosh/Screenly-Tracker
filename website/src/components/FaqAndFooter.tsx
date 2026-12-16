import React, { useState } from 'react';
import { ArrowUp, ChevronDown, ExternalLink, Lock } from 'lucide-react';
import { FAQ_ITEMS } from '../data/screenlyData';
import { ScrollReveal } from './ScrollReveal';
import { WebsiteLogo } from './WebsiteLogo';

export const FaqAndFooter: React.FC = () => {
  // All FAQs closed by default; opening one cleanly closes any previous open item
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  };

  return (
    <>
      <section id="faq" className="max-w-[920px] mx-auto px-4 sm:px-6 py-14 sm:py-18">
        <ScrollReveal>
          <div className="mb-7 text-center">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-color)] block mb-2">
            06 · Questions
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className="screenly-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenIdx((prev) => (prev === idx ? null : idx))}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                  aria-expanded={isOpen}
                >
                  <span className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-[var(--text-muted)] transition-transform duration-300 ${
                      isOpen ? 'rotate-180 text-[var(--accent-color)]' : ''
                    }`}
                  />
                </button>

                {/* Smooth CSS Grid expand/collapse transition */}
                <div className="screenly-accordion-panel" data-open={isOpen ? 'true' : 'false'}>
                  <div className="screenly-accordion-inner">
                    <div className="px-5 pb-4 pt-2 text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)] border-t border-[var(--border-hairline)]/60">
                      {item.a}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </ScrollReveal>
      </section>

      <footer className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-4 pb-16 sm:pb-12">
        <div className="screenly-card p-6 sm:p-10 text-center flex flex-col items-center gap-4 mb-8">
          <WebsiteLogo size="lg" />
          <h3 className="text-xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            <span className="screenly-wordmark mr-1.5">Screenly</span>· Own Your Attention
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md">
            Minimal, private, and built to stay strictly offline on your browser.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
            <a
              href="#install"
              className="screenly-primary-btn px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold"
            >
              Download Screenly
            </a>
            <a
              href="https://github.com/ipriyanshughosh/Screenly-Tracker"
              target="_blank"
              rel="noopener noreferrer"
              className="screenly-glass-btn px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <span>GitHub Source</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={scrollToTop}
              className="screenly-glass-btn px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Back to Top</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="pt-2 pb-4 text-center select-none flex flex-col items-center gap-1.5">
          <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] leading-relaxed max-w-2xl text-center">
            <Lock
              className="inline-block w-3.5 h-3.5 text-emerald-500 align-[-2px] mr-1.5"
              aria-hidden="true"
            />
            <span>
              100% Local &amp; Privacy-First — No data is ever sent to the cloud. All tracking logs
              and preferences remain strictly on your device.
            </span>
          </p>
          <span className="screenly-signature inline-flex items-center gap-1 text-xs font-medium tracking-tight">
            <span>Made With</span>
            <span className="screenly-signature-heart text-rose-500/90" aria-label="love">
              ❤️
            </span>
            <span>
              By{' '}
              <a
                href="https://priyanshughosh.pages.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-current/30 underline-offset-2 hover:text-[var(--text-primary)] hover:decoration-current/60 transition-colors"
              >
                Priyanshu Ghosh
              </a>
            </span>
          </span>
        </div>
      </footer>
    </>
  );
};
