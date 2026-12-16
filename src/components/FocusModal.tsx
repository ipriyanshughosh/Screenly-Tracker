import React, { useRef, useState } from 'react';
import { Flame, X } from 'lucide-react';
import { useModalFocusTrap } from '../shared/useModalFocusTrap';
import type { Category } from '../shared/types';

interface FocusModalProps {
  isOpen: boolean;
  categories: Category[];
  defaultMinutes: number;
  defaultBlockedIds: string[];
  onClose: () => void;
  onStart: (minutes: number, blockedCategoryIds: string[]) => void;
}

const PRESETS = [15, 25, 45, 60];

export const FocusModal: React.FC<FocusModalProps> = ({
  isOpen,
  categories,
  defaultMinutes,
  defaultBlockedIds,
  onClose,
  onStart,
}) => {
  const [minutes, setMinutes] = useState(defaultMinutes);
  const [selectedIds, setSelectedIds] = useState<string[]>(defaultBlockedIds);
  const modalRef = useRef<HTMLDivElement>(null);

  useModalFocusTrap(isOpen, modalRef, onClose);

  if (!isOpen) return null;

  const toggleCat = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Start Focus Session"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="screenly-modal-zoom screenly-modal-surface screenly-scroll w-full max-w-md max-h-[90vh] overflow-y-auto overscroll-contain rounded-[22px] p-5 sm:p-6 outline-none"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/35 flex items-center justify-center text-purple-400">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Start Focus Session</h2>
              <p className="text-xs text-zinc-400">Pomodoro timer with mindful category blocking</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-5">
          <label className="block text-xs font-medium text-zinc-400 mb-2">Session Duration</label>
          <div className="grid grid-cols-4 gap-2 mb-2.5">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMinutes(preset)}
                style={
                  minutes === preset
                    ? {
                        backgroundColor: 'rgba(168, 85, 247, 0.16)',
                        borderColor: '#A855F7',
                        color: 'var(--text-primary)',
                      }
                    : {
                        backgroundColor: 'var(--bg-subcard)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-secondary)',
                      }
                }
                className="py-2 rounded-xl text-xs font-semibold border transition-colors tabular-nums cursor-pointer"
              >
                {preset}m
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={240}
              value={minutes}
              onChange={(e) => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 25)))}
              style={{
                backgroundColor: 'var(--bg-subcard)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
              className="w-24 border rounded-lg px-3 py-1.5 text-sm tabular-nums focus:outline-none focus:border-purple-500"
            />
            <span className="text-xs text-zinc-400">minutes custom focus timer</span>
          </div>
        </div>

        <div className="mb-6">
          <label className="block text-xs font-medium text-zinc-400 mb-2">
            Block Distracting Categories
          </label>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const active = selectedIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCat(cat.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all"
                  style={{
                    backgroundColor: active ? `${cat.color}22` : 'var(--bg-subcard)',
                    borderColor: active ? `${cat.color}66` : 'var(--border-hairline)',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.06] active:scale-[0.97] transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onStart(minutes, selectedIds);
              onClose();
            }}
            className="screenly-primary-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Start {minutes}m Focus
          </button>
        </div>
      </div>
    </div>
  );
};
