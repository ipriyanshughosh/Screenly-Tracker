import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import type { CategoryDef } from '../data/screenlyData';

interface PortalCategoryMenuProps {
  categories: CategoryDef[];
  selectedId: string;
  onSelect: (categoryId: string) => void;
  compact?: boolean;
}

export const PortalCategoryMenu: React.FC<PortalCategoryMenuProps> = ({
  categories,
  selectedId,
  onSelect,
  compact = false,
}) => {
  const active = categories.find((c) => c.id === selectedId) ?? categories[categories.length - 1];
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; flipUp: boolean }>({
    top: 0,
    left: 0,
    flipUp: false,
  });

  useEffect(() => {
    if (!open || !triggerRef.current) return;

    const updatePosition = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const menuHeight = 250;
      const menuWidth = 216;
      const spaceBelow = window.innerHeight - rect.bottom;
      const flipUp = spaceBelow < menuHeight + 16 && rect.top > menuHeight;
      const top = flipUp ? Math.max(12, rect.top - 6) : Math.min(window.innerHeight - 16, rect.bottom + 6);
      const left = Math.min(Math.max(12, rect.left), window.innerWidth - menuWidth - 12);
      setCoords({ top, left, flipUp });
    };

    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleScrollResize = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollResize);
    window.addEventListener('scroll', handleScrollResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollResize);
      window.removeEventListener('scroll', handleScrollResize, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-full border transition-all cursor-pointer select-none max-w-full ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`}
        style={{
          backgroundColor: `${active.color}18`,
          borderColor: `${active.color}40`,
          color: 'var(--text-primary)',
        }}
        title="Click to recategorize site"
      >
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: active.color }}
        />
        <span className="truncate font-medium max-w-[148px]">{active.name}</span>
        <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label="Recategorize Domain"
            onWheel={(e) => e.stopPropagation()}
            className="screenly-popover-surface screenly-popover-enter fixed z-[9999] w-[220px] rounded-2xl overflow-hidden p-1.5"
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform: coords.flipUp ? 'translateY(-100%)' : 'translateY(0)',
            }}
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Recategorize Domain
            </div>
            <div className="max-h-[220px] overflow-y-auto screenly-scroll space-y-0.5 pr-1">
              {categories.map((cat) => {
                const isSelected = cat.id === selectedId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelect(cat.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] font-semibold'
                        : 'hover:bg-[var(--bg-control-hover)]'
                    }`}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[var(--accent-color)]" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
