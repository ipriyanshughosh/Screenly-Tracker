import React, { useEffect, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';

interface RefreshButtonProps {
  onRefresh: () => Promise<void>;
  compact?: boolean;
  showSyncedLabel?: boolean;
}

export const RefreshButton: React.FC<RefreshButtonProps> = ({
  onRefresh,
  compact = false,
  showSyncedLabel = false,
}) => {
  const [rotations, setRotations] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [justSynced, setJustSynced] = useState(false);

  useEffect(() => {
    if (!justSynced) return;
    const t = setTimeout(() => setJustSynced(false), 1800);
    return () => clearTimeout(t);
  }, [justSynced]);

  const handleClick = async () => {
    if (syncing) return;
    setSyncing(true);
    setRotations((r) => r + 1);
    try {
      await onRefresh();
      setJustSynced(true);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleClick}
        disabled={syncing}
        title={justSynced ? 'Synced just now' : 'Sync active session now'}
        aria-label="Sync active session now"
        className={`screenly-glass-btn inline-flex items-center justify-center rounded-full cursor-pointer text-zinc-300 hover:text-white ${
          compact ? 'w-7 h-7' : 'h-8 px-2.5 gap-1.5'
        }`}
      >
        <RefreshCw
          className="w-3.5 h-3.5"
          style={{
            transform: `rotate(${rotations * 360}deg)`,
            transition: 'transform 1200ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
        {!compact && showSyncedLabel && (
          <span className="text-[11px] font-medium">
            {justSynced ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Check className="w-3 h-3" />
                Synced
              </span>
            ) : (
              'Sync'
            )}
          </span>
        )}
      </button>

      {compact && justSynced && (
        <span
          className="screenly-popover-enter absolute right-0 top-full mt-1.5 px-2 py-0.5 rounded-full bg-[#1C1C1E]/95 border border-white/[0.12] text-[10px] font-medium text-emerald-400 shadow-lg pointer-events-none whitespace-nowrap z-50"
        >
          Synced
        </span>
      )}
    </div>
  );
};
