import React from 'react';
import { formatDuration } from '../shared/time';

interface ProgressRingProps {
  usedSeconds: number;
  limitSeconds: number | null;
  size?: number;
  strokeWidth?: number;
  paused?: boolean;
  compact?: boolean;
}

export function getLimitStatusInfo(
  usedSeconds: number,
  limitSeconds: number | null,
  paused?: boolean,
): {
  label: string;
  color: string;
  bg: string;
  border: string;
  ratio: number;
  remainingSeconds: number;
  isOver: boolean;
} {
  if (paused) {
    return {
      label: 'Paused',
      color: '#A1A1AA',
      bg: 'rgba(113,113,122,0.14)',
      border: 'rgba(113,113,122,0.32)',
      ratio: limitSeconds && limitSeconds > 0 ? Math.min(1, usedSeconds / limitSeconds) : 0,
      remainingSeconds: limitSeconds ? Math.max(0, limitSeconds - usedSeconds) : 0,
      isOver: Boolean(limitSeconds && usedSeconds > limitSeconds),
    };
  }

  if (!limitSeconds || limitSeconds <= 0) {
    const ambientRatio =
      usedSeconds > 0 ? Math.max(0.2, Math.min(0.88, usedSeconds / (4 * 3600))) : 0.08;
    return {
      label: 'Active Tracking',
      color: 'var(--accent-color, #3B82F6)',
      bg: 'var(--accent-soft, rgba(59,130,246,0.14))',
      border: 'color-mix(in srgb, var(--accent-color, #3B82F6) 35%, transparent)',
      ratio: ambientRatio,
      remainingSeconds: 0,
      isOver: false,
    };
  }

  const ratio = usedSeconds / limitSeconds;
  const isOver = usedSeconds > limitSeconds;
  const remainingSeconds = Math.max(0, limitSeconds - usedSeconds);

  if (isOver) {
    return {
      label: 'Over limit',
      color: '#EF4444',
      bg: 'rgba(239,68,68,0.14)',
      border: 'rgba(239,68,68,0.36)',
      ratio: 1,
      remainingSeconds: 0,
      isOver: true,
    };
  }

  if (ratio >= 0.8) {
    return {
      label: 'Near limit',
      color: '#F59E0B',
      bg: 'rgba(245,158,11,0.14)',
      border: 'rgba(245,158,11,0.36)',
      ratio,
      remainingSeconds,
      isOver: false,
    };
  }

  return {
    label: 'Locked in',
    color: '#10B981',
    bg: 'rgba(16,185,129,0.14)',
    border: 'rgba(16,185,129,0.35)',
    ratio,
    remainingSeconds,
    isOver: false,
  };
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  usedSeconds,
  limitSeconds,
  size = 112,
  strokeWidth = 8,
  paused = false,
  compact = false,
}) => {
  const isUnlimited = !limitSeconds || limitSeconds <= 0;
  const status = getLimitStatusInfo(usedSeconds, limitSeconds, paused);
  const pad = 3;
  const radius = (size - strokeWidth - pad * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedRatio = Math.max(0, Math.min(1, status.ratio));
  const strokeDashoffset = circumference * (1 - clampedRatio);

  const centerPrimary = isUnlimited
    ? formatDuration(usedSeconds)
    : status.isOver
      ? `+${formatDuration(usedSeconds - limitSeconds)}`
      : formatDuration(status.remainingSeconds);

  const centerSub = isUnlimited
    ? 'tracked'
    : status.isOver
      ? 'over limit'
      : 'left';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 overflow-visible">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--ring-track)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={status.color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{
            transition: 'stroke-dashoffset 440ms cubic-bezier(0.22, 1, 0.36, 1), stroke 220ms ease',
            filter: status.color.startsWith('#')
              ? `drop-shadow(0 0 6px ${status.color}44)`
              : 'drop-shadow(0 0 6px color-mix(in srgb, var(--accent-color, #3B82F6) 32%, transparent))',
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span
          className={`font-semibold text-white tabular-nums leading-tight ${
            compact ? 'text-[14px]' : 'text-[20px]'
          }`}
        >
          {centerPrimary}
        </span>
        <span
          className={`${compact ? 'text-[10px]' : 'text-[11px]'} leading-tight mt-0.5 font-medium`}
          style={{
            color: isUnlimited && !paused ? 'var(--accent-color, #3B82F6)' : 'var(--text-muted)',
          }}
        >
          {centerSub}
        </span>
      </div>
    </div>
  );
};
