import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp } from 'lucide-react';
import { WebsiteLogo } from './WebsiteLogo';

const AnimatedDotsIcon: React.FC<{ open: boolean }> = ({ open }) => (
  <svg
    viewBox="0 0 18 18"
    className="w-4 h-4 overflow-visible"
    aria-hidden="true"
  >
    <circle
      cx="9"
      cy="4"
      r="1.45"
      fill="currentColor"
      style={{
        transform: open ? 'translateX(-3.2px)' : 'translateX(0)',
        transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    />
    <circle
      cx="9"
      cy="9"
      r="1.45"
      fill={open ? 'var(--accent-highlight)' : 'currentColor'}
      style={{
        transform: open ? 'scale(1.15)' : 'scale(1)',
        transformOrigin: '9px 9px',
        transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), fill 200ms ease',
      }}
    />
    <circle
      cx="9"
      cy="14"
      r="1.45"
      fill="currentColor"
      style={{
        transform: open ? 'translateX(3.2px)' : 'translateX(0)',
        transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    />
  </svg>
);

const SECTION_ITEMS = [
  { id: 'top', num: '00', label: 'Overview' },
  { id: 'live-demo', num: '01', label: 'Interactive Demo' },
  { id: 'features', num: '02', label: 'Overview & Classifier' },
  { id: 'privacy', num: '03', label: 'Privacy Guarantee' },
  { id: 'showcase', num: '04', label: 'Screenshots' },
  { id: 'install', num: '05', label: 'Install & Source' },
  { id: 'faq', num: '06', label: 'FAQ' },
];

export const Navbar: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [showFloatingDock, setShowFloatingDock] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<'header' | 'dock'>('header');
  const [coords, setCoords] = useState<{ top: number; right: number; bottom?: number }>({
    top: 64,
    right: 16,
  });

  const headerDotsRef = useRef<HTMLButtonElement | null>(null);
  const dockDotsRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const nearBottom =
        window.innerHeight + y >= document.documentElement.scrollHeight - 130;
      setShowFloatingDock(y > 320 && !nearBottom);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const updatePos = () => {
      const btn = menuAnchor === 'dock' ? dockDotsRef.current : headerDotsRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const right = Math.max(12, window.innerWidth - rect.right);
      if (menuAnchor === 'dock') {
        setCoords({
          top: 0,
          bottom: window.innerHeight - rect.top + 10,
          right,
        });
      } else {
        setCoords({
          top: rect.bottom + 8,
          right,
        });
      }
    };

    updatePos();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        headerDotsRef.current?.contains(target) ||
        dockDotsRef.current?.contains(target)
      ) {
        return;
      }
      setMenuOpen(false);
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', updatePos);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', updatePos);
    };
  }, [menuOpen, menuAnchor]);

  const jumpTo = (id: string) => {
    setMenuOpen(false);
    if (id === 'top') {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      <header className="relative z-30 border-b border-[var(--border-hairline)]">
        <div className="max-w-[1320px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <a href="#top" className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <WebsiteLogo size="sm" />
            <span className="screenly-wordmark text-[13px] min-[375px]:text-base sm:text-lg text-[var(--text-primary)] whitespace-nowrap">
              Screenly
            </span>
          </a>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="#install"
              className="screenly-primary-btn h-8 px-3 sm:px-4 rounded-full inline-flex items-center text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Get Screenly
            </a>

            <button
              ref={headerDotsRef}
              type="button"
              onClick={() => {
                setMenuAnchor('header');
                setMenuOpen((o) => (menuAnchor === 'header' ? !o : true));
              }}
              className="screenly-glass-btn w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Quick Navigation Menu"
              aria-expanded={menuOpen && menuAnchor === 'header'}
              title="Menu & Theme Palette"
            >
              <AnimatedDotsIcon open={menuOpen && menuAnchor === 'header'} />
            </button>
          </div>
        </div>
      </header>

      {/* Discreet Floating Dock when scrolled (auto-hides cleanly over footer) */}
      <div
        className={`fixed bottom-4 right-4 z-40 inline-flex items-center gap-1.5 p-1.5 rounded-full screenly-popover-surface transition-all duration-300 ${
          showFloatingDock
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <button
          ref={dockDotsRef}
          type="button"
          onClick={() => {
            setMenuAnchor('dock');
            setMenuOpen((o) => (menuAnchor === 'dock' ? !o : true));
          }}
          className="screenly-glass-btn h-8 px-2.5 rounded-full inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
          aria-label="Open Sections Menu"
        >
          <AnimatedDotsIcon open={menuOpen && menuAnchor === 'dock'} />
          <span className="hidden sm:inline">Menu</span>
        </button>

        <button
          type="button"
          onClick={() => jumpTo('top')}
          className="screenly-primary-btn h-8 px-3 rounded-full inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
          aria-label="Scroll to Top"
        >
          <ArrowUp className="w-3.5 h-3.5" />
          <span>Top</span>
        </button>
      </div>

      {/* Portal Three-Dots Quick Navigation */}
      {menuOpen &&
        createPortal(
          <div
            ref={popoverRef}
            className="screenly-popover-surface screenly-popover-enter fixed z-[9999] w-64 rounded-2xl p-2"
            style={{
              right: `${coords.right}px`,
              ...(menuAnchor === 'dock'
                ? { bottom: `${coords.bottom}px` }
                : { top: `${coords.top}px` }),
            }}
          >
            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Navigate Sections
            </div>
            <div className="space-y-0.5">
              {SECTION_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpTo(item.id)}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <span className="font-mono text-[10px] font-bold text-[var(--accent-highlight)]">
                    {item.num}
                  </span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <div className="mt-1.5 pt-1.5 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => jumpTo('top')}
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] flex items-center justify-between cursor-pointer"
              >
                <span>Back to Top</span>
                <ArrowUp className="w-3.5 h-3.5 text-[var(--accent-highlight)]" />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
