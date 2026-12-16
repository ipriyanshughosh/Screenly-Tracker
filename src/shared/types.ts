export type DateRangeMode = 'day' | 'week' | 'month';

export type ThemeMode = 'oled' | 'light';

export type AccentPreset =
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'emerald'
  | 'amber'
  | 'rose';

export type TrackingDisplayMode = 'domain' | 'title' | 'hybrid';

export type CategoryValence = 'productive' | 'neutral' | 'distracting';

export type DataRetentionPeriod = '30d' | '90d' | '365d' | 'forever';

export type DashboardCardId =
  | 'summary'
  | 'activity'
  | 'categories'
  | 'limit'
  | 'heatmap'
  | 'sites';

export interface AppearanceSettings {
  theme: ThemeMode;
  accent: AccentPreset;
  holidayHatEnabled?: boolean;
  holidaySnowEnabled?: boolean;
  holidaySeasonYear?: number;
  dashboardCardOrder?: DashboardCardId[];
}

export interface KeywordRule {
  id: string;
  keyword: string;
  categoryId: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  valence?: CategoryValence;
  isDefault?: boolean;
  dailyLimitSeconds?: number | null;
}

export interface DomainRule {
  domain: string;
  categoryId: string;
  dailyLimitSeconds?: number | null;
  updatedAt: number;
}

export interface DomainMeta {
  domain: string;
  favIconDataUri?: string;
  lastTitle?: string;
  lastVisitedAt: number;
}

export interface TitleUsageEntry {
  domain: string;
  title: string;
  seconds: number;
  visits?: number;
}

export interface DailyRecord {
  date: string; // Local YYYY-MM-DD
  domains: Record<string, number>; // normalized domain -> seconds
  visits?: Record<string, number>; // normalized domain -> open/visit count
  hours: Record<string, Record<string, number>>; // "0".."23" -> domain -> seconds
  titles?: Record<string, TitleUsageEntry>; // "${domain}::${cleanTitle}" -> entry
  tabSwitches?: number;
  updatedAt: number;
}

export interface DailySummary {
  date: string; // Local YYYY-MM-DD
  totalSeconds: number;
  domains: Record<string, number>;
  tabSwitches?: number;
  updatedAt: number;
}

export interface HourlyLogEntry {
  id: string; // "${date}:${hour}"
  date: string; // Local YYYY-MM-DD
  hour: number; // 0..23
  domains: Record<string, number>;
  updatedAt: number;
}

export interface FocusState {
  active: boolean;
  mode: 'focus' | 'break';
  startedAt: number | null;
  endsAt: number | null;
  durationMinutes: number;
  blockedCategoryIds: string[];
}

export interface FocusSchedule {
  id: string;
  name: string;
  enabled: boolean;
  days: number[]; // 0=Sun..6=Sat
  startMinutes: number; // 0..1439
  endMinutes: number; // 0..1439 (supports overnight when startMinutes > endMinutes)
  blockedCategoryIds: string[];
}

export interface BreakReminderSettings {
  enabled: boolean;
  intervalMinutes: number;
  delivery: 'in_page' | 'system';
}

export interface LimitOverride {
  key: string; // "global" | "cat:<id>" | "site:<domain>" | "focus:<id>" | "sched:<id>:<cat>"
  expiresAt: number; // epoch ms
}

export interface TrackerSettings {
  settingsVersion?: number;
  trackingPaused: boolean;
  globalDailyLimitSeconds: number | null;
  idleThresholdSeconds: number;
  continueOnMedia: boolean;
  focusDefaultMinutes: number;
  focusBreakMinutes: number;
  focusBlockedCategoryIds: string[];
  focusSchedules: FocusSchedule[];
  breakReminder: BreakReminderSettings;
  mindfulPauseSeconds: number;
  ignoreDomains: string[];
  categories: Category[];
  domainRules: Record<string, DomainRule>;
  keywordRules: KeywordRule[];
  displayMode: TrackingDisplayMode;
  retentionPeriod: DataRetentionPeriod;
  trackIncognitoPrivately?: boolean;
  appearance: AppearanceSettings;
}

export type PauseReason =
  | 'none'
  | 'manual'
  | 'unfocused'
  | 'idle'
  | 'ignored'
  | 'internal';

export interface LiveSession {
  active: boolean;
  tabId: number | null;
  windowId: number | null;
  domain: string | null;
  url: string | null;
  title: string | null;
  audible: boolean;
  startedAt: number;
  lastFlushedAt: number;
  pauseReason: PauseReason;
}

export type BlockReasonType =
  | 'global_limit'
  | 'category_limit'
  | 'site_limit'
  | 'focus_mode'
  | 'scheduled_focus';

export interface BlockStatus {
  blocked: boolean;
  reasonType?: BlockReasonType;
  scheduleName?: string;
  overrideKey?: string;
  domain?: string;
  categoryId?: string;
  categoryName?: string;
  categoryColor?: string;
  usedSeconds?: number;
  limitSeconds?: number;
  focusEndsAt?: number | null;
  mindfulPauseSeconds: number;
}

export interface LocalBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  app: 'Screenly';
  settings: TrackerSettings;
  dailyRecords: Record<string, DailyRecord>;
  domainMeta: Record<string, DomainMeta>;
}

export interface LiveSnapshot {
  now: number;
  session: LiveSession;
  settings: TrackerSettings;
  focus: FocusState;
  activeScheduleName: string | null;
  todayRecord: DailyRecord;
  domainMeta: Record<string, DomainMeta>;
  overrides: Record<string, LimitOverride>;
  currentBlock: BlockStatus | null;
}
