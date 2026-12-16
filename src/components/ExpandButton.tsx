import React from 'react';
import { Maximize2 } from 'lucide-react';

interface ExpandButtonProps {
  onClick: () => void;
  label: string;
}

export const ExpandButton: React.FC<ExpandButtonProps> = ({ onClick, label }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Expand ${label}`}
      title={`Expand ${label}`}
      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-white bg-white/[0.03] hover:bg-white/[0.09] border border-white/[0.06] hover:border-white/[0.14] active:scale-95 transition-all duration-150 cursor-pointer shrink-0"
    >
      <Maximize2 className="w-3.5 h-3.5" />
    </button>
  );
};
