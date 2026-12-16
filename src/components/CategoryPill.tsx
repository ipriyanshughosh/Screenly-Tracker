import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import type { Category } from '../shared/types';

interface CategoryPillProps {
  category: Category;
  categories?: Category[];
  editable?: boolean;
  compact?: boolean;
  onSelectCategory?: (categoryId: string) => void;
}

interface MenuCoords {
  top: number;
  left: number;
  maxListHeight: number;
  openUpward: boolean;
}

export const CategoryPill: React.FC<CategoryPillProps> = ({
  category,
  categories = [],
  editable = false,
  compact = false,
  onSelectCategory,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 220;
    const headerReserve = 36;
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 10);
    const spaceAbove = Math.max(0, rect.top - 10);
    const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;
    const availableSpace = Math.max(120, Math.min(276, openUpward ? spaceAbove : spaceBelow));
    const estimatedHeight = Math.min(availableSpace, headerReserve + categories.length * 32 + 12);
    const maxListHeight = Math.max(96, estimatedHeight - headerReserve - 10);

    const left = Math.max(
      10,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 10),
    );
    const top = openUpward
      ? Math.max(8, rect.top - estimatedHeight - 6)
      : Math.min(Math.max(8, window.innerHeight - estimatedHeight - 8), rect.bottom + 6);

    setCoords({ top, left, maxListHeight, openUpward });
  }, [categories.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onResize = () => {
      updatePosition();
    };
    const onScroll = (e: Event) => {
      const target = e.target;
      // Never close when scrolling inside the dropdown list itself
      if (target instanceof Node && menuRef.current?.contains(target)) {
        return;
      }
      if (target instanceof Node && triggerRef.current && target.contains(triggerRef.current)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={!editable}
        onClick={() => editable && setOpen((prev) => !prev)}
        title={editable ? 'Click to recategorize domain' : category.name}
        aria-haspopup={editable ? 'menu' : undefined}
        aria-expanded={editable ? open : undefined}
        className={`inline-flex items-center gap-1 rounded-full border transition-all duration-150 shrink-0 ${
          compact ? 'px-2 py-0.5 text-[10px] leading-tight' : 'px-2.5 py-0.5 text-[11px]'
        } font-medium ${
          editable
            ? 'cursor-pointer hover:brightness-125 active:scale-[0.96]'
            : 'cursor-default'
        }`}
        style={{
          backgroundColor: `${category.color}18`,
          borderColor: `${category.color}38`,
          color: category.color,
        }}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: category.color }}
        />
        <span className={compact ? 'truncate max-w-[116px]' : 'truncate max-w-[132px]'}>
          {category.name}
        </span>
        {editable && <ChevronDown className="w-2.5 h-2.5 opacity-75 shrink-0" />}
      </button>

      {editable &&
        open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            onWheel={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 220,
              transformOrigin: coords.openUpward ? 'bottom right' : 'top right',
            }}
            className="screenly-popover-enter screenly-popover-surface z-[9999] rounded-2xl overflow-hidden p-1.5"
          >
            <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Assign Category
            </div>
            <div
              role="presentation"
              style={{ maxHeight: coords.maxListHeight }}
              className="screenly-popover-scroll overscroll-contain overflow-y-auto flex flex-col gap-0.5 pr-1 pb-1"
            >
              {categories.map((cat) => {
                const active = cat.id === category.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectCategory?.(cat.id);
                      setOpen(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-white/10 text-white'
                        : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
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
