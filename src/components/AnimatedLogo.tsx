import React, { useId } from 'react';
import { isDecemberHolidaySeason } from '../shared/time';

interface AnimatedLogoProps {
  size?: 'sm' | 'md' | 'lg';
  status?: 'active' | 'paused' | 'focus';
  showHolidayHat?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AnimatedLogoProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
};

const AURA_GRADIENTS: Record<NonNullable<AnimatedLogoProps['status']>, string> = {
  active: 'from-white/15 via-blue-500/15 to-white/10',
  paused: 'from-zinc-500/10 via-zinc-600/5 to-transparent',
  focus: 'from-purple-500/30 via-fuchsia-500/18 to-blue-500/15',
};

export const AnimatedLogo: React.FC<AnimatedLogoProps> = ({
  size = 'md',
  status = 'active',
  showHolidayHat = true,
}) => {
  const capGradId = useId();
  const inHolidaySeason = isDecemberHolidaySeason();

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]}`}
    >
      {/* Soft squircle ambient halo */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 rounded-[24%] bg-gradient-to-tr ${AURA_GRADIENTS[status]} blur-md screenly-logo-aura pointer-events-none`}
      />

      {/* High-contrast crystal hourglass squircle emblem */}
      <img
        src="./assets/logo.png"
        alt="Screenly"
        className="relative z-10 w-full h-full object-contain block screenly-logo-enter drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
        draggable={false}
      />

      {/* MPV-inspired curved Santa cap perched cleanly onto the hourglass crown (symmetric enter/exit fade) */}
      {inHolidaySeason && (
        <span
          aria-hidden="true"
          className={`screenly-santa-hat screenly-santa-hat-wrap absolute inset-0 w-full h-full pointer-events-none z-20 ${
            showHolidayHat ? '' : 'screenly-santa-hat-hidden'
          }`}
        >
          <svg
            viewBox="0 0 100 100"
            className="screenly-logo-enter w-full h-full overflow-visible drop-shadow-[0_2px_4px_rgba(0,0,0,0.42)]"
          >
            <defs>
              <linearGradient id={capGradId} x1="20%" y1="0%" x2="88%" y2="100%">
                <stop offset="0%" stopColor="#EF4444" />
                <stop offset="55%" stopColor="#DC2626" />
                <stop offset="100%" stopColor="#991B1B" />
              </linearGradient>
            </defs>

            {/* Draped crimson velvet cap curving down the right shoulder */}
            <path
              d="M 22 14 C 24 -18, 58 -24, 78 -7 C 91 5, 96 28, 92 43 C 85 44, 81 31, 75 18 C 60 11, 37 9, 22 14 Z"
              fill={`url(#${capGradId})`}
            />

            {/* Subtle cloth fold creases & top sheen */}
            <path
              d="M 65 -5 C 74 7, 79 20, 84 33"
              fill="none"
              stroke="rgba(100, 6, 12, 0.42)"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M 74 -3 C 83 9, 87 23, 88 37"
              fill="none"
              stroke="rgba(100, 6, 12, 0.36)"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M 30 2 C 37 -12, 55 -15, 67 -10"
              fill="none"
              stroke="rgba(255, 228, 230, 0.28)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />

            {/* Unified scalloped fur brim shadow rim + plush white wool cuff hugging hourglass crown */}
            <path
              d="M 17 15 C 16 10, 22 7, 27 8 C 31 3, 39 3, 44 6 C 50 2, 59 3, 63 8 C 70 6, 77 9, 79 15 C 83 18, 81 24, 75 24 C 70 26, 63 24, 59 20 C 53 23, 45 22, 41 19 C 35 22, 27 22, 23 19 C 18 20, 15 18, 17 15 Z"
              fill="#CBD5E1"
              transform="translate(0, 1.5)"
            />
            <path
              d="M 17 15 C 16 10, 22 7, 27 8 C 31 3, 39 3, 44 6 C 50 2, 59 3, 63 8 C 70 6, 77 9, 79 15 C 83 18, 81 24, 75 24 C 70 26, 63 24, 59 20 C 53 23, 45 22, 41 19 C 35 22, 27 22, 23 19 C 18 20, 15 18, 17 15 Z"
              fill="#F8FAFC"
            />

            {/* Fluffy pom-pom */}
            <circle cx="90" cy="43.5" r="7.2" fill="#CBD5E1" />
            <circle cx="90" cy="42.3" r="7" fill="#FFFFFF" />
          </svg>
        </span>
      )}
    </div>
  );
};
