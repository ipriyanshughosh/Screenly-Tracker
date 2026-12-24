# Changelog

All notable changes to **Screenly : Mindful Screen Time Tracker** will be documented in this file.

## [1.1.0] - 2026-12-24

### Changed
- **Pitch-Black OLED Dark Mode Only:** Removed Light Mode and the Settings Theme switcher so all Popup, Dashboard, Focus Overlay, and Report Card surfaces stay tuned exclusively for OLED Dark Mode, migrating any legacy saved Light Mode preference cleanly.
- **Single-Line Top Header with Active Focus Timer:** Tightened desktop header spacing and button widths so `Focus MM:SS · Stop` and all toolbar controls remain aligned on one row without wrapping onto a second line.
- **Aligned Manifests & Docs:** Bumped version to `1.1.0` across Chrome and Firefox manifests and updated companion docs and website descriptions.

## [1.0.0] - 2026-12-13

### Added
- **Event-Driven Manifest V3 Engine:** Zero-lag tracking via `tabs.onActivated`, `tabs.onUpdated`, `tabs.onRemoved`, `windows.onFocusChanged`, `idle.onStateChanged`, and `alarms` with debounced ~5s storage writes, immediate flush on tab switch, and sleep-gap inflation protection.
- **100% Local Dual Storage:** All settings, rules, and compact summaries stored in `browser.storage.local`, granular logs stored locally in `IndexedDB` (`screenly_local_db`), and strict `connect-src 'none'` CSP enforcement.
- **Cross-Browser Builds:** Dedicated Chromium MV3 (`dist/chromium`) and Firefox Gecko MV3 (`dist/firefox`) configurations.
- **Shareable Report Cards &amp; Private Tab Mode:** Offline high-DPI PNG &amp; PDF export across custom ranges with domain masking, plus optional anonymous `Private Tab` duration tracking with zero URL or title storage.
- **Symmetrical 2x3 Bento Dashboard:** Usage Summary & Smart Highlights, Daily Activity Stacked Bar Chart, Categories Donut, Today's Limit Ring, 24-Hour Weekly Heatmap, and Most Used Sites with live Portal recategorization.
- **Customization & Controls:** Dark (Pitch-Black OLED) & Clean Light themes, 6 live accents, `#1`-`#6` dashboard block ordering, custom category creation/renaming, domain/keyword auto-rules, and Domain/Title/Hybrid tracking modes.
- **Focus Mode & Guardrails:** Built-in Pomodoro focus session timer, recurring schedules (`Morning Deep Work`, `Night Wind-Down`, custom windows), smart idle & media (`tab.audible`) detection, eye-rest break reminders, and closed Shadow DOM mindful breathing overlay with `+5 min` override.
- **Companion Website (`website/`):** Interactive live dashboard, popup, and guardrail playground with 240+ domain offline classifier showcase.
