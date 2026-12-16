import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Maximize2, X } from 'lucide-react';
import { SCREENSHOTS } from '../data/screenlyData';
import { ScrollReveal } from './ScrollReveal';
export const ShowcaseGallery: React.FC = () => {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const rootEl = document.documentElement;
    const bodyEl = document.body;
    const prevRoot = rootEl.style.overflow;
    const prevBody = bodyEl.style.overflow;
    rootEl.style.overflow = 'hidden';
    bodyEl.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIdx(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIdx((i) => (i === null ? null : (i + 1) % SCREENSHOTS.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIdx((i) =>
          i === null ? null : (i - 1 + SCREENSHOTS.length) % SCREENSHOTS.length,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      rootEl.style.overflow = prevRoot;
      bodyEl.style.overflow = prevBody;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxIdx]);

  return (
    <section id="showcase" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <ScrollReveal>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-highlight)] block mb-2">
              04 · Visual Showcase
            </span>
            <div className="flex items-center gap-2.5">
              <ImageIcon className="w-5 h-5 text-[var(--accent-highlight)]" />
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
                Core Highlights
              </h2>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {SCREENSHOTS.map((shot, idx) => (
            <button
              key={shot.id}
              type="button"
              onClick={() => setLightboxIdx(idx)}
              className="screenly-card text-left overflow-hidden flex flex-col cursor-pointer group hover:border-[var(--border-hairline-strong)]"
            >
              <div className="relative aspect-[16/10] w-full bg-[#060908] overflow-hidden border-b border-[var(--border-hairline)]">
                <img
                  src={shot.src}
                  alt={shot.title}
                  className="w-full h-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                />
                <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-lg bg-black/70 backdrop-blur text-white inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="p-3.5">
                <div className="text-sm font-semibold text-[var(--text-primary)]">{shot.title}</div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-1">
                  {shot.caption}
                </p>
              </div>
            </button>
          ))}
        </div>
      </ScrollReveal>

      {/* Screenshot Lightbox (portaled outside ScrollReveal transform) */}
      {lightboxIdx !== null &&
        SCREENSHOTS[lightboxIdx] &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] bg-black/84 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
            onClick={() => setLightboxIdx(null)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="screenly-modal-surface screenly-modal-zoom max-w-5xl w-full mx-auto rounded-3xl overflow-hidden flex flex-col max-h-[92vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[var(--border-hairline)] shrink-0">
                <h4 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  {SCREENSHOTS[lightboxIdx].title}
                </h4>
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  className="screenly-glass-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                  aria-label="Close Screenshot"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-4 overflow-y-auto screenly-scroll flex-1 overscroll-contain">
                <div className="rounded-2xl overflow-hidden bg-black border border-[var(--border-hairline)]">
                  <img
                    src={SCREENSHOTS[lightboxIdx].src}
                    alt={SCREENSHOTS[lightboxIdx].title}
                    className="w-full max-h-[68vh] object-contain mx-auto"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {SCREENSHOTS[lightboxIdx].caption}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIdx(
                          (lightboxIdx - 1 + SCREENSHOTS.length) % SCREENSHOTS.length,
                        )
                      }
                      className="screenly-glass-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                      aria-label="Previous Screenshot"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxIdx((lightboxIdx + 1) % SCREENSHOTS.length)}
                      className="screenly-glass-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                      aria-label="Next Screenshot"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
};
