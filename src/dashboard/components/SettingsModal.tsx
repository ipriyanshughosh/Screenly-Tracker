import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarClock,
  Check,
  Database,
  Download,
  Flame,
  Keyboard,
  LayoutGrid,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SelectField } from '../../components/SelectField';
import { formatScheduleWindow } from '../../shared/analytics';
import { browser } from '../../shared/browserApi';
import { normalizeRulePattern, resolveDomainCategoryId } from '../../shared/categorization';
import {
  ACCENT_PRESETS,
  DASHBOARD_CARD_META,
  DEFAULT_DASHBOARD_CARD_ORDER,
  RETENTION_OPTIONS,
  SCHEDULE_PRESETS,
  THEME_OPTIONS,
} from '../../shared/constants';
import { sendBgMessage } from '../../shared/messaging';
import {
  buildBackupPayload,
  buildCsvExport,
  clearPersonalBrowsingDataOnly,
  clearSampleDataOnly,
  getDailyRecords,
  getSettings,
  hasSamplePreviewData,
  importBackupPayload,
  loadSamplePreviewData,
  pruneRecordsByRetention,
  resetAllSettingsOnly,
} from '../../shared/storage';
import {
  applyAppearance,
  normalizeDashboardOrder,
  resolveHolidayPreferences,
} from '../../shared/theme';
import { toDateKey } from '../../shared/time';
import { useModalFocusTrap } from '../../shared/useModalFocusTrap';
import type {
  AppearanceSettings,
  Category,
  CategoryValence,
  DailyRecord,
  DashboardCardId,
  DomainMeta,
  FocusSchedule,
  ThemeMode,
  TrackerSettings,
  TrackingDisplayMode,
} from '../../shared/types';

export type SettingsTab =
  | 'appearance'
  | 'general'
  | 'limits'
  | 'categories'
  | 'ignore'
  | 'data';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  settings: TrackerSettings;
  dailyRecords: Record<string, DailyRecord>;
  domainMeta: Record<string, DomainMeta>;
  onClose: () => void;
  onSaveSettings: (next: TrackerSettings) => Promise<void>;
  onDataMutated: () => Promise<void>;
}

const COLOR_SWATCHES = [
  '#3B82F6',
  '#6366F1',
  '#A855F7',
  '#EC4899',
  '#10B981',
  '#06B6D4',
  '#F59E0B',
  '#F43F5E',
  '#84CC16',
  '#71717A',
];

const WEEKDAY_PILLS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const VALENCE_LABELS: Record<CategoryValence, { label: string; colorClass: string }> = {
  productive: { label: 'Productive', colorClass: 'text-emerald-400 border-emerald-500/35 bg-emerald-500/10' },
  neutral: { label: 'Neutral', colorClass: 'text-zinc-400 border-white/[0.1] bg-white/[0.04]' },
  distracting: { label: 'Distracting', colorClass: 'text-rose-400 border-rose-500/35 bg-rose-500/10' },
};

function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function timeInputToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return ((h || 0) * 60 + (m || 0)) % 1440;
}

const TABS: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
  { id: 'appearance', label: 'Appearance', icon: <Palette className="w-3.5 h-3.5" /> },
  { id: 'general', label: 'Tracking & Idle', icon: <Sliders className="w-3.5 h-3.5" /> },
  { id: 'limits', label: 'Limits & Focus', icon: <Flame className="w-3.5 h-3.5" /> },
  { id: 'categories', label: 'Categories & Rules', icon: <Tag className="w-3.5 h-3.5" /> },
  { id: 'ignore', label: 'Ignore List', icon: <Shield className="w-3.5 h-3.5" /> },
  { id: 'data', label: 'Data & Backup', icon: <Database className="w-3.5 h-3.5" /> },
];

const ThemeSwatch: React.FC<{ mode: ThemeMode }> = ({ mode }) => {
  if (mode === 'oled') {
    return (
      <span
        className="w-7 h-7 rounded-[7px] shrink-0 block"
        style={{ backgroundColor: '#000000', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.2)' }}
      />
    );
  }
  return (
    <span
      className="w-7 h-7 rounded-[7px] shrink-0 block"
      style={{ backgroundColor: '#F5F5F7', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.16)' }}
    />
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = 'appearance',
  settings,
  dailyRecords,
  domainMeta,
  onClose,
  onSaveSettings,
  onDataMutated,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [draft, setDraft] = useState<TrackerSettings>(() => structuredClone(settings));
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [feedbackVisible, setFeedbackVisible] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#F59E0B');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingCatColor, setEditingCatColor] = useState('#3B82F6');
  const [newRuleDomain, setNewRuleDomain] = useState('');
  const [newRuleCatId, setNewRuleCatId] = useState(draft.categories[0]?.id ?? 'productivity');
  const [newKeyword, setNewKeyword] = useState('');
  const [newKeywordCatId, setNewKeywordCatId] = useState(draft.categories[0]?.id ?? 'productivity');
  const [newSiteLimitDomain, setNewSiteLimitDomain] = useState('');
  const [newSiteLimitMins, setNewSiteLimitMins] = useState(30);
  const [newIgnoreDomain, setNewIgnoreDomain] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmResetSettings, setConfirmResetSettings] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [confirmErasePersonal, setConfirmErasePersonal] = useState(false);
  const [hasSampleActive, setHasSampleActive] = useState(false);

  // Schedule builder state
  const [schedName, setSchedName] = useState('Focus Block');
  const [schedStart, setSchedStart] = useState('09:00');
  const [schedEnd, setSchedEnd] = useState('12:00');
  const [schedDays, setSchedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [schedCats, setSchedCats] = useState<string[]>(['social', 'video', 'gaming']);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const contentPaneRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<Partial<Record<SettingsTab, HTMLButtonElement | null>>>({});
  const [indicatorRect, setIndicatorRect] = useState<{
    top: number;
    height: number;
    ready: boolean;
  }>({ top: 0, height: 36, ready: false });
  const savedAppearanceRef = useRef<AppearanceSettings>(settings.appearance);
  const feedbackFadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveButtonTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearFeedbackTimers = useCallback(() => {
    if (feedbackFadeTimerRef.current) {
      clearTimeout(feedbackFadeTimerRef.current);
      feedbackFadeTimerRef.current = null;
    }
    if (feedbackClearTimerRef.current) {
      clearTimeout(feedbackClearTimerRef.current);
      feedbackClearTimerRef.current = null;
    }
  }, []);

  const showToastFeedback = useCallback(
    (kind: 'ok' | 'err', text: string, durationMs = 3000) => {
      clearFeedbackTimers();
      setFeedback({ kind, text });
      setFeedbackVisible(true);
      feedbackFadeTimerRef.current = setTimeout(() => {
        setFeedbackVisible(false);
      }, durationMs);
      feedbackClearTimerRef.current = setTimeout(() => {
        setFeedback(null);
      }, durationMs + 260);
    },
    [clearFeedbackTimers],
  );

  useEffect(() => {
    return () => {
      clearFeedbackTimers();
      if (saveButtonTimerRef.current) {
        clearTimeout(saveButtonTimerRef.current);
      }
    };
  }, [clearFeedbackTimers]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const syncPill = () => {
      const btn = tabButtonRefs.current[activeTab];
      if (btn && btn.offsetHeight > 0) {
        setIndicatorRect({
          top: btn.offsetTop,
          height: btn.offsetHeight,
          ready: true,
        });
      }
    };
    syncPill();
    window.addEventListener('resize', syncPill);
    return () => window.removeEventListener('resize', syncPill);
  }, [isOpen, activeTab]);

  const handleSelectTab = (tabId: SettingsTab) => {
    setActiveTab(tabId);
    setEditingCatId(null);
    if (contentPaneRef.current) {
      contentPaneRef.current.scrollTop = 0;
    }
  };

  const handleCloseWithoutSave = useCallback(() => {
    applyAppearance(savedAppearanceRef.current);
    onClose();
  }, [onClose]);

  useModalFocusTrap(isOpen && !clearDialogOpen, modalRef, handleCloseWithoutSave);

  useEffect(() => {
    if (!isOpen) {
      setClearDialogOpen(false);
      setConfirmErasePersonal(false);
      return;
    }
    void hasSamplePreviewData().then(setHasSampleActive).catch(() => setHasSampleActive(false));
  }, [isOpen, dailyRecords]);

  useEffect(() => {
    if (!clearDialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setClearDialogOpen(false);
        setConfirmErasePersonal(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [clearDialogOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const updateAppearance = (patch: Partial<AppearanceSettings>) => {
    setDraft((prev) => {
      const nextAppearance = { ...prev.appearance, ...patch };
      applyAppearance(nextAppearance);
      return { ...prev, appearance: nextAppearance };
    });
  };

  const limitHours = draft.globalDailyLimitSeconds
    ? Math.floor(draft.globalDailyLimitSeconds / 3600)
    : 0;
  const limitMinutes = draft.globalDailyLimitSeconds
    ? Math.floor((draft.globalDailyLimitSeconds % 3600) / 60)
    : 0;

  const setGlobalLimitHM = (hours: number, mins: number) => {
    const total = Math.max(0, hours * 3600 + mins * 60);
    setDraft((prev) => ({
      ...prev,
      globalDailyLimitSeconds: total > 0 ? total : null,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setJustSaved(false);
    try {
      const holidayPref = resolveHolidayPreferences(draft.appearance);
      const nextToSave: TrackerSettings = holidayPref.inSeason
        ? {
            ...draft,
            appearance: {
              ...draft.appearance,
              holidaySeasonYear: holidayPref.seasonYear,
              holidayHatEnabled: holidayPref.hatEnabled,
              holidaySnowEnabled: holidayPref.snowEnabled,
            },
          }
        : draft;

      applyAppearance(nextToSave.appearance);
      savedAppearanceRef.current = nextToSave.appearance;
      await onSaveSettings(nextToSave);
      setJustSaved(true);
      showToastFeedback('ok', 'Settings Saved', 3000);
      if (saveButtonTimerRef.current) {
        clearTimeout(saveButtonTimerRef.current);
      }
      saveButtonTimerRef.current = setTimeout(() => setJustSaved(false), 3000);
    } catch {
      showToastFeedback('err', 'Failed to save settings.', 3500);
    } finally {
      setSaving(false);
    }
  };

  const handleSelectBreakDelivery = async (delivery: 'in_page' | 'system') => {
    if (delivery === 'system') {
      try {
        const granted = await browser.permissions?.request?.({ permissions: ['notifications'] });
        if (granted === false) {
          showToastFeedback(
            'err',
            'Notification permission declined — using In-Page Mindful Banner.',
            3500,
          );
          setDraft((p) => ({
            ...p,
            breakReminder: { ...p.breakReminder, delivery: 'in_page' },
          }));
          return;
        }
      } catch {
        // Fallback silently on unsupported browsers
      }
    }
    setDraft((p) => ({
      ...p,
      breakReminder: { ...p.breakReminder, delivery },
    }));
  };

  const handleAddSchedule = (preset?: Omit<FocusSchedule, 'id'>) => {
    const newSched: FocusSchedule = preset
      ? { ...preset, id: `sched_${Date.now().toString(36)}` }
      : {
          id: `sched_${Date.now().toString(36)}`,
          name: schedName.trim() || 'Focus Block',
          enabled: true,
          days: schedDays.length > 0 ? schedDays : [1, 2, 3, 4, 5],
          startMinutes: timeInputToMinutes(schedStart),
          endMinutes: timeInputToMinutes(schedEnd),
          blockedCategoryIds: schedCats.length > 0 ? schedCats : ['social', 'video'],
        };

    setDraft((prev) => ({
      ...prev,
      focusSchedules: [...(prev.focusSchedules ?? []), newSched],
    }));
  };

  const handleCycleValence = (catId: string) => {
    const order: CategoryValence[] = ['productive', 'neutral', 'distracting'];
    setDraft((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => {
        if (c.id !== catId) return c;
        const curIdx = order.indexOf(c.valence ?? 'neutral');
        return { ...c, valence: order[(curIdx + 1) % order.length] };
      }),
    }));
  };

  const handleAddCategory = () => {
    const clean = newCatName.trim();
    if (!clean) return;
    const id = `cat_${Date.now().toString(36)}`;
    const nextCat: Category = {
      id,
      name: clean,
      color: newCatColor,
      valence: 'neutral',
      isDefault: false,
      dailyLimitSeconds: null,
    };
    setDraft((prev) => ({
      ...prev,
      categories: [...prev.categories, nextCat],
    }));
    setNewCatName('');
  };

  const handleDeleteCategory = (catId: string) => {
    setDraft((prev) => {
      const nextCats = prev.categories.filter((c) => c.id !== catId);
      const nextRules = { ...prev.domainRules };
      for (const [dom, rule] of Object.entries(nextRules)) {
        if (rule.categoryId === catId) {
          nextRules[dom] = { ...rule, categoryId: 'other' };
        }
      }
      return {
        ...prev,
        categories: nextCats,
        domainRules: nextRules,
        keywordRules: prev.keywordRules.filter((k) => k.categoryId !== catId),
        focusBlockedCategoryIds: prev.focusBlockedCategoryIds.filter((id) => id !== catId),
        focusSchedules: (prev.focusSchedules ?? []).map((s) => ({
          ...s,
          blockedCategoryIds: s.blockedCategoryIds.filter((id) => id !== catId),
        })),
      };
    });
  };

  const handleAddDomainRule = () => {
    const domain = normalizeRulePattern(newRuleDomain);
    if (!domain) return;
    setDraft((prev) => ({
      ...prev,
      domainRules: {
        ...prev.domainRules,
        [domain]: {
          domain,
          categoryId: newRuleCatId,
          dailyLimitSeconds: prev.domainRules[domain]?.dailyLimitSeconds ?? null,
          updatedAt: Date.now(),
        },
      },
    }));
    setNewRuleDomain('');
  };

  const handleAddKeywordRule = () => {
    const kw = newKeyword.trim();
    if (!kw) return;
    const storedKw = kw.startsWith('/') && /^\/.+\/[a-z]*$/i.test(kw) ? kw : kw.toLowerCase();
    setDraft((prev) => ({
      ...prev,
      keywordRules: [
        ...prev.keywordRules,
        { id: `kw_${Date.now().toString(36)}`, keyword: storedKw, categoryId: newKeywordCatId },
      ],
    }));
    setNewKeyword('');
  };

  const handleAddSiteLimit = () => {
    const domain = normalizeRulePattern(newSiteLimitDomain);
    if (!domain || newSiteLimitMins <= 0) return;
    setDraft((prev) => {
      const existing = prev.domainRules[domain];
      return {
        ...prev,
        domainRules: {
          ...prev.domainRules,
          [domain]: {
            domain,
            categoryId: existing?.categoryId ?? resolveDomainCategoryId(domain, prev),
            dailyLimitSeconds: newSiteLimitMins * 60,
            updatedAt: Date.now(),
          },
        },
      };
    });
    setNewSiteLimitDomain('');
  };

  const handleRemoveSiteLimit = (domain: string) => {
    setDraft((prev) => {
      const existing = prev.domainRules[domain];
      if (!existing) return prev;
      return {
        ...prev,
        domainRules: {
          ...prev.domainRules,
          [domain]: { ...existing, dailyLimitSeconds: null, updatedAt: Date.now() },
        },
      };
    });
  };

  const handleAddIgnore = () => {
    const norm = normalizeRulePattern(newIgnoreDomain);
    if (!norm) return;
    setDraft((prev) => ({
      ...prev,
      ignoreDomains: prev.ignoreDomains.includes(norm)
        ? prev.ignoreDomains
        : [...prev.ignoreDomains, norm],
    }));
    setNewIgnoreDomain('');
  };

  const handleExportJson = () => {
    const payload = buildBackupPayload(draft, dailyRecords, domainMeta);
    triggerDownload(
      `screenly-backup-${toDateKey(new Date())}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
    showToastFeedback('ok', 'Exported JSON backup.', 3000);
  };

  const handleExportCsv = () => {
    const csv = buildCsvExport(dailyRecords, draft);
    triggerDownload(`screenly-usage-${toDateKey(new Date())}.csv`, csv, 'text/csv;charset=utf-8');
    showToastFeedback('ok', 'Exported CSV report.', 3000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const res = await importBackupPayload(raw, importMode);
      await sendBgMessage({ type: 'RELOAD_FROM_STORAGE' }).catch(() => undefined);
      if (importMode === 'replace') {
        const nextSettings = await getSettings();
        setDraft(nextSettings);
        applyAppearance(nextSettings.appearance);
        savedAppearanceRef.current = nextSettings.appearance;
      }
      await onDataMutated();
      showToastFeedback(
        'ok',
        `Imported ${res.importedDays} day(s) using ${importMode} mode.`,
        3000,
      );
    } catch (err) {
      showToastFeedback(
        'err',
        err instanceof Error ? err.message : 'Invalid backup JSON file.',
        3500,
      );
    } finally {
      e.target.value = '';
    }
  };

  const handlePruneNow = async () => {
    const allRecs = await getDailyRecords();
    const res = await pruneRecordsByRetention(allRecs, draft.retentionPeriod);
    await sendBgMessage({ type: 'RELOAD_FROM_STORAGE' }).catch(() => undefined);
    await onDataMutated();
    showToastFeedback(
      'ok',
      res.prunedCount > 0
        ? `Cleaned up ${res.prunedCount} expired day(s) of logs.`
        : 'All logs are already within your retention window.',
      3000,
    );
  };

  const handleLoadSample = async () => {
    await loadSamplePreviewData();
    await sendBgMessage({ type: 'RELOAD_FROM_STORAGE' }).catch(() => undefined);
    setHasSampleActive(true);
    await onDataMutated();
    showToastFeedback('ok', 'Loaded 14-day sample preview dataset.', 3000);
  };

  const handleResetSettings = async () => {
    let fresh: TrackerSettings;
    try {
      const res = await sendBgMessage({ type: 'RESET_ALL_SETTINGS' });
      fresh = res?.settings?.appearance ? res.settings : await resetAllSettingsOnly();
    } catch {
      fresh = await resetAllSettingsOnly();
    }
    setDraft(structuredClone(fresh));
    applyAppearance(fresh.appearance);
    savedAppearanceRef.current = fresh.appearance;
    await onDataMutated();
    setConfirmResetSettings(false);
    showToastFeedback(
      'ok',
      'All settings reset to defaults. Tracked browsing data was preserved.',
      3000,
    );
  };

  const handleClearSampleOnly = async () => {
    const res = await clearSampleDataOnly();
    await sendBgMessage({ type: 'RELOAD_FROM_STORAGE' }).catch(() => undefined);
    setHasSampleActive(false);
    await onDataMutated();
    setClearDialogOpen(false);
    setConfirmErasePersonal(false);
    showToastFeedback(
      'ok',
      res.clearedDays > 0
        ? 'Sample preview data removed. Your browsing history stays intact.'
        : 'No sample preview data was active.',
      3200,
    );
  };

  const handleClearPersonalData = async () => {
    await clearPersonalBrowsingDataOnly();
    await sendBgMessage({ type: 'RELOAD_FROM_STORAGE' }).catch(() => undefined);
    await onDataMutated();
    setClearDialogOpen(false);
    setConfirmErasePersonal(false);
    showToastFeedback('ok', 'All personal browsing data cleared. Settings preserved.', 3200);
  };

  const activeTabIndex = Math.max(
    0,
    TABS.findIndex((t) => t.id === activeTab),
  );
  const siteLimitsList = Object.values(draft.domainRules).filter(
    (r) => r.dailyLimitSeconds && r.dailyLimitSeconds > 0,
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Screenly Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseWithoutSave();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        style={{ width: 'min(940px, 95vw)', height: 'min(650px, 88vh)' }}
        className="relative screenly-modal-zoom screenly-modal-surface rounded-[22px] flex flex-col overflow-hidden outline-none"
      >
        {/* Pinned Header */}
        <div
          className="px-5 sm:px-6 py-4 flex items-center justify-between shrink-0"
          style={{ borderBottom: '1px solid var(--border-hairline)' }}
        >
          <div>
            <h2 className="screenly-wordmark text-base font-bold text-white">Screenly Settings</h2>
            <p className="text-xs text-zinc-400">
              All preferences, rules, and tracking history remain strictly local
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseWithoutSave}
            className="screenly-glass-btn w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Fixed-Height Middle Workspace */}
        <div className="flex flex-col sm:flex-row flex-1 min-h-0 overflow-hidden">
          <nav
            className="sm:w-52 p-3 shrink-0 border-b sm:border-b-0 sm:border-r"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="screenly-scroll relative flex sm:flex-col gap-1 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0">
              <div
                aria-hidden="true"
                className="hidden sm:block absolute left-0 right-0 rounded-xl pointer-events-none"
                style={{
                  backgroundColor: 'var(--bg-segmented-active)',
                  border: '1px solid var(--border-hairline)',
                  boxShadow: 'var(--highlight-top), 0 1px 4px rgba(0,0,0,0.08)',
                  height: `${indicatorRect.height}px`,
                  transform: `translate3d(0, ${
                    indicatorRect.ready ? indicatorRect.top : activeTabIndex * 40
                  }px, 0)`,
                  transition: 'transform 200ms var(--spring-ease), height 160ms ease',
                }}
              />
              {TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabButtonRefs.current[tab.id] = el;
                    }}
                    type="button"
                    onClick={() => handleSelectTab(tab.id)}
                    style={
                      isActive
                        ? { color: 'var(--text-primary)' }
                        : { color: 'var(--text-secondary)' }
                    }
                    className={`relative z-10 h-9 flex items-center gap-2.5 px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer shrink-0 border ${
                      isActive
                        ? 'bg-[var(--bg-segmented-active)] border-white/[0.1] sm:bg-transparent sm:border-transparent'
                        : 'border-transparent hover:opacity-90'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              className="hidden sm:flex flex-col gap-1.5 mt-5 pt-4 px-2"
              style={{ borderTop: '1px solid var(--border-hairline)' }}
            >
              <div
                className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                <Keyboard className="w-3 h-3" />
                <span>Shortcuts</span>
              </div>
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>Focus Mode</span>
                <kbd
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono"
                  style={{
                    backgroundColor: 'var(--bg-control)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Alt+F
                </kbd>
              </div>
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>Pause / Resume</span>
                <kbd
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono"
                  style={{
                    backgroundColor: 'var(--bg-control)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Alt+P
                </kbd>
              </div>
            </div>
          </nav>

          {/* Independently Scrollable Right Pane */}
          <div
            ref={contentPaneRef}
            className="screenly-scroll overscroll-contain flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5"
          >
            <div key={activeTab} className="screenly-tab-enter flex flex-col gap-5 pr-1">
              {activeTab === 'appearance' && (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-white mb-1">Theme</h3>
                    <p className="text-xs text-zinc-400 mb-3">
                      Switch instantaneously between Dark and Light mode across Popup and Dashboard.
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      {THEME_OPTIONS.map((t) => {
                        const selected = draft.appearance.theme === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => updateAppearance({ theme: t.id })}
                            style={
                              selected
                                ? {
                                    borderColor: 'var(--accent-color)',
                                    backgroundColor: 'var(--accent-soft)',
                                  }
                                : {
                                    borderColor: 'var(--border-hairline)',
                                    backgroundColor: 'var(--bg-subcard)',
                                  }
                            }
                            className="flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.98]"
                          >
                            <ThemeSwatch mode={t.id} />
                            <span className="text-xs font-semibold text-white truncate flex-1">
                              {t.name}
                            </span>
                            {selected && (
                              <Check
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--accent-color)' }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-1">Accent Color</h3>
                    <p className="text-xs text-zinc-400 mb-3">
                      Highlight accent for controls, active states, and progress rings.
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      {ACCENT_PRESETS.map((preset) => {
                        const selected = draft.appearance.accent === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => updateAppearance({ accent: preset.id })}
                            style={
                              selected
                                ? {
                                    borderColor: preset.hex,
                                    backgroundColor: `${preset.hex}20`,
                                  }
                                : {
                                    borderColor: 'var(--border-hairline)',
                                    backgroundColor: 'var(--bg-subcard)',
                                  }
                            }
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium text-white border transition-all cursor-pointer active:scale-[0.97]"
                          >
                            <span
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: preset.hex }}
                            />
                            {preset.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dashboard Layout Card Order */}
                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <LayoutGrid className="w-3.5 h-3.5 text-zinc-400" />
                        <h3 className="text-sm font-semibold text-white">
                          Dashboard Layout Order
                        </h3>
                      </div>
                      {JSON.stringify(
                        normalizeDashboardOrder(draft.appearance.dashboardCardOrder),
                      ) !== JSON.stringify(DEFAULT_DASHBOARD_CARD_ORDER) && (
                        <button
                          type="button"
                          onClick={() =>
                            updateAppearance({
                              dashboardCardOrder: [...DEFAULT_DASHBOARD_CARD_ORDER],
                            })
                          }
                          className="text-[11px] font-medium text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Reset Default
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 mb-3">
                      Arrange your six home dashboard blocks in positions #1 through #6.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {normalizeDashboardOrder(draft.appearance.dashboardCardOrder).map(
                        (cardId, idx, orderArr) => {
                          const meta = DASHBOARD_CARD_META[cardId];
                          const moveToSlot = (targetSlot: number) => {
                            if (targetSlot < 0 || targetSlot >= orderArr.length || targetSlot === idx) {
                              return;
                            }
                            const nextOrder = [...orderArr] as DashboardCardId[];
                            const tmp = nextOrder[idx];
                            nextOrder[idx] = nextOrder[targetSlot];
                            nextOrder[targetSlot] = tmp;
                            updateAppearance({ dashboardCardOrder: nextOrder });
                          };

                          return (
                            <div
                              key={cardId}
                              style={{
                                backgroundColor: 'var(--bg-subcard)',
                                borderColor: 'var(--border-hairline)',
                              }}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <SelectField
                                  compact
                                  ariaLabel={`Slot number for ${meta.title}`}
                                  value={String(idx)}
                                  onChange={(val) => moveToSlot(Number(val))}
                                  options={orderArr.map((_, slotIdx) => ({
                                    value: String(slotIdx),
                                    label: `#${slotIdx + 1}`,
                                  }))}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white truncate">
                                    {meta.title}
                                  </div>
                                  <div className="text-[10px] text-zinc-500 truncate">
                                    {meta.subtitle}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveToSlot(idx - 1)}
                                  aria-label={`Move ${meta.title} earlier`}
                                  className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === orderArr.length - 1}
                                  onClick={() => moveToSlot(idx + 1)}
                                  aria-label={`Move ${meta.title} later`}
                                  className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        },
                      )}
                    </div>
                  </div>

                  {(() => {
                    const holidayPref = resolveHolidayPreferences(draft.appearance);
                    if (!holidayPref.inSeason) return null;
                    return (
                      <div
                        className="pt-4 flex flex-col gap-2.5"
                        style={{ borderTop: '1px solid var(--border-hairline)' }}
                      >
                        <h3 className="text-sm font-semibold text-white">Holiday Edition</h3>

                        <div
                          className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl border"
                          style={{
                            backgroundColor: 'var(--bg-subcard)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <span className="text-xs font-semibold text-white">
                            Christmas Hat on Logo
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-label="Christmas Hat on Logo"
                            aria-checked={holidayPref.hatEnabled}
                            onClick={() =>
                              updateAppearance({
                                holidaySeasonYear: holidayPref.seasonYear,
                                holidayHatEnabled: !holidayPref.hatEnabled,
                                holidaySnowEnabled: holidayPref.snowEnabled,
                              })
                            }
                            style={
                              holidayPref.hatEnabled
                                ? { backgroundColor: 'var(--accent-color)' }
                                : undefined
                            }
                            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                              holidayPref.hatEnabled ? '' : 'bg-zinc-500/40'
                            }`}
                          >
                            <span
                              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                holidayPref.hatEnabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        <div
                          className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl border"
                          style={{
                            backgroundColor: 'var(--bg-subcard)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <span className="text-xs font-semibold text-white">Gentle Snowfall</span>
                          <button
                            type="button"
                            role="switch"
                            aria-label="Gentle Snowfall"
                            aria-checked={holidayPref.snowEnabled}
                            onClick={() =>
                              updateAppearance({
                                holidaySeasonYear: holidayPref.seasonYear,
                                holidayHatEnabled: holidayPref.hatEnabled,
                                holidaySnowEnabled: !holidayPref.snowEnabled,
                              })
                            }
                            style={
                              holidayPref.snowEnabled
                                ? { backgroundColor: 'var(--accent-color)' }
                                : undefined
                            }
                            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                              holidayPref.snowEnabled ? '' : 'bg-zinc-500/40'
                            }`}
                          >
                            <span
                              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                holidayPref.snowEnabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}

              {activeTab === 'general' && (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-white mb-1">
                      Tracking &amp; Display Mode
                    </h3>
                    <p className="text-xs text-zinc-400 mb-3">
                      Choose how visited sites are grouped and displayed across Popup &amp; Dashboard.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(
                        [
                          {
                            id: 'domain',
                            title: 'Website Domain / URL',
                            example: 'github.com · youtube.com',
                          },
                          {
                            id: 'title',
                            title: 'Website Title',
                            example: 'Pull Requests · GitHub',
                          },
                          {
                            id: 'hybrid',
                            title: 'Hybrid (Title + Domain)',
                            example: 'Title with domain subtitle',
                          },
                        ] as Array<{ id: TrackingDisplayMode; title: string; example: string }>
                      ).map((opt) => {
                        const active = draft.displayMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDraft((p) => ({ ...p, displayMode: opt.id }))}
                            style={
                              active
                                ? {
                                    borderColor: 'var(--accent-color)',
                                    backgroundColor: 'var(--accent-soft)',
                                  }
                                : {
                                    borderColor: 'var(--border-hairline)',
                                    backgroundColor: 'var(--bg-subcard)',
                                  }
                            }
                            className="p-3 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.98]"
                          >
                            <div className="text-xs font-semibold text-white">{opt.title}</div>
                            <div className="text-[11px] text-zinc-400 mt-1 truncate">
                              {opt.example}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-1">Smart Idle Detection</h3>
                    <p className="text-xs text-zinc-400 mb-3">
                      Automatically pause tracking after inactivity or system lock.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {[30, 60, 120, 300, 600].map((secs) => {
                        const selected = draft.idleThresholdSeconds === secs;
                        return (
                          <button
                            key={secs}
                            type="button"
                            onClick={() => setDraft((p) => ({ ...p, idleThresholdSeconds: secs }))}
                            style={
                              selected
                                ? {
                                    borderColor: 'var(--accent-color)',
                                    backgroundColor: 'var(--accent-soft)',
                                  }
                                : {
                                    borderColor: 'var(--border-hairline)',
                                    backgroundColor: 'var(--bg-subcard)',
                                  }
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white border cursor-pointer tabular-nums"
                          >
                            {secs < 60 ? `${secs}s` : `${secs / 60}m`}
                          </button>
                        );
                      })}
                      <div className="flex items-center gap-1.5 ml-1">
                        <input
                          type="number"
                          min={15}
                          max={3600}
                          value={draft.idleThresholdSeconds}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              idleThresholdSeconds: Math.max(15, Number(e.target.value) || 60),
                            }))
                          }
                          className="w-20 bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums"
                        />
                        <span className="text-xs text-zinc-500">sec</span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="pt-4 flex items-center justify-between gap-4"
                    style={{ borderTop: '1px solid var(--border-hairline)' }}
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Continue tracking while active audio/video plays
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Keeps counting when watching lectures or listening on the active tab without input.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.continueOnMedia}
                      onClick={() =>
                        setDraft((p) => ({ ...p, continueOnMedia: !p.continueOnMedia }))
                      }
                      style={
                        draft.continueOnMedia ? { backgroundColor: 'var(--accent-color)' } : undefined
                      }
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                        draft.continueOnMedia ? '' : 'bg-zinc-500/40'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          draft.continueOnMedia ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-1">
                      Mindful Breathing Pause
                    </h3>
                    <p className="text-xs text-zinc-400 mb-3">
                      Wait time required on the mindful overlay before unlocking +5 min override.
                    </p>
                    <div className="flex items-center gap-2">
                      {[0, 5, 10, 15].map((secs) => {
                        const selected = draft.mindfulPauseSeconds === secs;
                        return (
                          <button
                            key={secs}
                            type="button"
                            onClick={() => setDraft((p) => ({ ...p, mindfulPauseSeconds: secs }))}
                            style={
                              selected
                                ? {
                                    borderColor: 'var(--accent-color)',
                                    backgroundColor: 'var(--accent-soft)',
                                  }
                                : {
                                    borderColor: 'var(--border-hairline)',
                                    backgroundColor: 'var(--bg-subcard)',
                                  }
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white border cursor-pointer tabular-nums"
                          >
                            {secs === 0 ? 'Off (0s)' : `${secs}s`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'limits' && (
                <>
                  {/* Global Daily Limit */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Global Daily Screen Time Limit
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Draws the daily limit line and triggers mindful pause when reached.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            globalDailyLimitSeconds: p.globalDailyLimitSeconds
                              ? null
                              : 3 * 3600 + 1800,
                          }))
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          draft.globalDailyLimitSeconds
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                            : 'bg-[#0B0B0D] border-white/[0.08] text-zinc-400'
                        }`}
                      >
                        {draft.globalDailyLimitSeconds ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>

                    {draft.globalDailyLimitSeconds !== null && (
                      <div className="flex items-center gap-3 mt-2">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={23}
                            value={limitHours}
                            onChange={(e) =>
                              setGlobalLimitHM(Number(e.target.value) || 0, limitMinutes)
                            }
                            className="w-16 bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums"
                          />
                          <span className="text-xs text-zinc-400">hours</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={59}
                            step={5}
                            value={limitMinutes}
                            onChange={(e) =>
                              setGlobalLimitHM(limitHours, Number(e.target.value) || 0)
                            }
                            className="w-16 bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums"
                          />
                          <span className="text-xs text-zinc-400">minutes</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mindful Break & Eye-Rest Reminders */}
                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-emerald-400" />
                        <div>
                          <h3 className="text-sm font-semibold text-white">
                            Mindful Break &amp; Eye-Rest Reminders
                          </h3>
                          <p className="text-xs text-zinc-400">
                            Gentle reminder after continuous uninterrupted browsing.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            breakReminder: {
                              ...p.breakReminder,
                              enabled: !p.breakReminder.enabled,
                            },
                          }))
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          draft.breakReminder.enabled
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                            : 'bg-[#0B0B0D] border-white/[0.08] text-zinc-400'
                        }`}
                      >
                        {draft.breakReminder.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>

                    {draft.breakReminder.enabled && (
                      <div className="flex flex-col gap-3 mt-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-zinc-400 mr-1">Remind every:</span>
                          {[20, 30, 45, 60, 90].map((mins) => {
                            const sel = draft.breakReminder.intervalMinutes === mins;
                            return (
                              <button
                                key={mins}
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    breakReminder: { ...p.breakReminder, intervalMinutes: mins },
                                  }))
                                }
                                style={
                                  sel
                                    ? {
                                        borderColor: 'var(--accent-color)',
                                        backgroundColor: 'var(--accent-soft)',
                                      }
                                    : {
                                        borderColor: 'var(--border-hairline)',
                                        backgroundColor: 'var(--bg-subcard)',
                                      }
                                }
                                className="px-2.5 py-1 rounded-lg text-xs font-medium text-white border cursor-pointer tabular-nums"
                              >
                                {mins}m
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(
                            [
                              {
                                id: 'in_page',
                                title: 'In-Page Corner Banner',
                                desc: 'Works everywhere, zero permissions needed',
                              },
                              {
                                id: 'system',
                                title: 'System Notification + Fallback',
                                desc: 'Requests browser notification access',
                              },
                            ] as const
                          ).map((mode) => {
                            const sel = draft.breakReminder.delivery === mode.id;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() => handleSelectBreakDelivery(mode.id)}
                                style={
                                  sel
                                    ? {
                                        borderColor: 'var(--accent-color)',
                                        backgroundColor: 'var(--accent-soft)',
                                      }
                                    : {
                                        borderColor: 'var(--border-hairline)',
                                        backgroundColor: 'var(--bg-subcard)',
                                      }
                                }
                                className="p-2.5 rounded-xl border text-left cursor-pointer transition-all"
                              >
                                <div className="text-xs font-semibold text-white">{mode.title}</div>
                                <div className="text-[11px] text-zinc-400 mt-0.5">{mode.desc}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Scheduled Focus & Quiet Hours */}
                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <CalendarClock className="w-4 h-4 text-purple-400" />
                        <div>
                          <h3 className="text-sm font-semibold text-white">
                            Scheduled Focus &amp; Wind-Down Hours
                          </h3>
                          <p className="text-xs text-zinc-400">
                            Automatically activate distracting-site pauses on a recurring local schedule.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 mb-3">
                      {SCHEDULE_PRESETS.map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => handleAddSchedule(preset)}
                          className="screenly-glass-btn px-2.5 py-1.5 rounded-lg text-xs text-zinc-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-purple-400" />
                          <span>
                            {preset.name} ({formatScheduleWindow(preset.startMinutes, preset.endMinutes)})
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Custom Schedule Creator */}
                    <div
                      className="p-3 rounded-xl flex flex-col gap-2.5 mb-3"
                      style={{
                        backgroundColor: 'var(--bg-subcard)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={schedName}
                          onChange={(e) => setSchedName(e.target.value)}
                          placeholder="Schedule name"
                          className="flex-1 min-w-[130px] bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="time"
                          value={schedStart}
                          onChange={(e) => setSchedStart(e.target.value)}
                          className="bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2 py-1 text-xs text-white tabular-nums"
                        />
                        <span className="text-xs text-zinc-500">to</span>
                        <input
                          type="time"
                          value={schedEnd}
                          onChange={(e) => setSchedEnd(e.target.value)}
                          className="bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2 py-1 text-xs text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSchedule()}
                          className="screenly-primary-btn px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Add Schedule
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {WEEKDAY_PILLS.map((lbl, idx) => {
                            const on = schedDays.includes(idx);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  setSchedDays((prev) =>
                                    prev.includes(idx)
                                      ? prev.filter((d) => d !== idx)
                                      : [...prev, idx].sort(),
                                  )
                                }
                                style={
                                  on
                                    ? {
                                        borderColor: 'var(--accent-color)',
                                        backgroundColor: 'var(--accent-soft)',
                                      }
                                    : { borderColor: 'var(--border-hairline)' }
                                }
                                className="w-6 h-6 rounded-md text-[10px] font-semibold border text-white cursor-pointer"
                              >
                                {lbl}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {draft.categories
                            .filter((c) => c.valence === 'distracting' || schedCats.includes(c.id))
                            .map((cat) => {
                              const active = schedCats.includes(cat.id);
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() =>
                                    setSchedCats((prev) =>
                                      prev.includes(cat.id)
                                        ? prev.filter((id) => id !== cat.id)
                                        : [...prev, cat.id],
                                    )
                                  }
                                  className="px-2 py-0.5 rounded-full text-[10px] border cursor-pointer"
                                  style={{
                                    backgroundColor: active ? `${cat.color}22` : 'transparent',
                                    borderColor: active ? `${cat.color}66` : 'var(--border-hairline)',
                                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                                  }}
                                >
                                  {cat.name}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    </div>

                    {(draft.focusSchedules ?? []).length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        {draft.focusSchedules.map((sched) => (
                          <div
                            key={sched.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B0B0D] border border-white/[0.08] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{sched.name}</div>
                              <div className="text-[11px] text-zinc-400 tabular-nums">
                                {formatScheduleWindow(sched.startMinutes, sched.endMinutes)} ·{' '}
                                {sched.days.map((d) => WEEKDAY_PILLS[d]).join(' ')}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    focusSchedules: p.focusSchedules.map((s) =>
                                      s.id === sched.id ? { ...s, enabled: !s.enabled } : s,
                                    ),
                                  }))
                                }
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                                  sched.enabled
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                                    : 'border-white/[0.1] text-zinc-400'
                                }`}
                              >
                                {sched.enabled ? 'On' : 'Off'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    focusSchedules: p.focusSchedules.filter((s) => s.id !== sched.id),
                                  }))
                                }
                                className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                                aria-label={`Delete schedule ${sched.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Per-Category Daily Limits */}
                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-2">
                      Per-Category Limits (min/day)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {draft.categories.map((cat) => {
                        const mins = cat.dailyLimitSeconds
                          ? Math.round(cat.dailyLimitSeconds / 60)
                          : '';
                        return (
                          <div
                            key={cat.id}
                            className="flex items-center justify-between gap-2 bg-[#0B0B0D] border border-white/[0.08] rounded-xl px-3 py-2"
                          >
                            <span className="inline-flex items-center gap-2 text-xs text-zinc-200 truncate">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: cat.color }}
                              />
                              <span className="truncate">{cat.name}</span>
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={720}
                              placeholder="None"
                              value={mins}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraft((p) => ({
                                  ...p,
                                  categories: p.categories.map((c) =>
                                    c.id === cat.id
                                      ? { ...c, dailyLimitSeconds: val > 0 ? val * 60 : null }
                                      : c,
                                  ),
                                }));
                              }}
                              className="w-16 bg-white/[0.04] border border-white/[0.1] rounded-md px-2 py-1 text-xs text-white text-right tabular-nums placeholder-zinc-500"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Per-Site Daily Limits */}
                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-2">Per-Site Daily Limits</h3>
                    <div className="flex gap-2 mb-3">
                      <input
                        type="text"
                        value={newSiteLimitDomain}
                        onChange={(e) => setNewSiteLimitDomain(e.target.value)}
                        placeholder="youtube.com, youtube.com/shorts, or *.social.com"
                        className="flex-1 bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs text-white placeholder-zinc-500"
                      />
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={newSiteLimitMins}
                        onChange={(e) =>
                          setNewSiteLimitMins(Math.max(1, Number(e.target.value) || 30))
                        }
                        className="w-20 bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleAddSiteLimit}
                        className="screenly-primary-btn px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>

                    {siteLimitsList.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {siteLimitsList.map((rule) => (
                          <span
                            key={rule.domain}
                            className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0B0B0D] border border-white/[0.1] text-xs text-zinc-200"
                          >
                            <span>{rule.domain}</span>
                            <span className="text-zinc-400 tabular-nums">
                              {Math.round((rule.dailyLimitSeconds ?? 0) / 60)}m
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSiteLimit(rule.domain)}
                              className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                              aria-label={`Remove limit for ${rule.domain}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Focus / Pomodoro Defaults */}
                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-2">
                      Focus / Pomodoro Defaults
                    </h3>
                    <div className="flex flex-wrap items-center gap-4 mb-3">
                      <label className="flex items-center gap-2 text-xs text-zinc-300">
                        <span>Focus:</span>
                        <input
                          type="number"
                          min={1}
                          max={240}
                          value={draft.focusDefaultMinutes}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              focusDefaultMinutes: Math.max(1, Number(e.target.value) || 25),
                            }))
                          }
                          className="w-16 bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2 py-1 text-xs text-white tabular-nums"
                        />
                        <span className="text-zinc-500">min</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-zinc-300">
                        <span>Break:</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={draft.focusBreakMinutes}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              focusBreakMinutes: Math.max(1, Number(e.target.value) || 5),
                            }))
                          }
                          className="w-16 bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-2 py-1 text-xs text-white tabular-nums"
                        />
                        <span className="text-zinc-500">min</span>
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.categories.map((cat) => {
                        const blocked = draft.focusBlockedCategoryIds.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                focusBlockedCategoryIds: blocked
                                  ? p.focusBlockedCategoryIds.filter((id) => id !== cat.id)
                                  : [...p.focusBlockedCategoryIds, cat.id],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border cursor-pointer"
                            style={{
                              backgroundColor: blocked ? `${cat.color}22` : 'transparent',
                              borderColor: blocked ? `${cat.color}66` : 'var(--border-hairline)',
                              color: blocked ? 'var(--text-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'categories' && (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-white mb-1">
                      Categories &amp; Productivity Scoring
                    </h3>
                    <p className="text-xs text-zinc-400 mb-3">
                      Click any category&apos;s classification pill to switch between Productive, Neutral, or Distracting.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="e.g., Research or Client Work"
                        className="flex-1 min-w-[160px] bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs text-white placeholder-zinc-500"
                      />
                      <div className="flex items-center gap-1">
                        {COLOR_SWATCHES.slice(0, 6).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setNewCatColor(c)}
                            className={`w-5 h-5 rounded-full cursor-pointer ${
                              newCatColor === c ? 'ring-2 ring-blue-400 ring-offset-2 ring-offset-[var(--bg-modal)]' : ''
                            }`}
                            style={{ backgroundColor: c }}
                            aria-label={`Select color ${c}`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleAddCategory}
                        className="screenly-primary-btn px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {draft.categories.map((cat) => {
                        const valence = cat.valence ?? 'neutral';
                        const vMeta = VALENCE_LABELS[valence];
                        const isEditing = editingCatId === cat.id;

                        if (isEditing) {
                          const commitEdit = () => {
                            const trimmed = editingCatName.trim();
                            if (trimmed) {
                              setDraft((p) => ({
                                ...p,
                                categories: p.categories.map((c) =>
                                  c.id === cat.id
                                    ? { ...c, name: trimmed, color: editingCatColor }
                                    : c,
                                ),
                              }));
                            }
                            setEditingCatId(null);
                          };

                          return (
                            <div
                              key={cat.id}
                              className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B0B0D] border border-blue-500/40 text-xs"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={editingCatName}
                                onChange={(e) => setEditingCatName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitEdit();
                                  } else if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    setEditingCatId(null);
                                  }
                                }}
                                aria-label="Edit category name"
                                className="flex-1 min-w-[140px] bg-white/[0.04] border border-white/[0.12] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-blue-400"
                              />
                              <div className="flex items-center gap-1">
                                {COLOR_SWATCHES.slice(0, 6).map((c) => (
                                  <button
                                    key={c}
                                    type="button"
                                    onClick={() => setEditingCatColor(c)}
                                    className={`w-4 h-4 rounded-full cursor-pointer ${
                                      editingCatColor === c ? 'ring-2 ring-white/80' : ''
                                    }`}
                                    style={{ backgroundColor: c }}
                                    aria-label={`Pick color ${c}`}
                                  />
                                ))}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={commitEdit}
                                  className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/30 cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium"
                                  aria-label="Save category edit"
                                >
                                  <Check className="w-3 h-3" /> Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCatId(null)}
                                  className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                                  aria-label="Cancel category edit"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={cat.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#0B0B0D] border border-white/[0.08] text-xs"
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: cat.color }}
                              />
                              <span className="text-zinc-200 truncate">{cat.name}</span>
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleCycleValence(cat.id)}
                                title="Click to toggle Productive / Neutral / Distracting"
                                className={`px-2 py-0.5 rounded-full text-[10px] font-medium border cursor-pointer transition-colors ${vMeta.colorClass}`}
                              >
                                {vMeta.label}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setEditingCatName(cat.name);
                                  setEditingCatColor(cat.color);
                                }}
                                title="Rename category"
                                aria-label={`Edit ${cat.name}`}
                                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              {!cat.isDefault && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCategory(cat.id)}
                                  className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                                  aria-label={`Delete ${cat.name}`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-2">Custom Domain Rules</h3>
                    <div className="flex flex-wrap gap-2 mb-3">
                      <input
                        type="text"
                        value={newRuleDomain}
                        onChange={(e) => setNewRuleDomain(e.target.value)}
                        placeholder="e.g., linear.app, youtube.com/shorts, *.corp.com"
                        className="flex-1 min-w-[140px] bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs text-white placeholder-zinc-500"
                      />
                      <SelectField
                        ariaLabel="Domain rule category"
                        value={newRuleCatId}
                        onChange={setNewRuleCatId}
                        options={draft.categories.map((c) => ({
                          value: c.id,
                          label: c.name,
                          dotColor: c.color,
                        }))}
                      />
                      <button
                        type="button"
                        onClick={handleAddDomainRule}
                        className="screenly-primary-btn px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Save Rule
                      </button>
                    </div>

                    <div className="flex flex-col gap-1.5 mb-4">
                      {Object.values(draft.domainRules).length === 0 ? (
                        <p className="text-xs text-zinc-500">
                          Built-in dictionary auto-categorizes 240+ domains plus .edu/.gov TLDs and keyword rules automatically.
                        </p>
                      ) : (
                        Object.values(draft.domainRules).map((rule) => {
                          const cat = draft.categories.find((c) => c.id === rule.categoryId);
                          return (
                            <div
                              key={rule.domain}
                              className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0B0B0D] border border-white/[0.08] text-xs"
                            >
                              <span className="text-zinc-200 font-medium">{rule.domain}</span>
                              <div className="flex items-center gap-2.5">
                                <span style={{ color: cat?.color ?? '#A1A1AA' }}>
                                  {cat?.name ?? rule.categoryId}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraft((p) => {
                                      const copy = { ...p.domainRules };
                                      delete copy[rule.domain];
                                      return { ...p, domainRules: copy };
                                    })
                                  }
                                  className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                                  aria-label={`Delete rule for ${rule.domain}`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-2">
                      Keyword Auto-Categorization Rules
                    </h3>
                    <div className="flex flex-wrap gap-2 mb-3">
                      <input
                        type="text"
                        value={newKeyword}
                        onChange={(e) => setNewKeyword(e.target.value)}
                        placeholder="Keyword or /regex/i (e.g. tutorial, /shorts/i)"
                        className="flex-1 min-w-[140px] bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs text-white placeholder-zinc-500"
                      />
                      <SelectField
                        ariaLabel="Keyword rule category"
                        value={newKeywordCatId}
                        onChange={setNewKeywordCatId}
                        options={draft.categories.map((c) => ({
                          value: c.id,
                          label: c.name,
                          dotColor: c.color,
                        }))}
                      />
                      <button
                        type="button"
                        onClick={handleAddKeywordRule}
                        className="screenly-glass-btn px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                      >
                        Add Keyword
                      </button>
                    </div>
                    {draft.keywordRules.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {draft.keywordRules.map((kr) => {
                          const cat = draft.categories.find((c) => c.id === kr.categoryId);
                          return (
                            <span
                              key={kr.id}
                              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0B0B0D] border border-white/[0.08] text-xs"
                            >
                              <span className="text-zinc-200">&ldquo;{kr.keyword}&rdquo;</span>
                              <span style={{ color: cat?.color ?? '#A1A1AA' }}>
                                → {cat?.name ?? kr.categoryId}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    keywordRules: p.keywordRules.filter((item) => item.id !== kr.id),
                                  }))
                                }
                                className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                                aria-label={`Remove keyword ${kr.keyword}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'ignore' && (
                <div>
                  <h3 className="text-sm font-semibold text-white mb-1">
                    Ignored Domains &amp; Whitelist
                  </h3>
                  <p className="text-xs text-zinc-400 mb-3">
                    Domains listed here (plus browser-internal pages) are excluded from tracking and limits.
                  </p>

                  <div className="flex gap-2 mb-4">
                    <input
                      type="text"
                      value={newIgnoreDomain}
                      onChange={(e) => setNewIgnoreDomain(e.target.value)}
                      placeholder="e.g., localhost, *.internal.local, or youtube.com/shorts"
                      className="flex-1 bg-[#0B0B0D] border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs text-white placeholder-zinc-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddIgnore}
                      className="screenly-primary-btn px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Exclude
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {draft.ignoreDomains.map((dom) => (
                      <span
                        key={dom}
                        className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0B0B0D] border border-white/[0.1] text-xs text-zinc-200"
                      >
                        <span>{dom}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              ignoreDomains: p.ignoreDomains.filter((d) => d !== dom),
                            }))
                          }
                          className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                          aria-label={`Remove ${dom}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'data' && (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-white mb-2">Export Local Data</h3>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handleExportJson}
                        className="screenly-glass-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Export Backup (JSON)
                      </button>
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="screenly-glass-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Export Report (CSV)
                      </button>
                    </div>
                  </div>

                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-2">Import JSON Backup</h3>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <SelectField
                        ariaLabel="Import mode"
                        value={importMode}
                        onChange={(v) => setImportMode(v as 'merge' | 'replace')}
                        options={[
                          { value: 'merge', label: 'Merge with existing' },
                          { value: 'replace', label: 'Replace all data' },
                        ]}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="screenly-glass-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" /> Choose JSON File
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={handleImportFile}
                      />
                    </div>
                  </div>

                  {/* Private / Incognito Tab Tracking */}
                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-white mb-1">
                          Track Private Tabs Privately
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Count time spent in Incognito / Private windows under an anonymous
                          &ldquo;Private Tab&rdquo; bucket without saving any domains, URLs, or page titles.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(draft.trackIncognitoPrivately)}
                        aria-label="Track Private Tabs Privately"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            trackIncognitoPrivately: !p.trackIncognitoPrivately,
                          }))
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                          draft.trackIncognitoPrivately
                            ? 'bg-emerald-500/80 border-emerald-400/60'
                            : 'bg-white/[0.08] border-white/[0.14]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            draft.trackIncognitoPrivately ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Data Retention Auto-Cleanup */}
                  <div className="pt-4" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <h3 className="text-sm font-semibold text-white mb-1">
                      Data Retention Auto-Cleanup
                    </h3>
                    <p className="text-xs text-zinc-400 mb-2.5">
                      Automatically prune older hourly logs from IndexedDB and local storage.
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap gap-2">
                        {RETENTION_OPTIONS.map((opt) => {
                          const selected = draft.retentionPeriod === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({ ...p, retentionPeriod: opt.id }))
                              }
                              style={
                                selected
                                  ? {
                                      borderColor: 'var(--accent-color)',
                                      backgroundColor: 'var(--accent-soft)',
                                    }
                                  : {
                                      borderColor: 'var(--border-hairline)',
                                      backgroundColor: 'var(--bg-subcard)',
                                    }
                              }
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-white border cursor-pointer"
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={handlePruneNow}
                        className="screenly-glass-btn px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-200 hover:text-white cursor-pointer"
                      >
                        Prune Now
                      </button>
                    </div>
                  </div>

                  <div
                    className="pt-4 flex flex-col gap-3"
                    style={{ borderTop: '1px solid var(--border-hairline)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={handleLoadSample}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-500/12 border border-blue-500/35 text-xs font-medium text-blue-500 hover:bg-blue-500/20 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Load 14-Day Sample Preview
                      </button>

                      {!confirmResetSettings ? (
                        <button
                          type="button"
                          onClick={() => {
                            setClearDialogOpen(false);
                            setConfirmResetSettings(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs font-medium text-amber-500 hover:bg-amber-500/20 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reset All Settings
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleResetSettings}
                            className="px-3 py-2 rounded-xl bg-amber-500 text-black text-xs font-semibold hover:bg-amber-400 cursor-pointer"
                          >
                            Confirm Reset Settings
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetSettings(false)}
                            className="px-2.5 py-2 rounded-xl text-xs text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2" style={{ borderTop: '1px solid var(--border-hairline)' }}>
                      <span className="text-[11px] text-zinc-500">
                        Reset Settings keeps tracked history. Clear Data lets you remove sample preview or personal logs separately.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmResetSettings(false);
                          setConfirmErasePersonal(false);
                          setClearDialogOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/35 text-xs font-medium text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Clear Data
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Pinned Footer */}
        <div
          className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderTop: '1px solid var(--border-hairline)',
          }}
        >
          <div className="min-w-0 flex-1">
            {feedback && (
              <div
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all duration-200 ${
                  feedbackVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1 pointer-events-none'
                } ${
                  feedback.kind === 'ok'
                    ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-500'
                    : 'bg-rose-500/12 border-rose-500/35 text-rose-500'
                }`}
              >
                {feedback.kind === 'ok' && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{feedback.text}</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCloseWithoutSave}
              style={{ color: 'var(--text-secondary)' }}
              className="px-4 py-2 rounded-xl text-xs font-medium hover:opacity-80 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="screenly-primary-btn px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5 min-w-[116px] justify-center transition-all duration-200"
            >
              {saving ? (
                'Saving...'
              ) : justSaved ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Saved</span>
                </>
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </div>
      </div>

      {clearDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose Data to Clear"
          className="fixed inset-0 z-[1050] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setClearDialogOpen(false);
              setConfirmErasePersonal(false);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl p-5 flex flex-col gap-3.5 screenly-card"
            style={{
              backgroundColor: 'var(--bg-modal)',
              border: '1px solid var(--border-hairline-strong)',
              boxShadow: 'var(--modal-shadow)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">Clear Local Data</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Choose which dataset to remove from this device.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Clear Data Dialog"
                onClick={() => {
                  setClearDialogOpen(false);
                  setConfirmErasePersonal(false);
                }}
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleClearSampleOnly}
              disabled={!hasSampleActive}
              style={{
                backgroundColor: 'var(--bg-subcard)',
                borderColor: 'var(--border-hairline-strong)',
              }}
              className="w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:border-blue-500/45 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="text-xs font-semibold text-white">
                    Clear All Sample Data
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                  Removes only the 14-day sample preview dataset. All real browsing history stays intact.
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                  hasSampleActive
                    ? 'bg-blue-500/15 text-blue-400 border border-blue-500/35'
                    : 'bg-white/[0.05] text-zinc-500 border border-white/[0.08]'
                }`}
              >
                {hasSampleActive ? 'Active' : 'Not loaded'}
              </span>
            </button>

            <div
              style={{
                backgroundColor: 'var(--bg-subcard)',
                borderColor: 'var(--border-hairline-strong)',
              }}
              className="w-full p-3.5 rounded-xl border flex flex-col gap-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="text-xs font-semibold text-white">
                      Clear All Your Browsing Data
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                    Erases all personally tracked sites, visits, and hourly logs on this device. Extension settings remain intact.
                  </p>
                </div>
              </div>

              {!confirmErasePersonal ? (
                <button
                  type="button"
                  onClick={() => setConfirmErasePersonal(true)}
                  className="self-end px-3 py-1.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-xs font-medium text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                >
                  Clear My Browsing Data
                </button>
              ) : (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmErasePersonal(false)}
                    className="px-2.5 py-1.5 rounded-xl text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPersonalData}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer"
                  >
                    Confirm Erase My Data
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  setClearDialogOpen(false);
                  setConfirmErasePersonal(false);
                }}
                style={{ color: 'var(--text-secondary)' }}
                className="px-3.5 py-1.5 rounded-xl text-xs font-medium hover:opacity-80 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
};
