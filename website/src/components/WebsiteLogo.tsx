import React, { useId } from 'react';
import { isDecemberHolidaySeason } from '../data/screenlyData';

interface WebsiteLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  status?: 'active' | 'paused' | 'focus';
}

const SIZE_CLASSES: Record<NonNullable<WebsiteLogoProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16 sm:w-20 sm:h-20',
};

const AURA_GRADIENTS: Record<NonNullable<WebsiteLogoProps['status']>, string> = {
  active: 'from-[#7D39EB]/35 via-[#C6FF33]/18 to-transparent',
  paused: 'from-zinc-500/15 via-zinc-600/5 to-transparent',
  focus: 'from-[#7D39EB]/45 via-purple-400/25 to-[#C6FF33]/15',
};

export const WebsiteLogo: React.FC<WebsiteLogoProps> = ({
  size = 'md',
  status = 'active',
}) => {
  const capGradId = useId();
  const inHolidaySeason = isDecemberHolidaySeason();

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]}`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-0 rounded-[24%] bg-gradient-to-tr ${AURA_GRADIENTS[status]} blur-md screenly-logo-aura pointer-events-none`}
      />

      <img
        src="./assets/logo.png"
        alt="Screenly"
        className="relative z-10 w-full h-full object-contain block screenly-logo-enter drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
        draggable={false}
      />

      {inHolidaySeason && (
        <span
          aria-hidden="true"
          className="screenly-santa-hat-wrap absolute inset-0 w-full h-full pointer-events-none z-20"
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
            <path
              d="M 22 14 C 24 -18, 58 -24, 78 -7 C 91 5, 96 28, 92 43 C 85 44, 81 31, 75 18 C 60 11, 37 9, 22 14 Z"
              fill={`url(#${capGradId})`}
            />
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
            <path
              d="M 17 15 C 16 10, 22 7, 27 8 C 31 3, 39 3, 44 6 C 50 2, 59 3, 63 8 C 70 6, 77 9, 79 15 C 83 18, 81 24, 75 24 C 70 26, 63 24, 59 20 C 53 23, 45 22, 41 19 C 35 22, 27 22, 23 19 C 18 20, 15 18, 17 15 Z"
              fill="#CBD5E1"
              transform="translate(0, 1.5)"
            />
            <path
              d="M 17 15 C 16 10, 22 7, 27 8 C 31 3, 39 3, 44 6 C 50 2, 59 3, 63 8 C 70 6, 77 9, 79 15 C 83 18, 81 24, 75 24 C 70 26, 63 24, 59 20 C 53 23, 45 22, 41 19 C 35 22, 27 22, 23 19 C 18 20, 15 18, 17 15 Z"
              fill="#F8FAFC"
            />
            <circle cx="90" cy="43.5" r="7.2" fill="#CBD5E1" />
            <circle cx="90" cy="42.3" r="7" fill="#FFFFFF" />
          </svg>
        </span>
      )}
    </div>
  );
};
