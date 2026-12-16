# Privacy Policy — Screenly : Mindful Screen Time Tracker

**Effective Date:** December 13, 2026

Screenly is built on a single foundational guarantee: **your browsing activity belongs strictly to you and never leaves your browser.**

## 1. Zero Data Collection & Zero Network Requests
- **No servers, no cloud sync, no external APIs:** Screenly enforces `connect-src 'none'` inside its extension Content Security Policy (`manifest.json`), making outbound network requests from extension pages impossible at the browser level.
- **No analytics, telemetry, or crash reporting:** Screenly never collects IP addresses, usage telemetry, identifiers, or crash dumps.
- **Zero ads or affiliate tracking:** The extension contains no third-party SDKs, trackers, or monetization scripts.

## 2. Where Your Data Lives
All data stays 100% locally inside your browser profile:
- `browser.storage.local`: stores your preferences, categories, domain/keyword rules, active focus state, ignore list, and compact daily summaries.
- `IndexedDB` (`screenly_local_db`): stores granular hourly usage logs and cached site metadata locally.

## 3. Permissions Used & Why
- `tabs`: detects the active tab URL/title cleanly on focus and tab transitions to attribute screen time and enforce mindful block overlays.
- `storage` & `unlimitedStorage`: persists preferences and browsing history strictly inside local browser storage.
- `alarms`: runs a lightweight periodic heartbeat and Pomodoro countdown timer without keeping background scripts constantly spinning.
- `idle`: detects system inactivity/lock state so away time is never counted as active browsing.
- `favicon` (Chromium): renders crisp cached local site favicons (`/_favicon/`) without making external icon requests.
- `notifications` *(optional)*: only requested if you explicitly switch Mindful Break Reminders from the default In-Page Banner to System Notifications.

## 4. Private / Incognito Tab Guarantee
By default, Screenly skips private/incognito tabs completely so zero private session data is stored. If you explicitly toggle **Track Private Tabs Privately** inside **Settings → Data &amp; Backup**, Screenly measures total duration only under an anonymous `Private Tab` label — no domain names, URLs, page titles, or favicons from private tabs are ever saved.

## 5. User Control & Data Deletion
At any time inside **Settings → Data & Backup**, you can:
- Export all history and rules as JSON or CSV.
- Import backups locally (`Merge` or `Replace`).
- Enable automatic retention pruning (`30 Days`, `90 Days`, `1 Year`, or `Keep Forever`).
- Reset settings only or click **Clear All Data** to permanently erase all local storage and IndexedDB records immediately.

## 6. Contact
For questions, code audits, or security reports, please open an issue on the [Screenly GitHub Repository](https://github.com/ipriyanshughosh/Screenly-Tracker/issues) or visit [priyanshughosh.pages.dev](https://priyanshughosh.pages.dev).
