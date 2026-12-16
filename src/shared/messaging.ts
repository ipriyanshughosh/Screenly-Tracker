import { browser } from './browserApi';
import type { BlockStatus, FocusState, LiveSnapshot, TrackerSettings } from './types';

export type ExtensionRequest =
  | { type: 'GET_LIVE_SNAPSHOT' }
  | { type: 'FORCE_SYNC' }
  | { type: 'TOGGLE_PAUSE'; paused?: boolean }
  | { type: 'START_FOCUS'; durationMinutes?: number; blockedCategoryIds?: string[] }
  | { type: 'STOP_FOCUS' }
  | { type: 'UPDATE_SETTINGS'; settings: TrackerSettings }
  | { type: 'SET_DOMAIN_CATEGORY'; domain: string; categoryId: string }
  | { type: 'CHECK_SITE_BLOCK'; url: string }
  | { type: 'GRANT_OVERRIDE'; overrideKey: string }
  | { type: 'CLOSE_ACTIVE_TAB' }
  | { type: 'OPEN_DASHBOARD' }
  | { type: 'RELOAD_FROM_STORAGE' }
  | { type: 'RESET_ALL_SETTINGS' }
  | { type: 'SNOOZE_BREAK_REMINDER'; minutes?: number };

export type ExtensionResponseMap = {
  GET_LIVE_SNAPSHOT: LiveSnapshot;
  FORCE_SYNC: LiveSnapshot;
  TOGGLE_PAUSE: { trackingPaused: boolean };
  START_FOCUS: FocusState;
  STOP_FOCUS: FocusState;
  UPDATE_SETTINGS: { ok: true };
  SET_DOMAIN_CATEGORY: { ok: true };
  CHECK_SITE_BLOCK: BlockStatus;
  GRANT_OVERRIDE: { expiresAt: number; nextBlock?: BlockStatus };
  CLOSE_ACTIVE_TAB: { ok: true };
  OPEN_DASHBOARD: { ok: true };
  RELOAD_FROM_STORAGE: { ok: true };
  RESET_ALL_SETTINGS: { ok: true; settings: TrackerSettings };
  SNOOZE_BREAK_REMINDER: { ok: true };
};

export type ContentPushMessage =
  | { type: 'SCREENLY_SHOW_BLOCK'; status: BlockStatus }
  | { type: 'SCREENLY_CLEAR_BLOCK' }
  | { type: 'SCREENLY_SHOW_BREAK_TOAST'; intervalMinutes: number };

export async function sendBgMessage<T extends ExtensionRequest>(
  message: T,
): Promise<ExtensionResponseMap[T['type']]> {
  return browser.runtime.sendMessage(message) as Promise<ExtensionResponseMap[T['type']]>;
}
