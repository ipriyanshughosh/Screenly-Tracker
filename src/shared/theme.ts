import { ACCENT_PRESETS, DEFAULT_APPEARANCE, DEFAULT_DASHBOARD_CARD_ORDER } from './constants';
import { isDecemberHolidaySeason } from './time';
import type { AccentPreset, AppearanceSettings, DashboardCardId } from './types';

export function normalizeDashboardOrder(order: unknown): DashboardCardId[] {
  const valid = new Set<DashboardCardId>(DEFAULT_DASHBOARD_CARD_ORDER);
  const result: DashboardCardId[] = [];
  if (Array.isArray(order)) {
    for (const item of order) {
      if (typeof item === 'string' && valid.has(item as DashboardCardId)) {
        const id = item as DashboardCardId;
        if (!result.includes(id)) result.push(id);
      }
    }
  }
  for (const def of DEFAULT_DASHBOARD_CARD_ORDER) {
    if (!result.includes(def)) result.push(def);
  }
  return result;
}

const THEME_CACHE_KEY = 'screenly_appearance_cache';

const ACCENT_HEATMAP_STOPS: Record<
  AccentPreset,
  {
    oled: [string, string, string, string];
    light: [string, string, string, string];
  }
> = {
  blue: {
    oled: ['#172554', '#1d4ed8', '#3b82f6', '#60a5fa'],
    light: ['#dbeafe', '#93c5fd', '#3b82f6', '#1d4ed8'],
  },
  indigo: {
    oled: ['#1e1b4b', '#4338ca', '#6366f1', '#818cf8'],
    light: ['#e0e7ff', '#a5b4fc', '#6366f1', '#4338ca'],
  },
  purple: {
    oled: ['#3b0764', '#7e22ce', '#a855f7', '#c084fc'],
    light: ['#f3e8ff', '#d8b4fe', '#a855f7', '#7e22ce'],
  },
  emerald: {
    oled: ['#052e16', '#0d5e2f', '#17c662', '#f5ff6c'],
    light: ['#d1fae5', '#6ee7b7', '#17c662', '#047857'],
  },
  amber: {
    oled: ['#451a03', '#b45309', '#f59e0b', '#fbbf24'],
    light: ['#fef3c7', '#fcd34d', '#f59e0b', '#b45309'],
  },
  rose: {
    oled: ['#4c0519', '#be123c', '#f43f5e', '#fb7185'],
    light: ['#ffe4e6', '#fda4af', '#f43f5e', '#be123c'],
  },
};

export function resolveEffectiveTheme(theme: AppearanceSettings['theme']): 'oled' | 'light' {
  return theme === 'light' ? 'light' : 'oled';
}

export function getAccentHex(accent: AppearanceSettings['accent']): string {
  return ACCENT_PRESETS.find((a) => a.id === accent)?.hex ?? '#3B82F6';
}

export function getAccentHeatmapStops(
  accent: AppearanceSettings['accent'],
  theme: 'oled' | 'light',
): [string, string, string, string] {
  const palette = ACCENT_HEATMAP_STOPS[accent] ?? ACCENT_HEATMAP_STOPS.blue;
  return palette[theme];
}

export function resolveHolidayPreferences(
  appearance: AppearanceSettings | undefined,
  now: Date = new Date(),
): {
  inSeason: boolean;
  hatEnabled: boolean;
  snowEnabled: boolean;
  seasonYear: number;
} {
  const seasonYear = now.getFullYear();
  if (!isDecemberHolidaySeason(now)) {
    return {
      inSeason: false,
      hatEnabled: false,
      snowEnabled: false,
      seasonYear,
    };
  }

  // Every new December automatically turns BOTH Hat and Snowfall back ON together.
  if (appearance?.holidaySeasonYear !== seasonYear) {
    return {
      inSeason: true,
      hatEnabled: true,
      snowEnabled: true,
      seasonYear,
    };
  }

  return {
    inSeason: true,
    hatEnabled: appearance?.holidayHatEnabled !== false,
    snowEnabled: appearance?.holidaySnowEnabled !== false,
    seasonYear,
  };
}

export function applyAppearance(appearance: AppearanceSettings | undefined): void {
  const safe = appearance ?? DEFAULT_APPEARANCE;
  if (typeof document === 'undefined') return;

  const now = new Date();
  const effective = resolveEffectiveTheme(safe.theme);
  const accentId: AccentPreset =
    safe.accent && safe.accent in ACCENT_HEATMAP_STOPS ? safe.accent : DEFAULT_APPEARANCE.accent;
  const holiday = resolveHolidayPreferences(safe, now);
  const sanitized: AppearanceSettings = {
    theme: effective,
    accent: accentId,
    holidayHatEnabled: holiday.inSeason ? holiday.hatEnabled : safe.holidayHatEnabled ?? true,
    holidaySnowEnabled: holiday.inSeason ? holiday.snowEnabled : safe.holidaySnowEnabled ?? true,
    holidaySeasonYear: holiday.inSeason ? holiday.seasonYear : safe.holidaySeasonYear,
  };

  try {
    localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }

  const accentHex = getAccentHex(sanitized.accent);
  const heatStops = getAccentHeatmapStops(sanitized.accent, effective);
  const root = document.documentElement;

  root.setAttribute('data-theme', effective);
  root.removeAttribute('data-font');
  root.setAttribute('data-holiday-hat', holiday.hatEnabled ? 'on' : 'off');
  root.setAttribute('data-holiday-snow', holiday.snowEnabled ? 'on' : 'off');
  root.style.setProperty('--accent-color', accentHex);
  root.style.setProperty('--accent-soft', `${accentHex}24`);
  root.style.removeProperty('--font-ui');
  root.style.setProperty('--heat-1', heatStops[0]);
  root.style.setProperty('--heat-2', heatStops[1]);
  root.style.setProperty('--heat-3', heatStops[2]);
  root.style.setProperty('--heat-4', heatStops[3]);
  root.style.colorScheme = effective === 'light' ? 'light' : 'dark';
}
