import React from 'react';
import { isDecemberHolidaySeason } from '../shared/time';

interface SnowfallOverlayProps {
  enabled?: boolean;
  compact?: boolean;
}

interface FlakeSpec {
  leftPct: number;
  sizePx: number;
  opacity: number;
  durationSec: number;
  delaySec: number;
  driftAlt: boolean;
}

const FLAKES: FlakeSpec[] = [
  { leftPct: 4, sizePx: 2.5, opacity: 0.22, durationSec: 15, delaySec: -3.2, driftAlt: false },
  { leftPct: 9, sizePx: 3.5, opacity: 0.3, durationSec: 12, delaySec: -8.1, driftAlt: true },
  { leftPct: 14, sizePx: 2, opacity: 0.18, durationSec: 18, delaySec: -11.4, driftAlt: false },
  { leftPct: 19, sizePx: 3, opacity: 0.26, durationSec: 14, delaySec: -1.7, driftAlt: true },
  { leftPct: 25, sizePx: 4, opacity: 0.34, durationSec: 11, delaySec: -6.5, driftAlt: false },
  { leftPct: 31, sizePx: 2.5, opacity: 0.2, durationSec: 16, delaySec: -13.2, driftAlt: true },
  { leftPct: 37, sizePx: 3, opacity: 0.28, durationSec: 13.5, delaySec: -4.8, driftAlt: false },
  { leftPct: 43, sizePx: 2, opacity: 0.16, durationSec: 19, delaySec: -9.6, driftAlt: true },
  { leftPct: 49, sizePx: 3.5, opacity: 0.32, durationSec: 12.5, delaySec: -2.1, driftAlt: false },
  { leftPct: 55, sizePx: 2.5, opacity: 0.24, durationSec: 17, delaySec: -14.3, driftAlt: true },
  { leftPct: 61, sizePx: 4, opacity: 0.34, durationSec: 11.5, delaySec: -5.4, driftAlt: false },
  { leftPct: 66, sizePx: 2, opacity: 0.18, durationSec: 20, delaySec: -7.9, driftAlt: true },
  { leftPct: 72, sizePx: 3, opacity: 0.26, durationSec: 14.5, delaySec: -12.0, driftAlt: false },
  { leftPct: 77, sizePx: 3.5, opacity: 0.3, durationSec: 13, delaySec: -0.9, driftAlt: true },
  { leftPct: 83, sizePx: 2.5, opacity: 0.22, durationSec: 16.5, delaySec: -10.5, driftAlt: false },
  { leftPct: 88, sizePx: 3, opacity: 0.28, durationSec: 15.2, delaySec: -3.9, driftAlt: true },
  { leftPct: 93, sizePx: 2, opacity: 0.18, durationSec: 18.5, delaySec: -6.2, driftAlt: false },
  { leftPct: 97, sizePx: 3, opacity: 0.24, durationSec: 13.8, delaySec: -11.1, driftAlt: true },
];

export const SnowfallOverlay: React.FC<SnowfallOverlayProps> = ({
  enabled = true,
  compact = false,
}) => {
  if (!isDecemberHolidaySeason()) {
    return null;
  }

  const activeFlakes = compact ? FLAKES.filter((_, idx) => idx % 2 === 0) : FLAKES;

  return (
    <div
      aria-hidden="true"
      className={`screenly-snow-overlay ${enabled ? '' : 'screenly-snow-hidden'}`}
      data-testid="holiday-snowfall"
    >
      {activeFlakes.map((f, idx) => (
        <span
          key={idx}
          className={`screenly-snow-flake ${
            f.driftAlt ? 'screenly-snow-drift-b' : 'screenly-snow-drift-a'
          }`}
          style={
            {
              left: `${f.leftPct}%`,
              width: `${f.sizePx}px`,
              height: `${f.sizePx}px`,
              opacity: f.opacity,
              '--fall-duration': `${f.durationSec}s`,
              '--fall-delay': `${f.delaySec}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
