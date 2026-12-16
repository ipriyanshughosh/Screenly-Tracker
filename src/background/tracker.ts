import { isScheduleActiveAt } from '../shared/analytics';
import { browser, openOrFocusDashboard, updateToolbarBadge } from '../shared/browserApi';
import {
  cleanPageTitle,
  isDomainIgnored,
  makeTitleEntryKey,
  resolveDomainCategory,
  resolveSiteDailyLimit,
  resolveTrackableTarget,
} from '../shared/categorization';
import {
  ALARMS,
  DEBOUNCE_PERSIST_MS,
  DEFAULT_FOCUS_STATE,
  DEFAULT_LIVE_SESSION,
  HEARTBEAT_MINUTES,
  MAX_UNFLUSHED_GAP_MS,
  OVERRIDE_DURATION_MS,
} from '../shared/constants';
import type { ContentPushMessage, ExtensionRequest } from '../shared/messaging';
import {
  applySlicesToRecords,
  getDailyRecords,
  getDomainMeta,
  getFocusState,
  getLiveSession,
  getOverrides,
  getSettings,
  pruneDomainMeta,
  pruneRecordsByRetention,
  resetAllSettingsOnly,
  sanitizeFaviconDataUri,
  saveDailyRecords,
  saveDomainMeta,
  saveFocusState,
  saveLiveSession,
  saveOverrides,
  saveSettings,
} from '../shared/storage';
import { splitIntervalByHour, toDateKey } from '../shared/time';
import type {
  BlockStatus,
  DailyRecord,
  DomainMeta,
  FocusState,
  LimitOverride,
  LiveSession,
  LiveSnapshot,
  PauseReason,
  TrackerSettings,
} from '../shared/types';

interface EngineState {
  settings: TrackerSettings;
  records: Record<string, DailyRecord>;
  domainMeta: Record<string, DomainMeta>;
  session: LiveSession;
  focus: FocusState;
  overrides: Record<string, LimitOverride>;
  dirtyStorage: boolean;
  isSystemIdle: boolean;
  isWindowFocused: boolean;
  continuousActiveMs: number;
  breakSnoozedUntil: number;
}

export function computeBlockStatus(
  domain: string | null,
  todayRecord: DailyRecord | undefined,
  settings: TrackerSettings,
  focus: FocusState,
  overrides: Record<string, LimitOverride>,
  now = Date.now(),
  options?: {
    titleOrUrl?: string | null;
    rawUrl?: string | null;
    domainMeta?: Record<string, DomainMeta>;
  },
): BlockStatus {
  const pauseSecs = settings.mindfulPauseSeconds ?? 5;
  if (!domain) {
    return { blocked: false, mindfulPauseSeconds: pauseSecs };
  }

  if (isDomainIgnored(domain, settings.ignoreDomains, options?.rawUrl)) {
    return { blocked: false, mindfulPauseSeconds: pauseSecs };
  }

  const resolvedTitleOrUrl = options?.titleOrUrl ?? options?.domainMeta?.[domain]?.lastTitle;
  const category = resolveDomainCategory(domain, settings, resolvedTitleOrUrl);
  const domainsMap = todayRecord?.domains ?? {};

  // 1. Focus Mode block (highest mindfulness priority)
  if (focus.active && focus.mode === 'focus' && (!focus.endsAt || focus.endsAt > now)) {
    if (focus.blockedCategoryIds.includes(category.id)) {
      const overrideKey = `focus:${category.id}`;
      const override = overrides[overrideKey];
      if (!override || override.expiresAt <= now) {
        return {
          blocked: true,
          reasonType: 'focus_mode',
          overrideKey,
          domain,
          categoryId: category.id,
          categoryName: category.name,
          categoryColor: category.color,
          focusEndsAt: focus.endsAt,
          mindfulPauseSeconds: pauseSecs,
        };
      }
    }
  }

  // 1b. Scheduled Focus / Quiet Hours
  for (const sched of settings.focusSchedules ?? []) {
    if (!isScheduleActiveAt(sched, now)) continue;
    if (sched.blockedCategoryIds.includes(category.id)) {
      const overrideKey = `sched:${sched.id}:${category.id}`;
      const override = overrides[overrideKey];
      if (!override || override.expiresAt <= now) {
        return {
          blocked: true,
          reasonType: 'scheduled_focus',
          scheduleName: sched.name,
          overrideKey,
          domain,
          categoryId: category.id,
          categoryName: category.name,
          categoryColor: category.color,
          mindfulPauseSeconds: pauseSecs,
        };
      }
    }
  }

  // 2. Per-site daily limit
  const siteLimit = resolveSiteDailyLimit(domain, settings, options?.rawUrl);
  const siteUsed = domainsMap[domain] ?? 0;
  if (siteLimit && siteLimit > 0 && siteUsed >= siteLimit) {
    const overrideKey = `site:${domain}`;
    const override = overrides[overrideKey];
    if (!override || override.expiresAt <= now) {
      return {
        blocked: true,
        reasonType: 'site_limit',
        overrideKey,
        domain,
        categoryId: category.id,
        categoryName: category.name,
        categoryColor: category.color,
        usedSeconds: siteUsed,
        limitSeconds: siteLimit,
        mindfulPauseSeconds: pauseSecs,
      };
    }
  }

  // 3. Per-category daily limit
  if (category.dailyLimitSeconds && category.dailyLimitSeconds > 0) {
    let catUsed = 0;
    for (const [dom, secs] of Object.entries(domainsMap)) {
      if (resolveDomainCategory(dom, settings, options?.domainMeta?.[dom]?.lastTitle).id === category.id) {
        catUsed += secs;
      }
    }
    if (catUsed >= category.dailyLimitSeconds) {
      const overrideKey = `cat:${category.id}`;
      const override = overrides[overrideKey];
      if (!override || override.expiresAt <= now) {
        return {
          blocked: true,
          reasonType: 'category_limit',
          overrideKey,
          domain,
          categoryId: category.id,
          categoryName: category.name,
          categoryColor: category.color,
          usedSeconds: catUsed,
          limitSeconds: category.dailyLimitSeconds,
          mindfulPauseSeconds: pauseSecs,
        };
      }
    }
  }

  // 4. Global daily limit
  if (settings.globalDailyLimitSeconds && settings.globalDailyLimitSeconds > 0) {
    const totalUsed = Object.values(domainsMap).reduce((acc, v) => acc + v, 0);
    if (totalUsed >= settings.globalDailyLimitSeconds) {
      const overrideKey = 'global';
      const override = overrides[overrideKey];
      if (!override || override.expiresAt <= now) {
        return {
          blocked: true,
          reasonType: 'global_limit',
          overrideKey,
          domain,
          categoryId: category.id,
          categoryName: category.name,
          categoryColor: category.color,
          usedSeconds: totalUsed,
          limitSeconds: settings.globalDailyLimitSeconds,
          mindfulPauseSeconds: pauseSecs,
        };
      }
    }
  }

  return { blocked: false, mindfulPauseSeconds: pauseSecs };
}

export class ScreenlyTrackerEngine {
  private state: EngineState | null = null;
  private initPromise: Promise<EngineState> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private activePopupPorts = 0;
  private lastPopupClosedAt = 0;
  private lastUnfocusedSession: {
    tabId: number;
    domain: string;
    continuousActiveMs: number;
    at: number;
  } | null = null;

  async init(): Promise<EngineState> {
    if (this.state) return this.state;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const [settings, records, domainMeta, session, focus, overrides] = await Promise.all([
        getSettings(),
        getDailyRecords(),
        getDomainMeta(),
        getLiveSession(),
        getFocusState(),
        getOverrides(),
      ]);

      this.state = {
        settings,
        records,
        domainMeta,
        session,
        focus,
        overrides,
        dirtyStorage: false,
        isSystemIdle: false,
        isWindowFocused: true,
        continuousActiveMs: 0,
        breakSnoozedUntil: 0,
      };

      const now = Date.now();
      this.reconcileTimersAndState(now);
      const pruned = await pruneRecordsByRetention(
        this.state.records,
        this.state.settings.retentionPeriod,
        toDateKey(new Date(now)),
      );
      this.state.records = pruned.records;
      await this.configureAlarmsAndIdle();
      await this.flushElapsed(now, { persistNow: true });
      await this.syncBadge(now);
      return this.state;
    })();

    try {
      return await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  private reconcileTimersAndState(now: number): void {
    if (!this.state) return;
    const { focus, overrides } = this.state;
    if (focus.active && focus.endsAt && focus.endsAt <= now) {
      this.state.focus = { ...DEFAULT_FOCUS_STATE };
      void saveFocusState(this.state.focus);
    }
    let prunedAny = false;
    for (const [k, ov] of Object.entries(overrides)) {
      if (!ov || ov.expiresAt <= now) {
        delete overrides[k];
        prunedAny = true;
      }
    }
    if (prunedAny) {
      void saveOverrides(overrides);
    }
  }

  private async configureAlarmsAndIdle(): Promise<void> {
    if (!this.state) return;
    try {
      browser.idle?.setDetectionInterval?.(Math.max(15, this.state.settings.idleThresholdSeconds));
    } catch {
      // Ignore on mobile browsers or test environments without idle API
    }
    try {
      if (browser.alarms?.get && browser.alarms?.create) {
        const existing = await browser.alarms.get(ALARMS.HEARTBEAT);
        if (!existing) {
          browser.alarms.create(ALARMS.HEARTBEAT, { periodInMinutes: HEARTBEAT_MINUTES });
        }
      }
    } catch {
      // Ignore in test environment
    }
  }

  private scheduleDebouncedPersist(): void {
    if (!this.state) return;
    this.state.dirtyStorage = true;
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.persistDirty();
    }, DEBOUNCE_PERSIST_MS);
  }

  async persistDirty(): Promise<void> {
    if (!this.state) return;
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (!this.state.dirtyStorage) return;
    this.state.dirtyStorage = false;
    await Promise.all([
      saveDailyRecords(this.state.records),
      saveDomainMeta(this.state.domainMeta),
      saveLiveSession(this.state.session),
    ]);
  }

  /**
   * Attributes elapsed time from the current active session up to `now`,
   * capping single un-flushed gaps to protect against OS sleep inflation.
   */
  async flushElapsed(now = Date.now(), opts?: { persistNow?: boolean }): Promise<void> {
    const state = this.state ?? (await this.init());
    const { session, settings } = state;

    if (!session.active || !session.domain || session.lastFlushedAt <= 0 || now <= session.lastFlushedAt) {
      if (opts?.persistNow) {
        await this.persistDirty();
      }
      return;
    }

    // Do not continue attributing time if the domain is currently blocked by a mindful overlay
    const todayKey = toDateKey(new Date(now));
    const block = computeBlockStatus(
      session.domain,
      state.records[todayKey],
      settings,
      state.focus,
      state.overrides,
      now,
      {
        titleOrUrl: session.title,
        rawUrl: session.url,
        domainMeta: state.domainMeta,
      },
    );

    if (!block.blocked) {
      const rawDeltaMs = now - session.lastFlushedAt;
      const effectiveDeltaMs = Math.min(rawDeltaMs, MAX_UNFLUSHED_GAP_MS);
      const effectiveStart = now - effectiveDeltaMs;
      const slices = splitIntervalByHour(effectiveStart, now);
      if (slices.length > 0) {
        applySlicesToRecords(state.records, session.domain, slices, now, session.title);
        state.dirtyStorage = true;
      }

      if (state.settings.breakReminder?.enabled && now >= state.breakSnoozedUntil) {
        state.continuousActiveMs += effectiveDeltaMs;
        const thresholdMs = Math.max(5, state.settings.breakReminder.intervalMinutes) * 60_000;
        if (state.continuousActiveMs >= thresholdMs) {
          state.continuousActiveMs = 0;
          await this.triggerBreakReminder(
            session.tabId,
            state.settings.breakReminder.intervalMinutes,
            state.settings.breakReminder.delivery,
          );
        }
      }
    }

    session.lastFlushedAt = now;

    if (opts?.persistNow) {
      await this.persistDirty();
    } else {
      this.scheduleDebouncedPersist();
    }
  }

  private async triggerBreakReminder(
    tabId: number | null,
    intervalMinutes: number,
    delivery: 'in_page' | 'system',
  ): Promise<void> {
    if (delivery === 'system') {
      try {
        const hasPerm = await browser.permissions?.contains?.({ permissions: ['notifications'] });
        if (hasPerm && browser.notifications?.create) {
          await browser.notifications.create(`screenly-break-${Date.now()}`, {
            type: 'basic',
            iconUrl: 'icons/icon-128.png',
            title: 'Screenly Mindful Break',
            message: `${intervalMinutes}m of continuous screen time. Look 20ft away for 20 seconds and stretch.`,
          });
          return;
        }
      } catch {
        // Fallback to in-page toast
      }
    }

    if (tabId == null) return;
    try {
      const msg: ContentPushMessage = { type: 'SCREENLY_SHOW_BREAK_TOAST', intervalMinutes };
      await browser.tabs.sendMessage(tabId, msg);
    } catch {
      // Ignore on restricted pages
    }
  }

  private async pushTabOverlayState(tabId: number | null, block: BlockStatus): Promise<void> {
    if (tabId == null) return;
    const msg: ContentPushMessage = block.blocked
      ? { type: 'SCREENLY_SHOW_BLOCK', status: block }
      : { type: 'SCREENLY_CLEAR_BLOCK' };
    try {
      await browser.tabs.sendMessage(tabId, msg);
    } catch {
      // Tab may not have content script (e.g. chrome:// or pre-extension tab)
    }
  }

  async onPopupConnected(): Promise<void> {
    this.activePopupPorts += 1;
    const state = await this.init();
    const now = Date.now();
    if (
      !state.session.active &&
      state.session.pauseReason === 'unfocused' &&
      !state.settings.trackingPaused &&
      !state.isSystemIdle
    ) {
      await this.syncActiveTabFromBrowser(now, { allowUnfocusedLastWindow: true });
    }
  }

  onPopupDisconnected(): void {
    this.activePopupPorts = Math.max(0, this.activePopupPorts - 1);
    this.lastPopupClosedAt = Date.now();
  }

  async syncActiveTabFromBrowser(
    now = Date.now(),
    options?: { allowUnfocusedLastWindow?: boolean },
  ): Promise<void> {
    const state = this.state ?? (await this.init());
    try {
      if (browser.windows?.getLastFocused) {
        const win = await browser.windows.getLastFocused({ populate: true });
        const popupGrace =
          Boolean(options?.allowUnfocusedLastWindow || this.activePopupPorts > 0) &&
          win?.state !== 'minimized' &&
          (!this.lastUnfocusedSession || now - this.lastUnfocusedSession.at < 15_000);
        state.isWindowFocused = Boolean(win?.focused || popupGrace);
        if ((!win?.focused && !popupGrace) || win?.id == null) {
          await this.transitionSession(null, 'unfocused', now);
          return;
        }
        const activeTab = win.tabs?.find((t) => t.active) ?? null;
        await this.evaluateTab(activeTab, now);
        return;
      }

      // Mobile browsers (e.g. Firefox Android) lack windows API: query active tab directly
      state.isWindowFocused = true;
      const activeTabs = await browser.tabs.query({ active: true });
      await this.evaluateTab(activeTabs[0] ?? null, now);
    } catch {
      try {
        state.isWindowFocused = true;
        const fallbackTabs = await browser.tabs.query({ active: true });
        await this.evaluateTab(fallbackTabs[0] ?? null, now);
      } catch {
        await this.transitionSession(null, 'unfocused', now);
      }
    }
  }

  async evaluateTab(tab: browser.Tabs.Tab | null | undefined, now = Date.now()): Promise<void> {
    const state = this.state ?? (await this.init());
    this.reconcileTimersAndState(now);
    // Flush & persist immediately on tab/title/URL transitions so even 1-2s visits sync instantly
    await this.flushElapsed(now, { persistNow: true });

    if (state.settings.trackingPaused) {
      await this.transitionSession(null, 'manual', now);
      return;
    }

    if (state.isSystemIdle) {
      if (!(state.settings.continueOnMedia && tab?.audible)) {
        await this.transitionSession(null, 'idle', now);
        return;
      }
    }

    if (!state.isWindowFocused) {
      await this.transitionSession(null, 'unfocused', now);
      return;
    }

    if (!tab || tab.id == null) {
      await this.transitionSession(null, 'internal', now);
      return;
    }

    const isPrivateTab = Boolean(tab.incognito);
    if (isPrivateTab && !state.settings.trackIncognitoPrivately) {
      await this.transitionSession(null, 'internal', now);
      return;
    }

    const target = resolveTrackableTarget(tab.url, state.settings);
    if (!target) {
      await this.transitionSession(null, 'internal', now);
      return;
    }

    const domain = isPrivateTab ? 'Private Tab' : target.domainKey;
    if (!isPrivateTab && isDomainIgnored(domain, state.settings.ignoreDomains, tab.url)) {
      await this.transitionSession(null, 'ignored', now);
      return;
    }

    const cleanedTitle = isPrivateTab ? 'Private Tab' : cleanPageTitle(tab.title, domain);
    if (!isPrivateTab) {
      const prevMeta = state.domainMeta[domain];
      const safeFavicon =
        sanitizeFaviconDataUri(tab.favIconUrl) ?? sanitizeFaviconDataUri(prevMeta?.favIconDataUri);
      state.domainMeta[domain] = {
        domain,
        ...(safeFavicon ? { favIconDataUri: safeFavicon } : {}),
        lastTitle: cleanedTitle,
        lastVisitedAt: now,
      };
      if (Object.keys(state.domainMeta).length > 260) {
        state.domainMeta = pruneDomainMeta(state.domainMeta);
      }
    }

    // Count tab switches and per-site/per-title visits when opening or switching domains/tabs
    const sameUnfocusedReturn =
      !state.session.active &&
      state.session.pauseReason === 'unfocused' &&
      this.lastUnfocusedSession !== null &&
      this.lastUnfocusedSession.tabId === tab.id &&
      this.lastUnfocusedSession.domain === domain &&
      (this.activePopupPorts > 0 ||
        now - this.lastPopupClosedAt <= 3_000 ||
        now - this.lastUnfocusedSession.at <= 5_000);

    if (sameUnfocusedReturn && this.lastUnfocusedSession) {
      state.continuousActiveMs = this.lastUnfocusedSession.continuousActiveMs;
      this.lastUnfocusedSession = null;
    }

    const wasPreviousActive = state.session.active && state.session.tabId != null;
    const isNewVisit =
      !sameUnfocusedReturn &&
      (!state.session.active ||
        state.session.tabId !== tab.id ||
        state.session.domain !== domain);
    const switchedContext =
      wasPreviousActive &&
      (state.session.tabId !== tab.id || state.session.domain !== domain);

    if (isNewVisit) {
      this.lastUnfocusedSession = null;
      const todayKey = toDateKey(new Date(now));
      if (!state.records[todayKey]) {
        state.records[todayKey] = {
          date: todayKey,
          domains: {},
          visits: {},
          hours: {},
          titles: {},
          tabSwitches: 0,
          updatedAt: now,
        };
      }
      const todayRec = state.records[todayKey];
      if (!todayRec.visits) todayRec.visits = {};
      todayRec.visits[domain] = (todayRec.visits[domain] ?? 0) + 1;

      if (!todayRec.titles) todayRec.titles = {};
      const tKey = makeTitleEntryKey(domain, cleanedTitle);
      const prevTitle = todayRec.titles[tKey];
      todayRec.titles[tKey] = {
        domain,
        title: cleanedTitle,
        seconds: prevTitle?.seconds ?? 0,
        visits: (prevTitle?.visits ?? 0) + 1,
      };

      if (switchedContext) {
        todayRec.tabSwitches = (todayRec.tabSwitches ?? 0) + 1;
      }
      todayRec.updatedAt = now;
      state.dirtyStorage = true;
    }

    const todayRec = state.records[toDateKey(new Date(now))];
    const blockStatus = computeBlockStatus(
      domain,
      todayRec,
      state.settings,
      state.focus,
      state.overrides,
      now,
      {
        titleOrUrl: cleanedTitle,
        rawUrl: tab.url,
        domainMeta: state.domainMeta,
      },
    );
    await this.pushTabOverlayState(tab.id, blockStatus);

    if (blockStatus.blocked) {
      await this.transitionSession(
        {
          tabId: tab.id,
          windowId: tab.windowId ?? null,
          domain,
          url: isPrivateTab ? null : tab.url ?? null,
          title: cleanedTitle,
          audible: Boolean(tab.audible),
          active: false,
          pauseReason: 'none',
        },
        'none',
        now,
      );
      return;
    }

    await this.transitionSession(
      {
        tabId: tab.id,
        windowId: tab.windowId ?? null,
        domain,
        url: isPrivateTab ? null : tab.url ?? null,
        title: cleanedTitle,
        audible: Boolean(tab.audible),
        active: true,
        pauseReason: 'none',
      },
      'none',
      now,
    );
  }

  private async transitionSession(
    next: Omit<LiveSession, 'startedAt' | 'lastFlushedAt'> | null,
    pauseReason: PauseReason,
    now: number,
  ): Promise<void> {
    const state = this.state!;
    const prev = state.session;

    if (!next || !next.active) {
      if (pauseReason === 'idle' || pauseReason === 'manual' || pauseReason === 'unfocused') {
        state.continuousActiveMs = 0;
      }
      state.session = {
        ...DEFAULT_LIVE_SESSION,
        tabId: next?.tabId ?? null,
        windowId: next?.windowId ?? null,
        domain: next?.domain ?? null,
        url: next?.url ?? null,
        title: next?.title ?? null,
        audible: next?.audible ?? false,
        pauseReason,
      };
      await saveLiveSession(state.session);
      await this.persistDirty();
      return;
    }

    const sameDomainAndTab = prev.active && prev.tabId === next.tabId && prev.domain === next.domain;
    state.session = {
      ...next,
      startedAt: sameDomainAndTab && prev.startedAt > 0 ? prev.startedAt : now,
      lastFlushedAt: now,
      pauseReason: 'none',
    };
    await saveLiveSession(state.session);
  }

  async onTabActivated(activeInfo: { tabId: number; windowId: number }): Promise<void> {
    const state = await this.init();
    state.isWindowFocused = true;
    try {
      const tab = await browser.tabs.get(activeInfo.tabId);
      await this.evaluateTab(tab);
    } catch {
      await this.syncActiveTabFromBrowser();
    }
  }

  async onTabUpdated(
    tabId: number,
    changeInfo: browser.Tabs.OnUpdatedChangeInfoType,
    tab: browser.Tabs.Tab,
  ): Promise<void> {
    const state = await this.init();
    if (!tab.active) return;

    try {
      if (browser.windows?.get && tab.windowId != null) {
        const win = await browser.windows.get(tab.windowId);
        if (!win.focused) return;
      }
    } catch {
      // Proceed if window API is unavailable (e.g. mobile browser)
    }

    if (
      changeInfo.url !== undefined ||
      changeInfo.title !== undefined ||
      changeInfo.audible !== undefined ||
      changeInfo.status === 'complete' ||
      changeInfo.favIconUrl !== undefined ||
      state.session.tabId !== tabId
    ) {
      await this.evaluateTab(tab);
    }
  }

  async onTabRemoved(tabId: number): Promise<void> {
    const state = await this.init();
    if (state.session.tabId === tabId) {
      await this.flushElapsed(Date.now(), { persistNow: true });
      await this.syncActiveTabFromBrowser();
    }
  }

  async onWindowFocusChanged(windowId: number): Promise<void> {
    const state = await this.init();
    const now = Date.now();
    await this.flushElapsed(now);

    const noneId = browser.windows?.WINDOW_ID_NONE ?? -1;
    if (windowId === noneId) {
      if (this.activePopupPorts > 0) {
        return;
      }
      if (state.session.active && state.session.tabId != null && state.session.domain) {
        this.lastUnfocusedSession = {
          tabId: state.session.tabId,
          domain: state.session.domain,
          continuousActiveMs: state.continuousActiveMs,
          at: now,
        };
      }
      state.isWindowFocused = false;
      await this.transitionSession(null, 'unfocused', now);
      return;
    }

    state.isWindowFocused = true;
    await this.syncActiveTabFromBrowser(now);
  }

  async onIdleStateChanged(newState: browser.Idle.IdleState): Promise<void> {
    const state = await this.init();
    const now = Date.now();
    await this.flushElapsed(now);

    if (newState === 'locked') {
      state.isSystemIdle = true;
      await this.transitionSession(null, 'idle', now);
      return;
    }

    if (newState === 'idle') {
      if (state.settings.continueOnMedia) {
        try {
          let activeTabs: browser.Tabs.Tab[] = [];
          try {
            activeTabs = await browser.tabs.query({ active: true, lastFocusedWindow: true });
          } catch {
            // Firefox Android lacks lastFocusedWindow query filter
          }
          if (activeTabs.length === 0) {
            activeTabs = await browser.tabs.query({ active: true });
          }
          const activeTab = activeTabs[0];
          if (activeTab?.audible) {
            state.isSystemIdle = false;
            return;
          }
        } catch {
          // Fallback to marking idle
        }
      }
      state.isSystemIdle = true;
      await this.transitionSession(null, 'idle', now);
      return;
    }

    // newState === 'active'
    state.isSystemIdle = false;
    await this.syncActiveTabFromBrowser(now);
  }

  async onAlarm(alarm: browser.Alarms.Alarm): Promise<void> {
    const state = await this.init();
    const now = Date.now();

    if (alarm.name === ALARMS.FOCUS_END) {
      state.focus = { ...DEFAULT_FOCUS_STATE };
      await saveFocusState(state.focus);
      await this.syncBadge(now);
      await this.syncActiveTabFromBrowser(now);
      return;
    }

    if (alarm.name === ALARMS.HEARTBEAT) {
      this.reconcileTimersAndState(now);
      await this.flushElapsed(now, { persistNow: true });
      await this.syncBadge(now);

      // Re-check current active tab against limits/focus/overrides
      if (state.session.tabId != null && state.session.domain) {
        const block = computeBlockStatus(
          state.session.domain,
          state.records[toDateKey(new Date(now))],
          state.settings,
          state.focus,
          state.overrides,
          now,
          {
            titleOrUrl: state.session.title,
            rawUrl: state.session.url,
            domainMeta: state.domainMeta,
          },
        );
        await this.pushTabOverlayState(state.session.tabId, block);
        if (block.blocked && state.session.active) {
          state.session.active = false;
          await saveLiveSession(state.session);
        } else if (
          !block.blocked &&
          !state.session.active &&
          state.isWindowFocused &&
          !state.isSystemIdle &&
          !state.settings.trackingPaused
        ) {
          await this.syncActiveTabFromBrowser(now);
        }
      }
    }
  }

  async syncBadge(now = Date.now()): Promise<void> {
    const state = this.state;
    if (!state) return;

    if (state.focus.active && state.focus.endsAt && state.focus.endsAt > now) {
      const minsLeft = Math.max(1, Math.ceil((state.focus.endsAt - now) / 60_000));
      await updateToolbarBadge(`${minsLeft}m`, '#A855F7');
      return;
    }

    const activeSched = (state.settings.focusSchedules ?? []).find((s) => isScheduleActiveAt(s, now));
    if (activeSched) {
      await updateToolbarBadge('FOC', '#A855F7');
      return;
    }

    if (state.settings.trackingPaused) {
      await updateToolbarBadge('OFF', '#71717A');
      return;
    }

    await updateToolbarBadge('');
  }

  async reloadExternalStorageChange(): Promise<void> {
    const state = await this.init();
    const [settings, records, domainMeta, focus, overrides] = await Promise.all([
      getSettings(),
      getDailyRecords(),
      getDomainMeta(),
      getFocusState(),
      getOverrides(),
    ]);
    state.settings = settings;
    state.records = records;
    state.domainMeta = domainMeta;
    state.focus = focus;
    state.overrides = overrides;
    if (Object.keys(records).length === 0) {
      state.session = { ...DEFAULT_LIVE_SESSION };
    }
    await this.configureAlarmsAndIdle();
    await this.syncBadge();
    await this.syncActiveTabFromBrowser();
  }

  private buildLiveSnapshot(now: number): LiveSnapshot {
    const state = this.state!;
    const todayKey = toDateKey(new Date(now));
    const todayRecord: DailyRecord = state.records[todayKey] ?? {
      date: todayKey,
      domains: {},
      hours: {},
      updatedAt: now,
    };
    const currentBlock = state.session.domain
      ? computeBlockStatus(
          state.session.domain,
          todayRecord,
          state.settings,
          state.focus,
          state.overrides,
          now,
          {
            titleOrUrl: state.session.title,
            rawUrl: state.session.url,
            domainMeta: state.domainMeta,
          },
        )
      : null;

    const activeSchedule = (state.settings.focusSchedules ?? []).find((s) =>
      isScheduleActiveAt(s, now),
    );

    return {
      now,
      session: { ...state.session },
      settings: state.settings,
      focus: state.focus,
      activeScheduleName: activeSchedule?.name ?? null,
      todayRecord,
      domainMeta: state.domainMeta,
      overrides: state.overrides,
      currentBlock,
    };
  }

  async handleMessage(
    request: ExtensionRequest,
    sender?: browser.Runtime.MessageSender,
  ): Promise<unknown> {
    const state = await this.init();
    const now = Date.now();
    this.reconcileTimersAndState(now);

    switch (request.type) {
      case 'FORCE_SYNC': {
        await this.flushElapsed(now, { persistNow: true });
        const fromPopup = Boolean(
          this.activePopupPorts > 0 || sender?.url?.includes('popup.html'),
        );
        await this.syncActiveTabFromBrowser(now, { allowUnfocusedLastWindow: fromPopup });
        await this.syncBadge(now);
        return this.buildLiveSnapshot(now);
      }

      case 'GET_LIVE_SNAPSHOT': {
        await this.flushElapsed(now, { persistNow: true });
        const fromPopup = Boolean(
          this.activePopupPorts > 0 || sender?.url?.includes('popup.html'),
        );
        if (
          fromPopup &&
          !state.session.active &&
          state.session.pauseReason === 'unfocused' &&
          !state.settings.trackingPaused &&
          !state.isSystemIdle
        ) {
          await this.syncActiveTabFromBrowser(now, { allowUnfocusedLastWindow: true });
        }
        return this.buildLiveSnapshot(now);
      }

      case 'TOGGLE_PAUSE': {
        await this.flushElapsed(now, { persistNow: true });
        const nextPaused =
          typeof request.paused === 'boolean' ? request.paused : !state.settings.trackingPaused;
        state.settings = { ...state.settings, trackingPaused: nextPaused };
        await saveSettings(state.settings);
        await this.syncBadge(now);
        await this.syncActiveTabFromBrowser(now);
        return { trackingPaused: nextPaused };
      }

      case 'START_FOCUS': {
        const durationMinutes = request.durationMinutes ?? state.settings.focusDefaultMinutes;
        const blockedCategoryIds =
          request.blockedCategoryIds ?? state.settings.focusBlockedCategoryIds;
        const endsAt = now + durationMinutes * 60_000;
        state.focus = {
          active: true,
          mode: 'focus',
          startedAt: now,
          endsAt,
          durationMinutes,
          blockedCategoryIds,
        };
        await saveFocusState(state.focus);
        try {
          browser.alarms.create(ALARMS.FOCUS_END, { when: endsAt });
        } catch {
          // Ignore in unit tests
        }
        await this.syncBadge(now);
        await this.syncActiveTabFromBrowser(now);
        return state.focus;
      }

      case 'STOP_FOCUS': {
        state.focus = { ...DEFAULT_FOCUS_STATE };
        await saveFocusState(state.focus);
        try {
          await browser.alarms.clear(ALARMS.FOCUS_END);
        } catch {
          // Ignore
        }
        await this.syncBadge(now);
        await this.syncActiveTabFromBrowser(now);
        return state.focus;
      }

      case 'UPDATE_SETTINGS': {
        await this.flushElapsed(now, { persistNow: true });
        state.settings = request.settings;
        await saveSettings(state.settings);
        const pruned = await pruneRecordsByRetention(
          state.records,
          state.settings.retentionPeriod,
          toDateKey(new Date(now)),
        );
        state.records = pruned.records;
        await this.configureAlarmsAndIdle();
        await this.syncBadge(now);
        await this.syncActiveTabFromBrowser(now);
        return { ok: true };
      }

      case 'SNOOZE_BREAK_REMINDER': {
        const mins = Math.max(5, request.minutes ?? 15);
        state.breakSnoozedUntil = now + mins * 60_000;
        state.continuousActiveMs = 0;
        return { ok: true };
      }

      case 'SET_DOMAIN_CATEGORY': {
        const existingRule = state.settings.domainRules[request.domain];
        state.settings = {
          ...state.settings,
          domainRules: {
            ...state.settings.domainRules,
            [request.domain]: {
              domain: request.domain,
              categoryId: request.categoryId,
              dailyLimitSeconds: existingRule?.dailyLimitSeconds ?? null,
              updatedAt: now,
            },
          },
        };
        await saveSettings(state.settings);
        await this.syncActiveTabFromBrowser(now);
        return { ok: true };
      }

      case 'CHECK_SITE_BLOCK': {
        await this.flushElapsed(now);
        const target = resolveTrackableTarget(request.url, state.settings);
        const domain = target?.domainKey ?? null;
        const todayRec = state.records[toDateKey(new Date(now))];
        return computeBlockStatus(
          domain,
          todayRec,
          state.settings,
          state.focus,
          state.overrides,
          now,
          {
            rawUrl: request.url,
            domainMeta: state.domainMeta,
          },
        );
      }

      case 'GRANT_OVERRIDE': {
        const expiresAt = now + OVERRIDE_DURATION_MS;
        state.overrides[request.overrideKey] = {
          key: request.overrideKey,
          expiresAt,
        };
        await saveOverrides(state.overrides);
        await this.syncActiveTabFromBrowser(now);
        // Clear stale block overlays on all open tabs that match this override
        try {
          const allTabs = await browser.tabs?.query?.({});
          if (Array.isArray(allTabs)) {
            const todayRecForClear = state.records[toDateKey(new Date(now))];
            for (const t of allTabs) {
              if (t.id == null || !t.url) continue;
              const tgt = resolveTrackableTarget(t.url, state.settings);
              if (!tgt) continue;
              const blk = computeBlockStatus(
                tgt.domainKey,
                todayRecForClear,
                state.settings,
                state.focus,
                state.overrides,
                now,
                { rawUrl: t.url, domainMeta: state.domainMeta },
              );
              if (!blk.blocked) {
                void this.pushTabOverlayState(t.id, blk);
              }
            }
          }
        } catch {
          // Ignore tab query failures in restricted contexts
        }
        const rawTabUrl = sender?.tab?.url ?? state.session.url;
        const domain = rawTabUrl
          ? (resolveTrackableTarget(rawTabUrl, state.settings)?.domainKey ?? null)
          : state.session.domain;
        const todayRec = state.records[toDateKey(new Date(now))];
        const nextBlock = domain
          ? computeBlockStatus(
              domain,
              todayRec,
              state.settings,
              state.focus,
              state.overrides,
              now,
              {
                rawUrl: rawTabUrl,
                domainMeta: state.domainMeta,
              },
            )
          : undefined;
        return { expiresAt, nextBlock };
      }

      case 'CLOSE_ACTIVE_TAB': {
        const tabId = sender?.tab?.id;
        if (tabId != null) {
          try {
            await browser.tabs.remove(tabId);
          } catch {
            // Ignore
          }
        }
        return { ok: true };
      }

      case 'OPEN_DASHBOARD': {
        await openOrFocusDashboard();
        return { ok: true };
      }

      case 'RELOAD_FROM_STORAGE': {
        await this.reloadExternalStorageChange();
        return { ok: true };
      }

      case 'RESET_ALL_SETTINGS': {
        await this.flushElapsed(now, { persistNow: true });
        state.settings = await resetAllSettingsOnly();
        state.focus = { ...DEFAULT_FOCUS_STATE };
        state.overrides = {};
        try {
          await browser.alarms?.clear?.(ALARMS.FOCUS_END);
        } catch {
          // Ignore in tests/unsupported environments
        }
        await this.configureAlarmsAndIdle();
        await this.syncBadge(now);
        await this.syncActiveTabFromBrowser(now);
        return { ok: true, settings: state.settings };
      }
    }
  }
}
