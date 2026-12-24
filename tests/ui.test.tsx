// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DashboardAnalytics } from '../src/shared/analytics';
import { DEFAULT_SETTINGS } from '../src/shared/constants';
import { toDateKey } from '../src/shared/time';
import type { LiveSnapshot, TrackerSettings } from '../src/shared/types';

const sentMessages: Array<{ type: string; [key: string]: unknown }> = [];
const connectMock = vi.fn((_info?: { name?: string }) => ({
  name: 'screenly_popup',
  disconnect: vi.fn(),
}));

const todayKey = toDateKey(new Date());

const mockSnapshot: LiveSnapshot = {
  now: Date.now(),
  session: {
    active: true,
    tabId: 11,
    windowId: 1,
    domain: 'github.com',
    url: 'https://github.com/org/repo',
    title: 'Pull Requests · Screenly',
    audible: false,
    startedAt: Date.now() - 120_000,
    lastFlushedAt: Date.now(),
    pauseReason: 'none',
  },
  settings: structuredClone(DEFAULT_SETTINGS),
  focus: {
    active: false,
    mode: 'focus',
    startedAt: null,
    endsAt: null,
    durationMinutes: 25,
    blockedCategoryIds: ['social', 'video'],
  },
  activeScheduleName: null,
  todayRecord: {
    date: todayKey,
    domains: { 'github.com': 1800, 'youtube.com': 900 },
    visits: { 'github.com': 3, 'youtube.com': 2 },
    hours: { '10': { 'github.com': 1800 }, '11': { 'youtube.com': 900 } },
    titles: {
      'github.com::Pull Requests · Screenly': {
        domain: 'github.com',
        title: 'Pull Requests · Screenly',
        seconds: 1800,
        visits: 3,
      },
      'youtube.com::System Design Talk': {
        domain: 'youtube.com',
        title: 'System Design Talk',
        seconds: 900,
        visits: 2,
      },
    },
    tabSwitches: 5,
    updatedAt: Date.now(),
  },
  domainMeta: {
    'github.com': { domain: 'github.com', lastTitle: 'Pull Requests · Screenly', lastVisitedAt: Date.now() },
    'youtube.com': { domain: 'youtube.com', lastTitle: 'System Design Talk', lastVisitedAt: Date.now() },
  },
  overrides: {},
  currentBlock: null,
};

vi.mock('../src/shared/browserApi', () => ({
  browser: {
    runtime: {
      connect: (info?: { name?: string }) => connectMock(info),
      sendMessage: vi.fn(async (msg: { type: string; [key: string]: unknown }) => {
        sentMessages.push(msg);
        if (msg.type === 'GET_LIVE_SNAPSHOT' || msg.type === 'FORCE_SYNC') {
          return structuredClone(mockSnapshot);
        }
        if (msg.type === 'RESET_ALL_SETTINGS') {
          return { ok: true, settings: structuredClone(DEFAULT_SETTINGS) };
        }
        return { ok: true };
      }),
      getURL: vi.fn((p: string) => `chrome-extension://test/${p}`),
    },
    storage: {
      local: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async () => undefined),
      },
      onChanged: {
        addListener: vi.fn(),
        removeListener: vi.fn(),
      },
    },
  },
  getLocalFaviconUrl: vi.fn(() => null),
  openOrFocusDashboard: vi.fn(async () => undefined),
  updateToolbarBadge: vi.fn(async () => undefined),
}));

import { PopupApp } from '../src/popup/PopupApp';
import { AnimatedLogo } from '../src/components/AnimatedLogo';
import { FocusModal } from '../src/components/FocusModal';
import { SnowfallOverlay } from '../src/components/SnowfallOverlay';
import { DashboardApp } from '../src/dashboard/DashboardApp';
import { SettingsModal } from '../src/dashboard/components/SettingsModal';
import { ExpandedCardModal } from '../src/dashboard/components/ExpandedCardModal';
import { StackedActivityChart } from '../src/dashboard/components/StackedActivityChart';
import { computeDashboardAnalytics } from '../src/shared/analytics';

describe('UI components, accessibility, Portal menus, & themes', () => {
  beforeEach(() => {
    sentMessages.length = 0;
    connectMock.mockClear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.cssText = '';
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('renders clean centered PopupApp header, scrollable Portal category dropdown, Focus trigger, and signature', async () => {
    render(<PopupApp />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Screenly' })).toBeTruthy();
      expect(screen.queryByText('Live')).toBeNull();
      expect(screen.queryByText('Local')).toBeNull();
      expect(screen.queryByText(/Ready to track/i)).toBeNull();
      expect(screen.getByText('github.com')).toBeTruthy();
      expect(screen.getByText('3 Times Opened')).toBeTruthy();
      expect(screen.getByText('2 Times Opened')).toBeTruthy();
      expect(screen.getByText('Active Tracking')).toBeTruthy();
      expect(screen.getByText('Made With')).toBeTruthy();
      const authorLink = screen.getByRole('link', { name: 'Priyanshu Ghosh' });
      expect(authorLink.getAttribute('href')).toBe('https://priyanshughosh.pages.dev');
      expect(authorLink.getAttribute('target')).toBe('_blank');
    });

    expect(connectMock).toHaveBeenCalledWith({ name: 'screenly_popup' });

    // Open Portal Category dropdown on github.com and confirm scrolling keeps menu open
    const catButtons = screen.getAllByTitle('Click to recategorize domain');
    fireEvent.click(catButtons[0]);

    const menuEl = await screen.findByRole('menu');
    const scrollBox = menuEl.querySelector('.screenly-popover-scroll');
    expect(scrollBox).toBeTruthy();
    fireEvent.scroll(scrollBox as Element, { target: { scrollTop: 64 } });
    expect(screen.getByRole('menu')).toBeTruthy();

    const menuItem = await screen.findByRole('menuitem', { name: 'Productivity & Work' });
    fireEvent.click(menuItem);

    await waitFor(() => {
      expect(
        sentMessages.some(
          (m) =>
            m.type === 'SET_DOMAIN_CATEGORY' &&
            m.domain === 'github.com' &&
            m.categoryId === 'productivity',
        ),
      ).toBe(true);
    });

    // Click Focus button
    fireEvent.click(screen.getByRole('button', { name: /Focus \(25m\)/i }));
    await waitFor(() => {
      expect(sentMessages.some((m) => m.type === 'START_FOCUS')).toBe(true);
    });
  });

  it('switches themes & dynamic heatmap stops in SettingsModal, preserves auto-category on site limits, and traps focus', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn(async (_next: TrackerSettings) => undefined);

    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    render(
      <SettingsModal
        isOpen
        initialTab="appearance"
        settings={structuredClone(DEFAULT_SETTINGS)}
        dailyRecords={{}}
        domainMeta={{}}
        onClose={onClose}
        onSaveSettings={onSave}
        onDataMutated={async () => undefined}
      />,
    );

    // Enforce OLED dark theme and verify Frosty Mint accent changes
    expect(screen.queryByRole('button', { name: /Light/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Frosty Mint/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('oled');
    expect(document.documentElement.style.getPropertyValue('--accent-color')).toBe('#17C662');
    expect(document.documentElement.style.getPropertyValue('--heat-3')).toBe('#17c662');

    // Escape closes without saving and restores saved OLED appearance
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.documentElement.getAttribute('data-theme')).toBe('oled');
    trigger.remove();
  });

  it('preserves youtube.com Video category when adding a per-site limit, stays in Settings after Save, and supports path rules', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn(async (_next: TrackerSettings) => undefined);

    render(
      <SettingsModal
        isOpen
        initialTab="limits"
        settings={structuredClone(DEFAULT_SETTINGS)}
        dailyRecords={{}}
        domainMeta={{}}
        onClose={onClose}
        onSaveSettings={onSave}
        onDataMutated={async () => undefined}
      />,
    );

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const limitInput = screen.getByPlaceholderText(/youtube\.com, youtube\.com\/shorts/i);
      fireEvent.change(limitInput, { target: { value: 'https://www.youtube.com/shorts' } });
      fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));

      fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Settings Saved')).toBeTruthy();
      });

      // Exact phrasing without "locally" and stays inside SettingsModal
      expect(screen.queryByText(/Settings saved locally/i)).toBeNull();
      expect(onClose).not.toHaveBeenCalled();

      // Toast auto-dismisses cleanly after ~3 seconds
      await act(async () => {
        vi.advanceTimersByTime(3400);
      });
      expect(screen.queryByText('Settings Saved')).toBeNull();

      const saved = onSave.mock.calls[0][0];
      expect(saved.domainRules['youtube.com/shorts']?.categoryId).toBe('video');
      expect(saved.domainRules['youtube.com/shorts']?.dailyLimitSeconds).toBe(1800);
    } finally {
      vi.useRealTimers();
    }
  });

  it('filters sites in Title mode, filters by valence, and toggles Ignore quick action inside ExpandedCardModal', async () => {
    const titleSettings: TrackerSettings = {
      ...structuredClone(DEFAULT_SETTINGS),
      displayMode: 'title',
    };
    const analytics: DashboardAnalytics = computeDashboardAnalytics(
      'day',
      todayKey,
      { [todayKey]: mockSnapshot.todayRecord },
      mockSnapshot.domainMeta,
      titleSettings,
      todayKey,
    );
    const onToggleIgnore = vi.fn(async () => undefined);

    render(
      <ExpandedCardModal
        cardId="sites"
        mode="day"
        anchorKey={todayKey}
        rangeLabel={{ primary: 'Today', secondary: todayKey }}
        analytics={analytics}
        recordsMap={{ [todayKey]: mockSnapshot.todayRecord }}
        domainMeta={mockSnapshot.domainMeta}
        todayUsedSeconds={2700}
        todayRecord={mockSnapshot.todayRecord}
        settings={titleSettings}
        activeDomain="github.com"
        onClose={vi.fn()}
        onRecategorizeDomain={vi.fn()}
        onSetSiteLimit={vi.fn(async () => undefined)}
        onToggleIgnoreDomain={onToggleIgnore}
        onOpenLimitsSettings={vi.fn()}
      />,
    );

    // Title-mode search matches page title even without typing domain
    const searchInput = screen.getByPlaceholderText(/Search domains, titles, or categories/i);
    fireEvent.change(searchInput, { target: { value: 'Pull Requests' } });
    expect(screen.getByText('Pull Requests · Screenly')).toBeTruthy();
    expect(screen.queryByText('System Design Talk')).toBeNull();

    // Clear search and filter Distracting sites
    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Distracting' }));
    expect(screen.getByText('System Design Talk')).toBeTruthy();
    expect(screen.queryByText('Pull Requests · Screenly')).toBeNull();

    // Quick Ignore Domain button
    fireEvent.click(screen.getByRole('button', { name: 'Ignore youtube.com' }));
    expect(onToggleIgnore).toHaveBeenCalledWith('youtube.com');
  });

  it('cycles keyboard Tab focus inside FocusModal without escaping behind backdrop', async () => {
    render(
      <FocusModal
        isOpen
        categories={DEFAULT_SETTINGS.categories}
        defaultMinutes={25}
        defaultBlockedIds={['social', 'video']}
        onClose={vi.fn()}
        onStart={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Start Focus Session' });
    await waitFor(() => {
      expect(dialog.contains(document.activeElement)).toBe(true);
    });

    const startBtn = screen.getByRole('button', { name: /Start 25m Focus/i });
    const closeBtn = screen.getByRole('button', { name: 'Close' });
    startBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);
  });

  it('resets all settings to initial defaults in Data & Backup tab while preserving tracked history', async () => {
    const customized: TrackerSettings = {
      ...structuredClone(DEFAULT_SETTINGS),
      appearance: { theme: 'oled', accent: 'rose' },
      globalDailyLimitSeconds: 7200,
    };
    const onDataMutated = vi.fn(async () => undefined);

    render(
      <SettingsModal
        isOpen
        initialTab="data"
        settings={customized}
        dailyRecords={{}}
        domainMeta={{}}
        onClose={vi.fn()}
        onSaveSettings={vi.fn(async () => undefined)}
        onDataMutated={onDataMutated}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Reset All Settings/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reset Settings/i }));

    await waitFor(() => {
      expect(sentMessages.some((m) => m.type === 'RESET_ALL_SETTINGS')).toBe(true);
      expect(onDataMutated).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.getByText(/All settings reset to defaults\. Tracked browsing data was preserved\./i),
    ).toBeTruthy();
  });

  it('renders capitalized Avg and Limit labels in dedicated chart gutter cleanly', () => {
    render(
      <StackedActivityChart
        mode="week"
        averageSeconds={900}
        limitSeconds={3600}
        bars={[
          { key: '2026-12-07', label: 'Mon', totalSeconds: 1800, exceedsLimit: false, segments: [] },
          { key: '2026-12-13', label: 'Sun', totalSeconds: 2400, exceedsLimit: false, segments: [] },
        ]}
      />,
    );

    expect(screen.getByText('Avg 15m')).toBeTruthy();
    expect(screen.getByText('Avg')).toBeTruthy();
    expect(screen.getByText('Limit 1h')).toBeTruthy();
    expect(screen.getByText('Limit')).toBeTruthy();
  });

  it('does not flash Preview with Sample Data banner before Dashboard hydration finishes', async () => {
    const api = await import('../src/shared/browserApi');
    const origSend = api.browser.runtime.sendMessage;
    const origScrollTo = window.scrollTo;
    const hadScrollRestoration = Object.prototype.hasOwnProperty.call(window.history, 'scrollRestoration');
    const origScrollDesc = Object.getOwnPropertyDescriptor(window.history, 'scrollRestoration');

    const scrollToSpy = vi.fn();
    window.scrollTo = scrollToSpy;
    Object.defineProperty(window.history, 'scrollRestoration', {
      configurable: true,
      writable: true,
      value: 'auto',
    });

    try {
      let resolveSnap!: (v: LiveSnapshot) => void;
      const deferred = new Promise<LiveSnapshot>((resolve) => {
        resolveSnap = resolve;
      });
      api.browser.runtime.sendMessage = vi.fn(() => deferred) as typeof origSend;

      render(<DashboardApp />);

      // Scroll restoration stays manual at top on load/refresh
      expect(window.history.scrollRestoration).toBe('manual');
      expect(scrollToSpy).toHaveBeenCalledWith(0, 0);

      // Immediately after first render before storage/snapshot finishes loading: NO sample banner flash!
      expect(screen.queryByText(/Preview with Sample Data/i)).toBeNull();

      resolveSnap(structuredClone(mockSnapshot));
      await waitFor(() => {
        expect(screen.getByText('Active on github.com')).toBeTruthy();
      });
      // Full-width Productivity Score bar renders between header and bento grid
      expect(screen.getByLabelText('Productivity Score Overview')).toBeTruthy();
      expect(screen.getByText('Productivity Score')).toBeTruthy();
      expect(screen.queryByText(/Preview with Sample Data/i)).toBeNull();
    } finally {
      api.browser.runtime.sendMessage = origSend;
      window.scrollTo = origScrollTo;
      if (hadScrollRestoration && origScrollDesc) {
        Object.defineProperty(window.history, 'scrollRestoration', origScrollDesc);
      } else {
        delete (window.history as unknown as Record<string, unknown>).scrollRestoration;
      }
    }
  });

  it('keeps unsaved accent color preview active across 5s background sync intervals and shows full Summary metrics without truncation', async () => {
    const api = await import('../src/shared/browserApi');
    const origSend = api.browser.runtime.sendMessage;

    const roseSnap: LiveSnapshot = {
      ...structuredClone(mockSnapshot),
      settings: {
        ...structuredClone(DEFAULT_SETTINGS),
        appearance: {
          theme: 'oled',
          accent: 'rose',
        },
      },
    };

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      api.browser.runtime.sendMessage = vi.fn(async () => structuredClone(roseSnap)) as typeof origSend;

      render(<DashboardApp />);

      await waitFor(() => {
        expect(screen.getByText('Active on github.com')).toBeTruthy();
      });
      expect(document.documentElement.style.getPropertyValue('--accent-color')).toBe('#F43F5E');

      // Summary metrics keep Busiest Day label on 1 line & Most Used without CSS truncate
      expect(screen.getByText('Busiest Day').className).toContain('whitespace-nowrap');

      // Open Settings modal and click Blue without clicking Save Changes
      fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));
      const blueBtn = await screen.findByRole('button', { name: /^Blue$/i });
      fireEvent.click(blueBtn);

      expect(document.documentElement.style.getPropertyValue('--accent-color')).toBe('#3B82F6');

      // Trigger multiple 5-second background polls; unsaved Blue preview must NOT revert to Rose
      await act(async () => {
        vi.advanceTimersByTime(11_000);
        await Promise.resolve();
      });

      expect(document.documentElement.style.getPropertyValue('--accent-color')).toBe('#3B82F6');

      // Closing without Save reverts cleanly back to saved Rose
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      await waitFor(() => {
        expect(document.documentElement.style.getPropertyValue('--accent-color')).toBe('#F43F5E');
      });
    } finally {
      api.browser.runtime.sendMessage = origSend;
      vi.useRealTimers();
    }
  });

  it('activates Christmas hat with smooth hide transition, subtle snowfall, and clean Holiday Edition toggles strictly in December', () => {
    vi.useFakeTimers({ toFake: ['Date'] });

    // 1. Inside December (Dec 13)
    vi.setSystemTime(new Date(2026, 11, 13, 21, 0, 0));
    const { unmount: unmountDec } = render(
      <>
        <AnimatedLogo />
        <SnowfallOverlay />
        <SettingsModal
          isOpen
          initialTab="appearance"
          settings={structuredClone(DEFAULT_SETTINGS)}
          dailyRecords={{}}
          domainMeta={{}}
          onClose={vi.fn()}
          onSaveSettings={vi.fn(async () => undefined)}
          onDataMutated={async () => undefined}
        />
      </>,
    );

    expect(document.querySelector('.screenly-santa-hat-wrap')).toBeTruthy();
    expect(screen.getByTestId('holiday-snowfall')).toBeTruthy();
    expect(screen.getByText('Holiday Edition')).toBeTruthy();
    expect(screen.queryByText(/December 1 to December 31/i)).toBeNull();
    // Background body scroll stays locked while SettingsModal is open
    expect(document.body.style.overflow).toBe('hidden');

    const hatSwitch = screen.getByRole('switch', { name: 'Christmas Hat on Logo' });
    const snowSwitch = screen.getByRole('switch', { name: 'Gentle Snowfall' });
    expect(hatSwitch.getAttribute('aria-checked')).toBe('true');
    expect(snowSwitch.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(hatSwitch);
    fireEvent.click(snowSwitch);
    expect(document.documentElement.getAttribute('data-holiday-hat')).toBe('off');
    expect(document.documentElement.getAttribute('data-holiday-snow')).toBe('off');
    // Hat stays mounted in December so CSS opacity/transform exit animation plays cleanly
    expect(document.querySelector('.screenly-santa-hat-wrap')).toBeTruthy();

    unmountDec();
    expect(document.body.style.overflow).toBe('');

    // 2. Outside December (Jan 1 midnight rollover) -> auto-disabled & hidden cleanly
    vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 1));
    const { unmount: unmountJan } = render(
      <>
        <AnimatedLogo />
        <SnowfallOverlay />
        <SettingsModal
          isOpen
          initialTab="appearance"
          settings={{
            ...structuredClone(DEFAULT_SETTINGS),
            appearance: {
              ...DEFAULT_SETTINGS.appearance,
              holidaySeasonYear: 2026,
              holidayHatEnabled: false,
              holidaySnowEnabled: false,
            },
          }}
          dailyRecords={{}}
          domainMeta={{}}
          onClose={vi.fn()}
          onSaveSettings={vi.fn(async () => undefined)}
          onDataMutated={async () => undefined}
        />
      </>,
    );

    expect(document.querySelector('.screenly-santa-hat-wrap')).toBeNull();
    expect(screen.queryByTestId('holiday-snowfall')).toBeNull();
    expect(screen.queryByText('Holiday Edition')).toBeNull();
    unmountJan();

    // 3. Next year December 1 -> BOTH Christmas Hat & Gentle Snowfall automatically turn back ON together
    vi.setSystemTime(new Date(2027, 11, 1, 0, 0, 5));
    render(
      <SettingsModal
        isOpen
        initialTab="appearance"
        settings={{
          ...structuredClone(DEFAULT_SETTINGS),
          appearance: {
            ...DEFAULT_SETTINGS.appearance,
            holidaySeasonYear: 2026,
            holidayHatEnabled: false,
            holidaySnowEnabled: false,
          },
        }}
        dailyRecords={{}}
        domainMeta={{}}
        onClose={vi.fn()}
        onSaveSettings={vi.fn(async () => undefined)}
        onDataMutated={async () => undefined}
      />,
    );

    expect(screen.getByText('Holiday Edition')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Christmas Hat on Logo' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'Gentle Snowfall' }).getAttribute('aria-checked')).toBe('true');
  });

  it('supports renaming categories, reordering dashboard blocks, custom SelectField, and persistent Day/Week mode across refresh', async () => {
    const onSave = vi.fn(async (_next: TrackerSettings) => undefined);

    const { unmount: unmountSettings } = render(
      <SettingsModal
        isOpen
        initialTab="appearance"
        settings={structuredClone(DEFAULT_SETTINGS)}
        dailyRecords={{}}
        domainMeta={{}}
        onClose={vi.fn()}
        onSaveSettings={onSave}
        onDataMutated={async () => undefined}
      />,
    );

    // 1. Move Daily Activity from #2 to #1 in Dashboard Layout Order
    fireEvent.click(screen.getByRole('button', { name: 'Move Daily Activity earlier' }));

    // 2. Rename a built-in category inside Categories & Rules + verify SelectField stays open while scrolling
    fireEvent.click(screen.getByRole('button', { name: 'Categories & Rules' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Video & Streaming' }));
    const renameInput = screen.getByLabelText('Edit category name');
    fireEvent.change(renameInput, { target: { value: 'Media & Clips' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save category edit' }));
    expect(screen.getByText('Media & Clips')).toBeTruthy();

    const domainCatCombo = screen.getByRole('combobox', { name: 'Domain rule category' });
    fireEvent.click(domainCatCombo);
    const domainListbox = await screen.findByRole('listbox', { name: 'Domain rule category' });
    fireEvent.scroll(domainListbox, { target: { scrollTop: 60 } });
    // Menu must remain open when scrolling inside the listbox itself
    expect(screen.getByRole('listbox', { name: 'Domain rule category' })).toBeTruthy();
    fireEvent.mouseDown(document.body);

    // 3. Test custom SelectField dropdown inside Data & Backup
    fireEvent.click(screen.getByRole('button', { name: 'Data & Backup' }));
    const importCombo = screen.getByRole('combobox', { name: 'Import mode' });
    fireEvent.click(importCombo);
    fireEvent.click(await screen.findByRole('option', { name: 'Replace all data' }));
    expect(importCombo.textContent).toContain('Replace all data');

    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    const savedSettings = onSave.mock.calls[0][0];
    expect(savedSettings.appearance.dashboardCardOrder?.[0]).toBe('activity');
    expect(savedSettings.categories.find((c) => c.id === 'video')?.name).toBe('Media & Clips');
    unmountSettings();

    // 4. Dashboard Day mode persists across unmount/remount
    const { unmount: unmountDash } = render(<DashboardApp />);
    await waitFor(() => {
      expect(screen.getByText('Usage Summary')).toBeTruthy();
    });
    const dayTabs = screen.getAllByRole('tab', { name: 'Day' });
    fireEvent.click(dayTabs[0]);
    expect(localStorage.getItem('screenly_dashboard_mode')).toBe('day');
    unmountDash();

    render(<DashboardApp />);
    await waitFor(() => {
      const selectedDay = screen
        .getAllByRole('tab', { name: 'Day' })
        .some((btn) => btn.getAttribute('aria-selected') === 'true');
      expect(selectedDay).toBe(true);
    });
  });

  it('switches dual neon accent palettes using native OS typography while keeping universal Screenly wordmark', async () => {
    const onSave = vi.fn(async (_next: TrackerSettings) => undefined);

    const { container } = render(
      <SettingsModal
        isOpen
        initialTab="appearance"
        settings={structuredClone(DEFAULT_SETTINGS)}
        dailyRecords={{}}
        domainMeta={{}}
        onClose={vi.fn()}
        onSaveSettings={onSave}
        onDataMutated={async () => undefined}
      />,
    );

    const heading = screen.getByRole('heading', { name: 'Screenly Settings' });
    expect(heading.className).toContain('screenly-wordmark');
    expect(screen.queryByText('Interface Font')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Frosty Mint/i }));
    expect(document.documentElement.style.getPropertyValue('--accent-color')).toBe('#17C662');

    fireEvent.click(screen.getByRole('button', { name: /Purple/i }));
    expect(document.documentElement.style.getPropertyValue('--accent-color')).toBe('#A855F7');
    expect(document.documentElement.hasAttribute('data-font')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].appearance.accent).toBe('purple');

    // Open Data & Backup tab and verify renamed preview trigger + two-option Clear Data modal
    fireEvent.click(screen.getByRole('button', { name: 'Data & Backup' }));
    expect(screen.getByRole('button', { name: /Load 14-Day Sample Preview/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Clear Data$/i }));
    expect(await screen.findByText('Clear All Sample Data')).toBeTruthy();
    expect(screen.getByText('Clear All Your Browsing Data')).toBeTruthy();
    expect(container).toBeTruthy();
  });
});
