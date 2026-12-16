import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Traps keyboard Tab focus inside an open modal dialog, locks background page
 * scrolling while open, closes cleanly on Escape, and restores trigger focus on exit.
 */
export function useModalFocusTrap(
  isOpen: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onClose?: () => void,
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevActive = document.activeElement as HTMLElement | null;
    const container = containerRef.current;

    const rootEl = document.documentElement;
    const bodyEl = document.body;
    const prevRootOverflow = rootEl.style.overflow;
    const prevBodyOverflow = bodyEl.style.overflow;
    const prevBodyPaddingRight = bodyEl.style.paddingRight;
    const scrollbarGap = window.innerWidth - rootEl.clientWidth;

    rootEl.style.overflow = 'hidden';
    bodyEl.style.overflow = 'hidden';
    if (scrollbarGap > 0) {
      bodyEl.style.paddingRight = `${scrollbarGap}px`;
    }

    // Move initial focus inside dialog so Tab/Escape start inside the modal
    const focusTimer = setTimeout(() => {
      const root = containerRef.current;
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length > 0 && !root.contains(document.activeElement)) {
        focusables[0].focus();
      } else if (!root.contains(document.activeElement)) {
        root.focus();
      }
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab') return;

      const root = containerRef.current;
      if (!root) return;
      const hasLayout = root.getClientRects().length > 0;
      const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => {
          if (el.closest('[hidden], [aria-hidden="true"]')) return false;
          if (!hasLayout) {
            const st = window.getComputedStyle(el);
            return st.display !== 'none' && st.visibility !== 'hidden';
          }
          return el.offsetParent !== null || el.getClientRects().length > 0;
        },
      );
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!current || current === first || !root.contains(current)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!current || current === last || !root.contains(current)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      rootEl.style.overflow = prevRootOverflow;
      bodyEl.style.overflow = prevBodyOverflow;
      bodyEl.style.paddingRight = prevBodyPaddingRight;
      if (prevActive && typeof prevActive.focus === 'function' && container !== prevActive) {
        try {
          prevActive.focus();
        } catch {
          // Ignore unmounted trigger
        }
      }
    };
  }, [isOpen, containerRef]);
}
