export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  ariaLabel?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  ariaLabel,
}: SegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative inline-grid items-center rounded-xl border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] select-none ${
        size === 'sm' ? 'p-[3px]' : 'p-1'
      }`}
      style={{
        backgroundColor: 'var(--bg-segmented)',
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      {/* Gliding GPU-composited active pill */}
      <div
        aria-hidden="true"
        className={`absolute top-1 bottom-1 left-1 rounded-[9px] border border-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_8px_rgba(0,0,0,0.22)] pointer-events-none`}
        style={{
          backgroundColor: 'var(--bg-segmented-active)',
          width: `calc((100% - ${size === 'sm' ? '6px' : '8px'}) / ${options.length})`,
          top: size === 'sm' ? '3px' : '4px',
          bottom: size === 'sm' ? '3px' : '4px',
          left: size === 'sm' ? '3px' : '4px',
          transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
          transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 font-medium transition-colors duration-150 cursor-pointer text-center whitespace-nowrap ${
              size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'
            } ${active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
