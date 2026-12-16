import browser from 'webextension-polyfill';
import type { ContentPushMessage } from '../shared/messaging';
import type { BlockStatus } from '../shared/types';

const ROOT_ID = 'screenly-mindful-overlay-root';
const TOAST_ROOT_ID = 'screenly-break-toast-root';

let activeStatus: BlockStatus | null = null;
let countdownTimer: ReturnType<typeof setInterval> | null = null;
let toastAutoCloseTimer: ReturnType<typeof setTimeout> | null = null;

function formatSecs(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

function removeOverlay(): void {
  if (countdownTimer !== null) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  activeStatus = null;
  const existing = document.getElementById(ROOT_ID);
  if (existing) {
    existing.remove();
  }
}

function getReasonHeadline(status: BlockStatus): { badge: string; title: string; subtitle: string } {
  if (status.reasonType === 'scheduled_focus') {
    return {
      badge: `SCHEDULED · ${(status.scheduleName ?? 'FOCUS').toUpperCase()}`,
      title: `${status.categoryName ?? 'Distracting sites'} are paused`,
      subtitle: `Your "${status.scheduleName ?? 'Focus'}" schedule is active on ${status.domain ?? 'this site'}. Take a slow breath before stepping away.`,
    };
  }
  if (status.reasonType === 'focus_mode') {
    return {
      badge: 'FOCUS MODE ACTIVE',
      title: `${status.categoryName ?? 'Distracting sites'} are paused`,
      subtitle: `Stay locked in on ${status.domain ?? 'your work'}. Take a slow breath before deciding whether to step away from your focus session.`,
    };
  }
  if (status.reasonType === 'site_limit') {
    return {
      badge: 'SITE LIMIT REACHED',
      title: `Daily limit reached for ${status.domain}`,
      subtitle: `You've spent ${formatSecs(status.usedSeconds ?? 0)} out of your ${formatSecs(status.limitSeconds ?? 0)} daily goal on this site.`,
    };
  }
  if (status.reasonType === 'category_limit') {
    return {
      badge: 'CATEGORY LIMIT REACHED',
      title: `${status.categoryName ?? 'Category'} daily limit reached`,
      subtitle: `You've used ${formatSecs(status.usedSeconds ?? 0)} of your ${formatSecs(status.limitSeconds ?? 0)} allowance for ${status.categoryName ?? 'this category'}.`,
    };
  }
  return {
    badge: 'DAILY SCREEN TIME LIMIT',
    title: 'Daily browser limit reached',
    subtitle: `You've reached ${formatSecs(status.usedSeconds ?? 0)} of your ${formatSecs(status.limitSeconds ?? 0)} daily screen time goal.`,
  };
}

function mountOverlay(status: BlockStatus): void {
  if (!status.blocked) {
    removeOverlay();
    return;
  }

  // Avoid re-mounting if already showing the same block reason
  if (
    activeStatus &&
    activeStatus.reasonType === status.reasonType &&
    activeStatus.overrideKey === status.overrideKey &&
    document.getElementById(ROOT_ID)
  ) {
    return;
  }

  removeOverlay();
  activeStatus = status;

  const attach = () => {
    if (!activeStatus?.blocked) return;
    if (document.getElementById(ROOT_ID)) return;

    const host = document.createElement('div');
    host.id = ROOT_ID;
    host.style.cssText =
      'position:fixed;inset:0;z-index:2147483647;display:block;pointer-events:auto;';

    const shadow = host.attachShadow({ mode: 'closed' });
    const copy = getReasonHeadline(status);
    const pauseSeconds = Math.max(0, status.mindfulPauseSeconds ?? 5);
    const accent = /^#[0-9a-fA-F]{3,8}$/.test(status.categoryColor ?? '')
      ? status.categoryColor!
      : '#3B82F6';

    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif; }
        .backdrop {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.86);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          color: #F5F5F7;
          animation: screenlyFadeIn 280ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
          will-change: opacity, transform;
        }
        @keyframes screenlyFadeIn {
          from { opacity: 0; transform: scale(0.98) translate3d(0, 6px, 0); }
          to { opacity: 1; transform: scale(1) translate3d(0, 0, 0); }
        }
        @keyframes breathePulse {
          0%, 100% { transform: scale(0.88); opacity: 0.5; }
          50% { transform: scale(1.12); opacity: 1; }
        }
        .card {
          width: 100%;
          max-width: 440px;
          max-height: calc(100vh - 32px);
          overflow-y: auto;
          background: #121214;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 22px;
          padding: 28px 22px;
          text-align: center;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 24px 64px rgba(0, 0, 0, 0.85);
        }
        .logo-wrap {
          width: 56px;
          height: 56px;
          margin: 0 auto 18px;
          border-radius: 16px;
          background: #000000;
          border: 1px solid #262626;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
        }
        .breathe-ring {
          position: absolute;
          inset: -6px;
          border-radius: 20px;
          border: 1px solid ${accent}55;
          animation: breathePulse 4.5s ease-in-out infinite;
          pointer-events: none;
        }
        .badge {
          display: inline-block;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.08em;
          color: ${accent};
          background: ${accent}1A;
          border: 1px solid ${accent}40;
          padding: 4px 10px;
          border-radius: 999px;
          margin-bottom: 14px;
        }
        h1 {
          margin: 0 0 10px;
          font-size: 20px;
          font-weight: 600;
          line-height: 1.3;
          color: #FFFFFF;
        }
        p {
          margin: 0 0 24px;
          font-size: 14px;
          line-height: 1.55;
          color: #A1A1AA;
        }
        .breath-box {
          background: #0A0A0A;
          border: 1px solid #222222;
          border-radius: 14px;
          padding: 16px;
          margin-bottom: 20px;
        }
        .breath-text {
          font-size: 13px;
          color: #D4D4D8;
          font-weight: 500;
          margin-bottom: 8px;
        }
        .progress-track {
          height: 4px;
          background: rgba(255, 255, 255, 0.08);
          border-radius: 999px;
          overflow: hidden;
        }
        .progress-fill {
          height: 100%;
          width: 100%;
          background: ${accent};
          transform-origin: left;
          transform: scaleX(0);
          transition: transform 400ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform;
        }
        @media (prefers-reduced-motion: reduce) {
          .backdrop, .breathe-ring, .progress-fill { animation: none !important; transition: none !important; }
        }
        .actions {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        button {
          width: 100%;
          border-radius: 12px;
          padding: 11px 16px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          border: 1px solid transparent;
          transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), background-color 160ms ease, opacity 160ms ease;
        }
        button:active:not(:disabled) {
          transform: scale(0.97);
        }
        .btn-primary {
          background: #FFFFFF;
          color: #000000;
        }
        .btn-primary:hover {
          background: #E4E4E7;
        }
        .btn-override {
          background: #18181B;
          color: #E4E4E7;
          border-color: #27272A;
        }
        .btn-override:hover:not(:disabled) {
          background: #27272A;
          border-color: #3F3F46;
        }
        .btn-override:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .btn-link {
          background: transparent;
          color: #71717A;
          font-weight: 500;
          padding: 6px 12px;
        }
        .btn-link:hover {
          color: #D4D4D8;
        }
      </style>
      <div class="backdrop" role="dialog" aria-modal="true" aria-label="Screenly Mindful Pause">
        <div class="card">
          <div class="logo-wrap">
            <div class="breathe-ring"></div>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 3h14" />
              <path d="M5 21h14" />
              <path d="M7 3v4.5a5 5 0 0 0 2.2 4.15L12 13.5l2.8-1.85A5 5 0 0 0 17 7.5V3" />
              <path d="M7 21v-4.5a5 5 0 0 1 2.2-4.15L12 10.5l2.8 1.85A5 5 0 0 1 17 16.5V21" />
              <path d="M9.5 19.5h5" stroke="#E4E4E7" />
            </svg>
          </div>
          <div class="badge" id="badgeEl"></div>
          <h1 id="titleEl"></h1>
          <p id="subtitleEl"></p>
          <div class="breath-box" id="breathBox">
            <div class="breath-text" id="breathLabel"></div>
            <div class="progress-track">
              <div class="progress-fill" id="progressFill"></div>
            </div>
          </div>
          <div class="actions">
            <button class="btn-primary" id="closeTabBtn">Close Tab & Stay Mindful</button>
            <button class="btn-override" id="overrideBtn"></button>
            <button class="btn-link" id="dashboardBtn">Open Screenly Dashboard</button>
          </div>
        </div>
      </div>
    `;

    const badgeEl = shadow.getElementById('badgeEl');
    const titleEl = shadow.getElementById('titleEl');
    const subtitleEl = shadow.getElementById('subtitleEl');
    const closeBtn = shadow.getElementById('closeTabBtn');
    const overrideBtn = shadow.getElementById('overrideBtn') as HTMLButtonElement | null;
    const dashboardBtn = shadow.getElementById('dashboardBtn');
    const breathLabel = shadow.getElementById('breathLabel');
    const breathBox = shadow.getElementById('breathBox');
    const progressFill = shadow.getElementById('progressFill') as HTMLDivElement | null;

    if (badgeEl) badgeEl.textContent = copy.badge;
    if (titleEl) titleEl.textContent = copy.title;
    if (subtitleEl) subtitleEl.textContent = copy.subtitle;
    if (breathLabel) breathLabel.textContent = `Take a mindful breath... ${pauseSeconds}s`;
    if (overrideBtn) {
      overrideBtn.disabled = pauseSeconds > 0;
      overrideBtn.textContent =
        pauseSeconds > 0 ? `Allow +5 min (wait ${pauseSeconds}s)` : 'Allow +5 min';
    }

    closeBtn?.addEventListener('click', () => {
      void browser.runtime.sendMessage({ type: 'CLOSE_ACTIVE_TAB' });
    });

    dashboardBtn?.addEventListener('click', () => {
      void browser.runtime.sendMessage({ type: 'OPEN_DASHBOARD' });
    });

    overrideBtn?.addEventListener('click', async () => {
      if (!status.overrideKey) return;
      const res = (await browser.runtime.sendMessage({
        type: 'GRANT_OVERRIDE',
        overrideKey: status.overrideKey,
      })) as { expiresAt: number; nextBlock?: BlockStatus } | undefined;
      if (res?.nextBlock?.blocked) {
        mountOverlay(res.nextBlock);
        return;
      }
      removeOverlay();
    });

    if (pauseSeconds <= 0) {
      if (breathBox) breathBox.style.display = 'none';
    } else {
      let remaining = pauseSeconds;
      const startTime = Date.now();
      requestAnimationFrame(() => {
        if (progressFill) progressFill.style.transform = `scaleX(${Math.min(1, 1 / pauseSeconds)})`;
      });

      countdownTimer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        remaining = Math.max(0, pauseSeconds - elapsed);
        const ratio = Math.min(1, Math.max(0, (pauseSeconds - remaining) / pauseSeconds));
        if (progressFill) progressFill.style.transform = `scaleX(${ratio})`;

        if (remaining <= 0) {
          if (countdownTimer !== null) {
            clearInterval(countdownTimer);
            countdownTimer = null;
          }
          if (breathLabel) breathLabel.textContent = 'Mindful pause complete';
          if (overrideBtn) {
            overrideBtn.disabled = false;
            overrideBtn.textContent = 'Allow +5 min';
          }
        } else {
          const phase = remaining % 2 === 0 ? 'Breathe in slowly' : 'Breathe out gently';
          if (breathLabel) breathLabel.textContent = `${phase}... ${remaining}s`;
          if (overrideBtn) overrideBtn.textContent = `Allow +5 min (wait ${remaining}s)`;
        }
      }, 400);
    }

    const target = document.documentElement ?? document.body;
    target?.appendChild(host);
  };

  if (document.documentElement) {
    attach();
  } else {
    document.addEventListener('DOMContentLoaded', attach, { once: true });
  }
}

function removeBreakToast(): void {
  if (toastAutoCloseTimer !== null) {
    clearTimeout(toastAutoCloseTimer);
    toastAutoCloseTimer = null;
  }
  document.getElementById(TOAST_ROOT_ID)?.remove();
}

function showBreakToast(intervalMinutes: number): void {
  removeBreakToast();
  const attach = () => {
    if (document.getElementById(TOAST_ROOT_ID)) return;
    const host = document.createElement('div');
    host.id = TOAST_ROOT_ID;
    host.style.cssText =
      'position:fixed;top:16px;right:16px;left:16px;display:flex;justify-content:flex-end;z-index:2147483647;pointer-events:none;';

    const shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif; }
        .toast {
          pointer-events: auto;
          width: 100%;
          max-width: 320px;
          background: #141416;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 14px 16px;
          color: #F5F5F7;
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 18px 42px rgba(0, 0, 0, 0.72);
          animation: toastSlideIn 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @keyframes toastSlideIn {
          from { opacity: 0; transform: translate3d(0, -10px, 0) scale(0.97); }
          to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
        }
        .eyebrow { font-size: 10px; font-weight: 600; letter-spacing: 0.07em; color: #34D399; text-transform: uppercase; margin-bottom: 4px; }
        .title { font-size: 13px; font-weight: 600; color: #FFFFFF; margin-bottom: 4px; }
        .desc { font-size: 12px; line-height: 1.45; color: #A1A1AA; margin-bottom: 10px; }
        .actions { display: flex; gap: 8px; }
        button {
          flex: 1;
          border-radius: 9px;
          padding: 6px 10px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          border: 1px solid rgba(255,255,255,0.1);
          background: #1F1F23;
          color: #F4F4F5;
          transition: background-color 150ms ease, transform 150ms ease;
        }
        button:hover { background: #2C2C32; }
        button:active { transform: scale(0.97); }
        .primary { background: #FFFFFF; color: #000000; border-color: transparent; }
        .primary:hover { background: #E5E5EA; }
        @media (prefers-reduced-motion: reduce) {
          .toast { animation: none; }
        }
      </style>
      <div class="toast" role="status" aria-live="polite">
        <div class="eyebrow" id="toastEyebrow"></div>
        <div class="title">Rest your eyes for 20 seconds</div>
        <div class="desc">Look 20 feet away, drop your shoulders, and take a slow breath.</div>
        <div class="actions">
          <button class="primary" id="dismissBtn">Got it</button>
          <button id="snoozeBtn">Snooze 15m</button>
        </div>
      </div>
    `;

    const safeMinutes = Math.max(1, Math.round(Number(intervalMinutes) || 0));
    const eyebrowEl = shadow.getElementById('toastEyebrow');
    if (eyebrowEl) eyebrowEl.textContent = `Mindful Break · ${safeMinutes}m Active`;

    shadow.getElementById('dismissBtn')?.addEventListener('click', removeBreakToast);
    shadow.getElementById('snoozeBtn')?.addEventListener('click', () => {
      void browser.runtime.sendMessage({ type: 'SNOOZE_BREAK_REMINDER', minutes: 15 });
      removeBreakToast();
    });

    (document.documentElement ?? document.body)?.appendChild(host);
    toastAutoCloseTimer = setTimeout(removeBreakToast, 12_000);
  };

  if (document.documentElement) attach();
  else document.addEventListener('DOMContentLoaded', attach, { once: true });
}

browser.runtime.onMessage.addListener((message: unknown) => {
  if (!message || typeof message !== 'object' || !('type' in message)) return;
  const msg = message as ContentPushMessage;
  if (msg.type === 'SCREENLY_SHOW_BLOCK') {
    mountOverlay(msg.status);
  } else if (msg.type === 'SCREENLY_CLEAR_BLOCK') {
    removeOverlay();
  } else if (msg.type === 'SCREENLY_SHOW_BREAK_TOAST') {
    showBreakToast(msg.intervalMinutes);
  }
});

// Check block status immediately upon script load
void browser.runtime
  .sendMessage({ type: 'CHECK_SITE_BLOCK', url: window.location.href })
  .then((res) => {
    const status = res as BlockStatus | undefined;
    if (status?.blocked) {
      mountOverlay(status);
    }
  })
  .catch(() => {
    // Ignore when extension context reloads
  });
