// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BlockStatus } from '../src/shared/types';

type MessageListener = (msg: unknown) => void;

const messageListeners: MessageListener[] = [];
const sentMessages: Array<{ type: string; [key: string]: unknown }> = [];
const capturedShadows = new Map<Element, ShadowRoot>();

const nextOverrideBlock: BlockStatus = {
  blocked: true,
  reasonType: 'site_limit',
  overrideKey: 'site:youtube.com',
  domain: 'youtube.com',
  categoryId: 'video',
  categoryName: 'Video & Streaming',
  categoryColor: '#A855F7',
  usedSeconds: 1800,
  limitSeconds: 1800,
  mindfulPauseSeconds: 0,
};

vi.mock('webextension-polyfill', () => ({
  default: {
    runtime: {
      onMessage: {
        addListener: vi.fn((cb: MessageListener) => {
          messageListeners.push(cb);
        }),
      },
      sendMessage: vi.fn(async (msg: { type: string; [key: string]: unknown }) => {
        sentMessages.push(msg);
        if (msg.type === 'CHECK_SITE_BLOCK') {
          return { blocked: false, mindfulPauseSeconds: 5 };
        }
        if (msg.type === 'GRANT_OVERRIDE') {
          return { expiresAt: Date.now() + 300_000, nextBlock: nextOverrideBlock };
        }
        return { ok: true };
      }),
    },
  },
}));

describe('Shadow DOM mindful overlay & break toast security', () => {
  beforeEach(async () => {
    vi.resetModules();
    messageListeners.length = 0;
    sentMessages.length = 0;
    capturedShadows.clear();
    document.body.innerHTML = '';

    const origAttachShadow = Element.prototype.attachShadow;
    vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (
      this: Element,
      init: ShadowRootInit,
    ) {
      const root = origAttachShadow.call(this, { ...init, mode: 'open' });
      capturedShadows.set(this, root);
      return root;
    });

    await import('../src/content/blockOverlay');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('safely escapes malicious HTML in schedule/category labels and transitions stacked blocks on +5m override', async () => {
    const pushListener = messageListeners[0];
    expect(pushListener).toBeTypeOf('function');

    const maliciousBlock: BlockStatus = {
      blocked: true,
      reasonType: 'scheduled_focus',
      scheduleName: '<img src=x onerror=alert(1)>',
      overrideKey: 'sched:evil:video',
      domain: 'youtube.com',
      categoryId: 'video',
      categoryName: '<script>evil()</script>',
      categoryColor: 'red;position:fixed', // Invalid CSS hex should fallback safely
      mindfulPauseSeconds: 0,
    };

    pushListener({ type: 'SCREENLY_SHOW_BLOCK', status: maliciousBlock });

    const host = document.getElementById('screenly-mindful-overlay-root');
    expect(host).toBeTruthy();
    const shadow = capturedShadows.get(host!);
    expect(shadow).toBeTruthy();

    // Zero injected HTML nodes from payload strings
    expect(shadow!.querySelector('img')).toBeNull();
    expect(shadow!.querySelector('script')).toBeNull();
    expect(shadow!.getElementById('badgeEl')?.textContent).toContain('<IMG SRC=X ONERROR=ALERT(1)>');
    expect(shadow!.getElementById('titleEl')?.textContent).toContain('<script>evil()</script>');

    // Clicking +5 min override transitions immediately into stacked site_limit block returned by GRANT_OVERRIDE
    const overrideBtn = shadow!.getElementById('overrideBtn') as HTMLButtonElement;
    expect(overrideBtn.disabled).toBe(false);
    overrideBtn.click();

    await vi.waitFor(() => {
      const updatedHost = document.getElementById('screenly-mindful-overlay-root');
      const updatedShadow = updatedHost ? capturedShadows.get(updatedHost) : undefined;
      expect(updatedShadow?.getElementById('badgeEl')?.textContent).toBe('SITE LIMIT REACHED');
    });
  });

  it('displays break reminder corner toast safely and supports snooze', () => {
    const pushListener = messageListeners[0];
    pushListener({ type: 'SCREENLY_SHOW_BREAK_TOAST', intervalMinutes: 25 });

    const toastHost = document.getElementById('screenly-break-toast-root');
    expect(toastHost).toBeTruthy();
    const shadow = capturedShadows.get(toastHost!);
    expect(shadow?.getElementById('toastEyebrow')?.textContent).toBe('Mindful Break · 25m Active');

    const snoozeBtn = shadow?.getElementById('snoozeBtn') as HTMLButtonElement;
    snoozeBtn.click();

    expect(
      sentMessages.some((m) => m.type === 'SNOOZE_BREAK_REMINDER' && m.minutes === 15),
    ).toBe(true);
    expect(document.getElementById('screenly-break-toast-root')).toBeNull();
  });
});
