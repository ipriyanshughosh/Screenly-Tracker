import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Calendar,
  Check,
  Download,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { buildSinglePageImagePdf } from '../../shared/pdfExport';
import {
  computeReportCardMetrics,
  type ReportCardMetrics,
  type ReportCardPreset,
} from '../../shared/reportCard';
import { ACCENT_PRESETS } from '../../shared/constants';
import { addDays, formatDuration } from '../../shared/time';
import type { DailyRecord, DomainMeta, TrackerSettings } from '../../shared/types';
import { useModalFocusTrap } from '../../shared/useModalFocusTrap';

interface ReportCardModalProps {
  isOpen: boolean;
  todayKey: string;
  recordsMap: Record<string, DailyRecord>;
  domainMeta: Record<string, DomainMeta>;
  settings: TrackerSettings;
  onClose: () => void;
}

const PRESET_OPTIONS: Array<{ value: ReportCardPreset; label: string }> = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
  { value: 'custom', label: 'Custom' },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 3 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

function loadLogoImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function renderReportCardCanvas(
  metrics: ReportCardMetrics,
  accentHex: string,
  maskDomains: boolean,
): Promise<HTMLCanvasElement> {
  const W = 1200;
  const H = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  // Pitch-black Obsidian background
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient radial glow
  const glow = ctx.createRadialGradient(W * 0.84, H * 0.09, 20, W * 0.84, H * 0.09, 520);
  glow.addColorStop(0, `${accentHex}33`);
  glow.addColorStop(0.55, `${accentHex}0d`);
  glow.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W * 0.14, H * 0.88, 20, W * 0.14, H * 0.88, 440);
  glow2.addColorStop(0, `${accentHex}1f`);
  glow2.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 44);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const padX = 88;
  const contentW = W - padX * 2;

  // Header: Built-in Screenly squircle logo + wordmark + preset badge
  const logoImg = await loadLogoImage('./assets/logo.png');
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, padX, 88, 68, 68, 18);
    ctx.clip();
    ctx.drawImage(logoImg, padX, 88, 68, 68);
    ctx.restore();
    drawRoundedRect(ctx, padX, 88, 68, 68, 18);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px Syne, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Screenly', padX + 86, 114);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('MINDFUL SCREEN TIME REPORT', padX + 88, 146);

  // Date badge top right
  const badgeText = `${metrics.preset.toUpperCase()} · ${metrics.rangeLabel}`;
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const badgeW = Math.min(430, ctx.measureText(badgeText).width + 44);
  drawRoundedRect(ctx, W - padX - badgeW, 98, badgeW, 48, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#e4e4e7';
  ctx.textAlign = 'center';
  ctx.fillText(truncateText(ctx, badgeText, badgeW - 30), W - padX - badgeW / 2, 123);
  ctx.textAlign = 'left';

  // Archetype pill & Hero total screen time
  const heroY = 224;
  drawRoundedRect(ctx, padX, heroY, contentW, 256, 30);
  ctx.fillStyle = '#0d0d11';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.font = '700 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(metrics.archetype.title.toUpperCase(), padX + 36, heroY + 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 94px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(formatDuration(metrics.totalSeconds), padX + 36, heroY + 134);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    `${metrics.archetype.subtitle}  ·  ${metrics.activeDaysCount} active ${metrics.activeDaysCount === 1 ? 'day' : 'days'}`,
    padX + 36,
    heroY + 212,
  );

  // 3 KPI tiles row
  const kpiY = 510;
  const gap = 20;
  const kpiW = (contentW - gap * 2) / 3;
  const kpis = [
    {
      label: 'DAILY AVERAGE',
      value: formatDuration(metrics.dailyAverageSeconds),
      sub: metrics.busiestDay ? `Peak ${metrics.busiestDay.label}` : 'No peak yet',
    },
    {
      label: 'PRODUCTIVITY',
      value: metrics.productivityScore !== null ? `${metrics.productivityScore}%` : '—',
      sub: `${formatDuration(metrics.productiveSeconds)} productive`,
    },
    {
      label: 'GOAL STREAK',
      value: metrics.streak > 0 ? `${metrics.streak}d` : '0d',
      sub: 'On-limit days',
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = padX + idx * (kpiW + gap);
    drawRoundedRect(ctx, x, kpiY, kpiW, 152, 24);
    ctx.fillStyle = '#0d0d11';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#71717a';
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(kpi.label, x + 28, kpiY + 38);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(kpi.value, x + 28, kpiY + 88);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(truncateText(ctx, kpi.sub, kpiW - 56), x + 28, kpiY + 126);
  });

  // Categories stacked bar section
  const catY = 696;
  drawRoundedRect(ctx, padX, catY, contentW, 210, 26);
  ctx.fillStyle = '#0d0d11';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Category Distribution', padX + 32, catY + 42);

  const barX = padX + 32;
  const barY = catY + 78;
  const barW = contentW - 64;
  const barH = 26;
  drawRoundedRect(ctx, barX, barY, barW, barH, 13);
  ctx.fillStyle = '#18181b';
  ctx.fill();

  const topCats = metrics.categoryBreakdown.slice(0, 5);
  if (topCats.length > 0 && metrics.totalSeconds > 0) {
    ctx.save();
    drawRoundedRect(ctx, barX, barY, barW, barH, 13);
    ctx.clip();
    let cursorX = barX;
    topCats.forEach((cat, idx) => {
      const segW =
        idx === topCats.length - 1
          ? Math.max(0, barX + barW - cursorX)
          : Math.max(8, Math.round((cat.seconds / metrics.totalSeconds) * barW));
      ctx.fillStyle = cat.category.color;
      ctx.fillRect(cursorX, barY, segW, barH);
      cursorX += segW + 2;
    });
    ctx.restore();
  }

  // Category legend pills (up to 4 cleanly)
  let legX = padX + 32;
  const legY = catY + 146;
  topCats.slice(0, 4).forEach((cat) => {
    const label = `${cat.category.name} ${cat.percentage}%`;
    ctx.font = '600 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const itemW = Math.min(230, ctx.measureText(label).width + 42);
    if (legX + itemW > W - padX - 24) return;
    ctx.beginPath();
    ctx.arc(legX + 8, legY, 7, 0, Math.PI * 2);
    ctx.fillStyle = cat.category.color;
    ctx.fill();

    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(truncateText(ctx, label, 180), legX + 24, legY + 1);
    legX += itemW + 14;
  });

  if (topCats.length === 0) {
    ctx.fillStyle = '#71717a';
    ctx.font = '500 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('No category activity recorded for this range.', padX + 32, legY);
  }

  // Top Sites list card
  const sitesY = 940;
  drawRoundedRect(ctx, padX, sitesY, contentW, 404, 28);
  ctx.fillStyle = '#0d0d11';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(maskDomains ? 'Top Tracked Sites (Private Mode)' : 'Top Tracked Sites', padX + 32, sitesY + 44);

  const sites = metrics.topSites.slice(0, 5);
  if (sites.length === 0) {
    ctx.fillStyle = '#71717a';
    ctx.font = '500 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('Browse with Screenly active to populate your Report Card.', padX + 32, sitesY + 110);
  } else {
    sites.forEach((site, idx) => {
      const rowY = sitesY + 96 + idx * 60;
      const displayDomain = maskDomains ? `Private Site #${idx + 1}` : site.domain;
      ctx.fillStyle = '#71717a';
      ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`0${idx + 1}`, padX + 32, rowY);

      ctx.beginPath();
      ctx.arc(padX + 86, rowY - 1, 7, 0, Math.PI * 2);
      ctx.fillStyle = site.category.color;
      ctx.fill();

      ctx.fillStyle = '#f4f4f5';
      ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(truncateText(ctx, displayDomain, 460), padX + 108, rowY);

      const timeStr = formatDuration(site.seconds);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(timeStr, W - padX - 32, rowY);
      ctx.textAlign = 'left';

      // Mini progress bar under text
      const trackX = padX + 108;
      const trackW = contentW - 140;
      const trackY = rowY + 20;
      drawRoundedRect(ctx, trackX, trackY, trackW, 6, 3);
      ctx.fillStyle = '#18181b';
      ctx.fill();
      const fillW = Math.max(10, Math.round((site.percentageOfMax / 100) * trackW));
      drawRoundedRect(ctx, trackX, trackY, fillW, 6, 3);
      ctx.fillStyle = site.category.color;
      ctx.fill();
    });
  }

  return canvas;
}

export const ReportCardModal: React.FC<ReportCardModalProps> = ({
  isOpen,
  todayKey,
  recordsMap,
  domainMeta,
  settings,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState<ReportCardPreset>('week');
  const [customFrom, setCustomFrom] = useState(() => addDays(todayKey, -6));
  const [customTo, setCustomTo] = useState(todayKey);
  const [maskDomains, setMaskDomains] = useState(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'png' | 'pdf'>('idle');
  const [busy, setBusy] = useState(false);

  useModalFocusTrap(isOpen, modalRef, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setExportStatus('idle');
  }, [isOpen]);

  const accentHex =
    ACCENT_PRESETS.find((p) => p.id === settings.appearance.accent)?.hex ?? '#a855f7';

  const metrics = useMemo(
    () =>
      computeReportCardMetrics(
        preset,
        todayKey,
        customFrom,
        customTo,
        recordsMap,
        domainMeta,
        settings,
      ),
    [preset, todayKey, customFrom, customTo, recordsMap, domainMeta, settings],
  );

  if (!isOpen) return null;

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleDownloadPng = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const canvas = await renderReportCardCanvas(metrics, accentHex, maskDomains);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob) {
        triggerDownload(blob, `screenly-report-${metrics.startDateKey}-to-${metrics.endDateKey}.png`);
        setExportStatus('png');
        setTimeout(() => setExportStatus('idle'), 2400);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const canvas = await renderReportCardCanvas(metrics, accentHex, maskDomains);
      const jpegBlob = await new Promise<Blob | null>((res) =>
        canvas.toBlob(res, 'image/jpeg', 0.94),
      );
      if (jpegBlob) {
        const bytes = new Uint8Array(await jpegBlob.arrayBuffer());
        const pdfBlob = buildSinglePageImagePdf(bytes, canvas.width, canvas.height);
        triggerDownload(pdfBlob, `screenly-report-${metrics.startDateKey}-to-${metrics.endDateKey}.pdf`);
        setExportStatus('pdf');
        setTimeout(() => setExportStatus('idle'), 2400);
      }
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-[screenlyFadeIn_160ms_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Screenly Report Card"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-[24px] border border-white/10 bg-[#09090b] text-zinc-100 shadow-2xl flex flex-col outline-none"
      >
        {/* Top Modal Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.08] bg-[#0c0c10] shrink-0">
          <div className="flex items-center gap-2.5">
            <Award className="w-4 h-4 text-purple-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-white leading-tight">
                Shareable Report Card
              </h2>
              <p className="text-[11px] text-zinc-400">
                100% offline PNG &amp; PDF export from your local history
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            aria-label="Close Report Card"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto screenly-scroll overscroll-contain">
          {/* Range Selector & Privacy Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              {PRESET_OPTIONS.map((opt) => {
                const active = preset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPreset(opt.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-black shadow-sm'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setMaskDomains((v) => !v)}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                maskDomains
                  ? 'bg-purple-500/15 border-purple-500/40 text-purple-200'
                  : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
              title="Mask domain names before sharing publicly"
            >
              {maskDomains ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{maskDomains ? 'Domains Masked' : 'Mask Domains'}</span>
            </button>
          </div>

          {preset === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
              <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3 h-3" /> Start Date
                </span>
                <input
                  type="date"
                  value={customFrom}
                  max={todayKey}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-black border border-white/10 text-xs text-white focus:outline-none focus:border-purple-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3 h-3" /> End Date
                </span>
                <input
                  type="date"
                  value={customTo}
                  max={todayKey}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-black border border-white/10 text-xs text-white focus:outline-none focus:border-purple-400"
                />
              </label>
            </div>
          )}

          {/* Black-Only Live Report Card Preview */}
          <div
            className="relative overflow-hidden rounded-[22px] border border-white/[0.12] bg-[#050507] p-5 sm:p-7 text-white shadow-2xl"
            style={{
              backgroundImage: `radial-gradient(circle at 88% 8%, ${accentHex}24 0%, transparent 45%)`,
            }}
          >
            {/* Card Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3">
                <img
                  src="./assets/logo.png"
                  alt="Screenly"
                  className="w-10 h-10 rounded-xl border border-white/15 object-cover"
                />
                <div>
                  <div className="font-syne text-lg font-extrabold tracking-tight text-white leading-none">
                    Screenly
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400 mt-1">
                    Mindful Screen Time Report
                  </div>
                </div>
              </div>

              <span className="px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-semibold text-zinc-200 tabular-nums">
                {metrics.preset.toUpperCase()} · {metrics.rangeLabel}
              </span>
            </div>

            {/* Hero Metric */}
            <div className="rounded-2xl bg-[#0d0d11] border border-white/[0.08] p-4 sm:p-5 mb-4">
              <div
                className="text-[11px] font-bold uppercase tracking-[0.12em] mb-1"
                style={{ color: accentHex }}
              >
                {metrics.archetype.title}
              </div>
              <div className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white tabular-nums">
                {formatDuration(metrics.totalSeconds)}
              </div>
              <p className="text-xs text-zinc-400 mt-2">
                {metrics.archetype.subtitle} · {metrics.activeDaysCount} active{' '}
                {metrics.activeDaysCount === 1 ? 'day' : 'days'}
              </p>
            </div>

            {/* 3 KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
              <div className="rounded-2xl bg-[#0d0d11] border border-white/[0.08] p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Daily Average
                </div>
                <div className="text-xl font-bold text-white tabular-nums mt-1">
                  {formatDuration(metrics.dailyAverageSeconds)}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                  {metrics.busiestDay ? `Peak ${metrics.busiestDay.label}` : 'No peak day yet'}
                </div>
              </div>

              <div className="rounded-2xl bg-[#0d0d11] border border-white/[0.08] p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Productivity
                </div>
                <div className="text-xl font-bold text-white tabular-nums mt-1">
                  {metrics.productivityScore !== null ? `${metrics.productivityScore}%` : '—'}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                  {formatDuration(metrics.productiveSeconds)} productive
                </div>
              </div>

              <div className="rounded-2xl bg-[#0d0d11] border border-white/[0.08] p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Goal Streak
                </div>
                <div className="text-xl font-bold text-white tabular-nums mt-1 inline-flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-amber-400" />
                  <span>{metrics.streak}d</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">On-limit streak</div>
              </div>
            </div>

            {/* Category Bar */}
            <div className="rounded-2xl bg-[#0d0d11] border border-white/[0.08] p-4 mb-4">
              <div className="text-xs font-semibold text-white mb-2.5">
                Category Distribution
              </div>
              <div className="h-3 w-full rounded-full bg-zinc-900 overflow-hidden flex gap-0.5">
                {metrics.categoryBreakdown.slice(0, 5).map((cat) => (
                  <div
                    key={cat.category.id}
                    style={{
                      width: `${Math.max(3, cat.percentage)}%`,
                      backgroundColor: cat.category.color,
                    }}
                    title={`${cat.category.name}: ${cat.percentage}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
                {metrics.categoryBreakdown.slice(0, 4).map((cat) => (
                  <span
                    key={cat.category.id}
                    className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: cat.category.color }}
                    />
                    {cat.category.name} {cat.percentage}%
                  </span>
                ))}
                {metrics.categoryBreakdown.length === 0 && (
                  <span className="text-[11px] text-zinc-500">
                    No category activity in this range yet.
                  </span>
                )}
              </div>
            </div>

            {/* Top Sites */}
            <div className="rounded-2xl bg-[#0d0d11] border border-white/[0.08] p-4">
              <div className="text-xs font-semibold text-white mb-3">
                {maskDomains ? 'Top Tracked Sites (Masked)' : 'Top Tracked Sites'}
              </div>
              {metrics.topSites.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Browse with Screenly active to populate your Report Card.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {metrics.topSites.slice(0, 5).map((site, idx) => (
                    <div key={site.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-zinc-500 font-semibold tabular-nums w-5">
                            0{idx + 1}
                          </span>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: site.category.color }}
                          />
                          <span className="text-zinc-100 font-medium truncate">
                            {maskDomains ? `Private Site #${idx + 1}` : site.domain}
                          </span>
                        </div>
                        <span className="text-white font-semibold tabular-nums shrink-0">
                          {formatDuration(site.seconds)}
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-zinc-900 overflow-hidden pl-7">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, site.percentageOfMax)}%`,
                            backgroundColor: site.category.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* Export Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-xs font-semibold text-white transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {exportStatus === 'png' ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <ImageIcon className="w-4 h-4 text-purple-400" />
              )}
              <span>{exportStatus === 'png' ? 'PNG Downloaded!' : 'Download Image (PNG)'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleDownloadPdf}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {exportStatus === 'pdf' ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              <span>
                {exportStatus === 'pdf' ? (
                  'PDF Downloaded!'
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    Download PDF <Download className="w-3.5 h-3.5" />
                  </span>
                )}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
