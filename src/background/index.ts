import { browser } from '../shared/browserApi';
import { STORAGE_KEYS } from '../shared/constants';
import type { ExtensionRequest } from '../shared/messaging';
import { ScreenlyTrackerEngine } from './tracker';

const engine = new ScreenlyTrackerEngine();

// Initialize immediately on worker startup
void engine.init().then(() => engine.syncActiveTabFromBrowser());

browser.runtime.onInstalled.addListener(() => {
  void engine.init().then(async (state) => {
    const { saveSettings } = await import('../shared/storage');
    await saveSettings(state.settings);
    await engine.syncActiveTabFromBrowser();
  });
});

browser.runtime.onStartup.addListener(() => {
  void engine.init().then(() => engine.syncActiveTabFromBrowser());
});

browser.tabs.onActivated.addListener((activeInfo) => {
  void engine.onTabActivated(activeInfo);
});

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  void engine.onTabUpdated(tabId, changeInfo, tab);
});

browser.tabs.onRemoved.addListener((tabId) => {
  void engine.onTabRemoved(tabId);
});

browser.windows?.onFocusChanged?.addListener((windowId) => {
  void engine.onWindowFocusChanged(windowId);
});

browser.idle?.onStateChanged?.addListener((newState) => {
  void engine.onIdleStateChanged(newState);
});

browser.alarms?.onAlarm?.addListener((alarm) => {
  void engine.onAlarm(alarm);
});

browser.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (
    changes[STORAGE_KEYS.DAILY_RECORDS] ||
    changes[STORAGE_KEYS.SETTINGS] ||
    changes[STORAGE_KEYS.FOCUS_STATE]
  ) {
    // Only reload if external UI page cleared/imported data
    if (changes[STORAGE_KEYS.DAILY_RECORDS]?.newValue && Object.keys(changes[STORAGE_KEYS.DAILY_RECORDS].newValue as object).length === 0) {
      void engine.reloadExternalStorageChange();
    }
  }
});

browser.runtime.onConnect?.addListener((port) => {
  if (port.name === 'screenly_popup') {
    void engine.onPopupConnected();
    port.onDisconnect.addListener(() => {
      engine.onPopupDisconnected();
    });
  }
});

browser.runtime.onMessage.addListener((message: unknown, sender: browser.Runtime.MessageSender) => {
  if (!message || typeof message !== 'object' || !('type' in message)) {
    return undefined;
  }
  return engine.handleMessage(message as ExtensionRequest, sender);
});
