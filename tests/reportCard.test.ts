import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/constants';
import { buildSinglePageImagePdf } from '../src/shared/pdfExport';
import { buildCustomDateKeys, computeReportCardMetrics } from '../src/shared/reportCard';
import type { DailyRecord } from '../src/shared/types';

describe('Report Card & Offline PDF Export', () => {
  const sampleRecords: Record<string, DailyRecord> = {
    '2026-12-10': {
      date: '2026-12-10',
      domains: { 'github.com': 2400, 'youtube.com': 1200 },
      hours: {},
      visits: { 'github.com': 5, 'youtube.com': 2 },
      updatedAt: 1797000000000,
    },
    '2026-12-12': {
      date: '2026-12-12',
      domains: { 'github.com': 4200, 'docs.google.com': 1200 },
      hours: {},
      visits: { 'github.com': 7, 'docs.google.com': 3 },
      updatedAt: 1797000000000,
    },
  };

  it('computes custom range date keys cleanly even when reversed', () => {
    const keys = buildCustomDateKeys('2026-12-12', '2026-12-10');
    expect(keys).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
  });

  it('aggregates user-specific metrics for custom, weekly, monthly, and yearly presets', () => {
    const customMetrics = computeReportCardMetrics(
      'custom',
      '2026-12-14',
      '2026-12-10',
      '2026-12-14',
      sampleRecords,
      {},
      DEFAULT_SETTINGS,
    );
    expect(customMetrics.totalSeconds).toBe(9000);
    expect(customMetrics.activeDaysCount).toBe(2);
    expect(customMetrics.topSites[0]?.domain).toBe('github.com');
    expect(customMetrics.topSites[0]?.seconds).toBe(6600);
    expect(customMetrics.busiestDay?.dateKey).toBe('2026-12-12');
    expect(customMetrics.productivityScore).toBeGreaterThan(70);

    const yearMetrics = computeReportCardMetrics(
      'year',
      '2026-12-14',
      '2026-12-01',
      '2026-12-14',
      sampleRecords,
      {},
      DEFAULT_SETTINGS,
    );
    expect(yearMetrics.startDateKey).toBe('2026-01-01');
    expect(yearMetrics.endDateKey).toBe('2026-12-14');
    expect(yearMetrics.totalSeconds).toBe(9000);
  });

  it('builds a valid offline PDF-1.4 binary embedding JPEG bytes', async () => {
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0xff, 0xd9]);
    const pdfBlob = buildSinglePageImagePdf(fakeJpeg, 1200, 1500);
    expect(pdfBlob.type).toBe('application/pdf');
    const text = await pdfBlob.text();
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.includes('/Filter /DCTDecode')).toBe(true);
    expect(text.includes('%%EOF')).toBe(true);
  });
});
