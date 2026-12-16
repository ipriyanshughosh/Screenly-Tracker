# Screenly : Mindful Screen Time Tracker

An ultra-lightweight, 100% local, privacy-first **Manifest V3** browser extension for Chrome, Edge, Brave, and Firefox.

## Key Highlights
- **100% Local & Privacy-First:** Settings, domain/keyword rules, and daily summaries stay in `browser.storage.local`, while granular hourly and historical logs live in `IndexedDB`. Enforced by CSP (`connect-src 'none'`) — zero external API calls, zero analytics, zero telemetry.
- **Event-Driven MV3 Engine & Real-Time Live Sync:** Built on `tabs.onActivated`, `tabs.onUpdated`, `tabs.onRemoved`, `windows.onFocusChanged`, `idle.onStateChanged`, and `alarms` with ~5s debounced batched persistence, immediate flush on tab switch, sleep-gap inflation protection, tab-switch counting, a 1-second UI ticker, `storage.onChanged` live updates, and a dedicated **Manual Sync / Refresh** button (`FORCE_SYNC`).
- **Apple-Grade Appearance, Themes & Adaptive Power Features:**
  - **2 Clean Themes & 6 Accents:** **Dark** (Pitch Black OLED) and **Light** with zero flash on load (`public/theme-init.js`), plus 6 accent color presets.
  - **Productivity Score & Visit Analytics:** Classifies categories into Productive, Neutral, or Distracting to compute your live Productivity Score (%) alongside per-site visit counts and average session duration.
  - **Scheduled Focus & Mindful Break Reminders:** Set recurring Focus / Wind-Down schedules (`Morning Deep Work`, `Night Wind-Down`, or custom windows) and continuous eye-rest reminders (non-blocking in-page corner banner or optional browser notification).
  - **Data Retention Auto-Cleanup:** Automatically prune logs older than `30d`, `90d`, or `1y`, or keep forever.
  - **Extensive Local Categorization:** Built-in dictionary covering 240+ major domains across 11 categories plus `.edu`/`.gov` TLD and 45+ keyword heuristics.
  - **Cross-Platform Desktop & Mobile Support:** Works seamlessly across desktop Chrome, Edge, Brave, Firefox, and mobile browsers supporting extensions (including Firefox Android via `gecko_android` with safe fallbacks when desktop `windows` APIs are absent).
  - **Tracking Display Modes:** Switch seamlessly between **Website Domain / URL**, **Website Title**, or **Hybrid (Title + Domain)**.
  - **Customizable Dashboard Layout & Category Renaming:** Reorder any of the 6 dashboard blocks (`#1`–`#6`) in **Settings → Appearance**, rename/recolor any built-in or custom category in **Settings → Categories & Rules**, and keep selected `Day | Week | Month` views persistent across reloads.
  - **11 Built-In Categories + Keyword Rules:** Auto-categorizes 240+ domains across Productivity & Work, AI & Dev Tools, Video & Streaming, Social Media, Communication & Mail, News & Reading, Education & Learning, Shopping & Finance, Gaming & Entertainment, Design & Creative, and Other.
  - **Compact Popup (`popup.html`):** Animated logo, pulsing **Live** dot, circular Refresh button, Today's Limit ring, top 5 sites with React Portal category pills, Focus/Pause toggles, **"View Detailed Report →"**, and **"Made With ❤️ By Priyanshu Ghosh"** signature.
  - **Symmetrical 2×3 Bento Dashboard (`dashboard.html`):** Lazy-loaded expandable card modals (`⤢`), locked-height Settings modal with 60fps gliding tabs, Daily Goal Streaks, Tab-Switch analytics, and keyboard shortcuts (`Alt+F` Focus, `Alt+P` Pause, `Esc` Close).
- **Mindful Limits & Focus / Pomodoro:** Global daily, per-category, and per-site limits plus Focus Mode with a calm Shadow DOM overlay, 5-second mindful breathing countdown, and `+5 min` override.
- **Smart Idle & Media Detection:** Automatically pauses when idle/locked while optionally continuing when active audio/video (`tab.audible`) is playing.

---

## Project Structure

```text
Screenly/
├── assets/
│   └── custom-logo.jpg          # Drop your custom icon.png / custom-logo.png here
├── manifests/
│   ├── manifest.chrome.json     # MV3 manifest for Chrome, Edge, Brave, Arc, Opera
│   └── manifest.firefox.json    # MV3 manifest for Firefox (Gecko)
├── public/
│   ├── assets/
│   │   └── logo.png             # Processed 256x256 UI logo (animated on open)
│   └── icons/
│       ├── icon-16.png
│       ├── icon-32.png
│       ├── icon-48.png
│       └── icon-128.png
├── scripts/
│   ├── generate-icons.ps1       # Generates 16/32/48/128 PNG icons + logo.png
│   └── build-extensions.mjs     # Builds dist/chromium and dist/firefox MV3 packages
├── src/
│   ├── background/
│   │   ├── index.ts             # MV3 event & alarm wiring
│   │   └── tracker.ts           # Core tracking state machine & limit evaluator
│   ├── content/
│   │   └── blockOverlay.ts      # Shadow DOM mindful pause & breathing countdown overlay
│   ├── components/              # Shared UI (AnimatedLogo, SiteIcon, ProgressRing, etc.)
│   ├── popup/                   # Quick-view toolbar popup
│   ├── dashboard/               # Full-page Bento dashboard & Settings modal
│   ├── shared/                  # Storage, IndexedDB, analytics, categorization, time utils
│   └── styles/globals.css       # Pitch-black #000000 / #121212 dark theme & animations
├── tests/                       # Vitest unit tests
├── popup.html
├── dashboard.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Swapping Your Custom Logo

1. Place your square logo image as `assets/icon.png` (or `assets/custom-logo.png` / `assets/logo.png`).
2. Run the icon generator to crop, supersample, and export all MV3 sizes (`16x16`, `32x32`, `48x48`, `128x128`) plus `public/assets/logo.png`:
   ```bash
   npm run icons
   ```
3. Rebuild the extension bundles:
   ```bash
   npm run build
   ```
*(Note: Manifest V3 requires raster `.png` files for toolbar icons in `public/icons/`. If you also have a vector `logo.svg` for the UI header, place it at `public/assets/logo.svg` and update the `<img src="./assets/logo.svg" />` path in `src/components/AnimatedLogo.tsx`.)*

---

## Development, Testing & Building

```bash
# Install dependencies
npm install

# TypeScript strict check
npm run typecheck

# Run unit tests (time splitting, categorization, analytics, tracker + limits)
npm test

# Build both Chromium and Firefox MV3 packages
npm run build
```

Build outputs:
- `dist/chromium/` — ready for **Chrome, Edge, Brave, Opera, Vivaldi**
- `dist/firefox/` — ready for **Firefox**

---

## Loading the Extension Locally

### Option A: Download Ready-to-Use Release ZIP (Recommended for Users)
1. Download `screenly-chromium.zip` (Chrome, Edge, Brave, Arc, Vivaldi) or `screenly-firefox.zip` (Firefox Desktop & Android) from the **Releases** page on GitHub or the Screenly website.
2. Extract the downloaded `.zip` into a folder on your computer.
3. Follow the Chrome/Edge/Brave or Firefox steps below to load the extracted folder.

### Option B: Build from Source

### Chrome / Edge / Brave (Chromium)
1. Run `npm run build` (or extract `screenly-chromium.zip`).
2. Open `chrome://extensions` (`edge://extensions` or `brave://extensions`).
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `dist/chromium` folder (or your extracted folder).

### Firefox (Desktop & Firefox Android)
1. Run `npm run build` (or extract `screenly-firefox.zip`).
2. Open `about:debugging#/runtime/this-firefox` (or Firefox Android debug bridge).
3. Click **Load Temporary Add-on...**.
4. Select `manifest.json` inside `dist/firefox/` (or your extracted folder — `gecko` + `gecko_android` configured).

---

## Companion Website (`website/`)
The standalone product website and interactive in-browser playground lives inside `website/` and can be hosted directly on Cloudflare Pages, Vercel, or Netlify (Root Directory: `website`, Build Command: `npm run build`, Output Directory: `dist`).

---

## Privacy, License & Contributions
- **Privacy Policy:** Read [PRIVACY.md](./PRIVACY.md) — zero telemetry, zero remote requests (`connect-src 'none'`).
- **Contributing:** See [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a Pull Request.
- **License:** Released under the [MIT License](./LICENSE) by **Priyanshu Ghosh**.
