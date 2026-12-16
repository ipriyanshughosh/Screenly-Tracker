import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface SlidingTabItem<T extends string> {
  id: T;
  label: React.ReactNode;
  mobileLabel?: React.ReactNode;
  icon?: React.ReactNode;
}

interface SlidingTabsProps<T extends string> {
  items: ReadonlyArray<SlidingTabItem<T>>;
  value: T;
  onChange: (next: T) => void;
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string;
}

export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  className = '',
  buttonClassName = '',
  ariaLabel,
}: SlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, ready: false });

  const measure = useCallback(() => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    setPill({
      left: activeBtn.offsetLeft,
      top: activeBtn.offsetTop,
      width: activeBtn.offsetWidth,
      height: activeBtn.offsetHeight,
      ready: activeBtn.offsetWidth > 0,
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();
    const el = containerRef.current;
    if (!el) return;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative p-1 rounded-2xl border border-[var(--border-hairline)] gap-1 ${className}`}
      style={{ backgroundColor: 'var(--bg-segmented)' }}
    >
      {/* Gliding GPU-composited active indicator pill */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 rounded-xl shadow-sm"
        style={{
          backgroundColor: 'var(--bg-segmented-active)',
          border: '1px solid var(--border-hairline)',
          width: `${pill.width}px`,
          height: `${pill.height}px`,
          transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
          opacity: pill.ready ? 1 : 0,
          transition:
            'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1), height 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease',
        }}
      />

      {items.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              btnRefs.current[tab.id] = node;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap min-w-0 ${
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            } ${buttonClassName}`}
          >
            {tab.icon}
            {tab.mobileLabel ? (
              <>
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden truncate">{tab.mobileLabel}</span>
              </>
            ) : (
              <span className="truncate">{tab.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
