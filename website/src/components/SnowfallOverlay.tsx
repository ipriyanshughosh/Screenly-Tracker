import React from 'react';
import { isDecemberHolidaySeason } from '../data/screenlyData';

const FLAKES = [
  { leftPct: 4, sizePx: 2.5, opacity: 0.22, durationSec: 15, delaySec: -3.2, driftAlt: false },
  { leftPct: 12, sizePx: 3.5, opacity: 0.28, durationSec: 12, delaySec: -8.1, driftAlt: true },
  { leftPct: 20, sizePx: 2, opacity: 0.18, durationSec: 18, delaySec: -11.4, driftAlt: false },
  { leftPct: 29, sizePx: 3, opacity: 0.26, durationSec: 14, delaySec: -1.7, driftAlt: true },
  { leftPct: 38, sizePx: 3.5, opacity: 0.3, durationSec: 11.5, delaySec: -6.5, driftAlt: false },
  { leftPct: 48, sizePx: 2.5, opacity: 0.2, durationSec: 16, delaySec: -13.2, driftAlt: true },
  { leftPct: 57, sizePx: 3, opacity: 0.26, durationSec: 13.5, delaySec: -4.8, driftAlt: false },
  { leftPct: 67, sizePx: 2, opacity: 0.16, durationSec: 19, delaySec: -9.6, driftAlt: true },
  { leftPct: 76, sizePx: 3.5, opacity: 0.28, durationSec: 12.5, delaySec: -2.1, driftAlt: false },
  { leftPct: 86, sizePx: 2.5, opacity: 0.22, durationSec: 17, delaySec: -14.3, driftAlt: true },
  { leftPct: 94, sizePx: 3, opacity: 0.24, durationSec: 13, delaySec: -0.9, driftAlt: false },
];

export const SnowfallOverlay: React.FC = () => {
  if (!isDecemberHolidaySeason()) {
    return null;
  }

  return (
    <div aria-hidden="true" className="screenly-snow-overlay">
      {FLAKES.map((f, idx) => (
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
