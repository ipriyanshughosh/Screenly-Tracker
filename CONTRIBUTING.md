# Contributing to Screenly

Thank you for helping improve **Screenly : Mindful Screen Time Tracker**! Every contribution must preserve our core promises:

- **100% Local & Privacy-First:** Never add external API calls, remote asset fetches, analytics, or network telemetry (`connect-src 'none'` must always hold).
- **Cross-Browser Compatibility:** Keep both Chromium MV3 (`dist/chromium`) and Firefox Gecko MV3 (`dist/firefox`, including `gecko_android` safe fallbacks) working cleanly.
- **Lightweight Bundle & Accessible UI:** Avoid unnecessary heavy dependencies, ensure keyboard accessibility (`Tab`, `Esc`), and verify both Dark and Light modes.

## Local Development Setup

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Loading Unpacked Builds
- **Chrome / Edge / Brave:** Open `chrome://extensions`, enable Developer mode, click **Load unpacked**, and select `dist/chromium`.
- **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `dist/firefox/manifest.json`.

## Pull Request Checklist
1. `npm run typecheck` passes with zero errors.
2. `npm test` passes all test suites (add unit/UI tests in `tests/` for new features or bug fixes).
3. `npm run build` packages both `dist/chromium` and `dist/firefox` cleanly.
4. No non-ASCII hardcoded copy issues, no hardcoded network URLs, and responsive verification across Desktop, Tablet, Mobile, and Popup views.
