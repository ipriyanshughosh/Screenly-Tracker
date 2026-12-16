import browser from 'webextension-polyfill';

export { browser };

declare const chrome:
  | { runtime?: { getManifest?: () => { permissions?: string[] } } }
  | undefined;

export function isChromiumFaviconAvailable(): boolean {
  try {
    return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.getManifest?.().permissions?.includes('favicon'));
  } catch {
    return false;
  }
}

export function getLocalFaviconUrl(domain: string, size = 32): string | null {
  if (!isChromiumFaviconAvailable()) return null;
  try {
    const cleanHost = domain.replace(/^\*\./, '').split('/')[0] || domain;
    if (!cleanHost || cleanHost.startsWith('/')) return null;
    const baseUrl = browser.runtime.getURL('/_favicon/');
    const url = new URL(baseUrl);
    url.searchParams.set('pageUrl', `https://${cleanHost}`);
    url.searchParams.set('size', String(size));
    return url.toString();
  } catch {
    return null;
  }
}

export async function openOrFocusDashboard(): Promise<void> {
  const dashboardUrl = browser.runtime.getURL('dashboard.html');
  try {
    const tabs = await browser.tabs.query({});
    const existing = tabs.find((t) => t.url?.startsWith(dashboardUrl));
    if (existing?.id != null) {
      await browser.tabs.update(existing.id, { active: true });
      if (existing.windowId != null && browser.windows?.update) {
        await browser.windows.update(existing.windowId, { focused: true }).catch(() => undefined);
      }
      return;
    }
  } catch {
    // Fallback to creating a new tab
  }
  await browser.tabs.create({ url: dashboardUrl });
}

export async function updateToolbarBadge(text: string, bgColor = '#3B82F6'): Promise<void> {
  try {
    if (!browser.action?.setBadgeText) return;
    await browser.action.setBadgeText({ text });
    if (text) {
      await browser.action.setBadgeBackgroundColor?.({ color: bgColor });
      if (typeof browser.action.setBadgeTextColor === 'function') {
        await browser.action.setBadgeTextColor({ color: '#FFFFFF' });
      }
    }
  } catch {
    // Non-fatal on mobile/browsers lacking badge methods
  }
}
