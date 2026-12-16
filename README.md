<p align="center">
  <img src="./Profile%20PNG/06-logo-font-widescreen-16x9.png" alt="Screenly — Mindful Screen Time Tracker" width="100%" />
</p>

<h1 align="center">Screenly : Mindful Screen Time Tracker</h1>

<p align="center">
  An ultra-lightweight, 100% local, privacy-first <strong>Manifest V3</strong> browser screen time tracker and focus companion for Chrome, Edge, Brave, Arc, and Firefox.
</p>

<p align="center">
  <a href="https://screenlytracker.pages.dev/"><strong>Live Website &amp; Interactive Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/ipriyanshughosh/Screenly-Tracker/releases"><strong>Download Release ZIPs</strong></a>
  &nbsp;·&nbsp;
  <a href="./PRIVACY.md"><strong>Privacy Charter</strong></a>
  &nbsp;·&nbsp;
  <a href="./LICENSE"><strong>MIT License</strong></a>
</p>

---

## Visual Overview

| Live Bento Dashboard | Toolbar Popup &amp; Focus Mode | Shareable Report Card |
| :---: | :---: | :---: |
| ![Live Bento Dashboard](./screenshots/01-live-bento-dashboard.png) | ![Toolbar Popup and Focus Mode](./screenshots/02-toolbar-popup-and-focus.png) | ![Shareable Report Card](./screenshots/03-shareable-report-card.png) |

---

## Key Features

- **100% Local &amp; Privacy-First Architecture:** All settings, rules, and daily summaries stay in `browser.storage.local`, and granular hourly history lives locally in `IndexedDB`. Enforced by Content Security Policy (`connect-src 'none'`) — zero servers, zero analytics, zero telemetry.
- **Track Private Tabs Privately:** Disabled by default. When explicitly enabled in **Settings → Data &amp; Backup**, private/incognito browsing duration is counted solely under an anonymized `Private Tab` bucket — zero domains, URLs, titles, or favicons are ever recorded.
- **Shareable Black-Only Report Cards (Offline PNG &amp; PDF):** Generate high-resolution report cards for **Daily**, **Weekly**, **Monthly**, **Yearly**, or **Custom** date ranges with optional domain masking, downloadable offline as crisp PNG images or PDFs.
- **Zero-Lag MV3 Engine &amp; Live Sync:** Event-driven listeners (`tabs.onActivated`, `tabs.onUpdated`, `windows.onFocusChanged`, `idle.onStateChanged`, `alarms`) with debounced persistence, immediate flush on tab switch, sleep-gap inflation guards, and a **Manual Sync / Refresh** control.
- **Symmetrical 2×3 Bento Dashboard (`dashboard.html`):** Usage Summary &amp; Smart Highlights, Daily Activity Stacked Bar Chart, Categories Donut, Today's Limit Ring, 24-Hour Heatmap, and Most Used Sites with inline category tagging, expandable cards, custom card ordering (`#1`–`#6`), and keyboard shortcuts (`Alt+F`, `Alt+P`, `Esc`).
- **Compact Toolbar Popup (`popup.html`):** Real-time 1-second active timer, Today's Limit progress ring, top used domains, quick Focus &amp; Pause controls, and one-click access to the full dashboard.
- **Offline Auto-Categorizer &amp; Guardrails:** Built-in rules covering 240+ domains across 11 customizable categories, regex/keyword rules, Pomodoro Focus Mode, recurring Focus schedules, eye-rest reminders, and a calm Shadow DOM mindful breathing overlay.
- **Frosty Mint Obsidian &amp; Clean Light Themes:** Zero-flash startup (`public/theme-init.js`), Dark/Light theme toggle, and 6 accent presets defaulting to Frosty Mint (`#17C662`).

---

## How to Install Locally

Because Screenly is currently distributed openly on GitHub rather than paid extension stores, you can load it locally in under 30 seconds:

### Chrome, Brave, Edge &amp; Arc (Chromium)
1. Download **`screenly-chromium.zip`** from the [Releases page](https://github.com/ipriyanshughosh/Screenly-Tracker/releases) or [screenlytracker.pages.dev](https://screenlytracker.pages.dev/#install) and extract the folder.
2. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`).
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder.

### Mozilla Firefox
1. Download **`screenly-firefox.zip`** from the [Releases page](https://github.com/ipriyanshughosh/Screenly-Tracker/releases) or [screenlytracker.pages.dev](https://screenlytracker.pages.dev/#install) and extract it locally.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and select `manifest.json` inside the extracted folder.

---

## Development &amp; Building From Source

```bash
# Clone the repository
git clone https://github.com/ipriyanshughosh/Screenly-Tracker.git
cd Screenly-Tracker

# Install extension dependencies
npm install

# Run TypeScript check and Vitest suite
npm run typecheck
npm test

# Build Chromium and Firefox MV3 bundles (dist/chromium & dist/firefox)
npm run build

# Package clean POSIX ZIP archives (releases/screenly-chromium.zip & screenly-firefox.zip)
node scripts/package-zips.mjs
```

### Companion Showcase Website (`website/`)
The showcase web app and interactive playground live in `website/` and power [screenlytracker.pages.dev](https://screenlytracker.pages.dev/):

```bash
cd website
npm install
npm run build   # Outputs static bundle to website/dist/
```

---

## Project Structure

```text
Screenly/
├── manifests/
│   ├── manifest.chrome.json     # Chromium MV3 manifest (connect-src 'none')
│   └── manifest.firefox.json    # Firefox Gecko MV3 manifest
├── public/                      # Static icons (16..128 PNG) & dashboard/popup logos
├── screenshots/                 # Official 16:10 showcase captures
├── scripts/
│   ├── build-extensions.mjs     # Builds dist/chromium and dist/firefox
│   └── package-zips.mjs         # Generates POSIX-compliant release ZIP files
├── src/
│   ├── background/              # Event-driven MV3 tracker & alarms
│   ├── components/              # Shared React UI controls
│   ├── content/                 # Closed Shadow DOM mindful pause overlay
│   ├── dashboard/               # Bento dashboard, Settings & Report Card modal
│   ├── popup/                   # 440px toolbar quick view
│   └── shared/                  # Storage, IndexedDB, analytics, offline PDF & classifier
├── tests/                       # Vitest unit & UI suites
└── website/                     # Interactive showcase site (Cloudflare Pages)
```

---

## Privacy, License &amp; Contributing
- **Privacy Guarantee:** Read [PRIVACY.md](./PRIVACY.md) — enforced `connect-src 'none'`, zero telemetry, full JSON/CSV export and instant data wipe.
- **Contributing:** See [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a Pull Request.
- **License:** Open source under the [MIT License](./LICENSE) © **Priyanshu Ghosh** ([priyanshughosh.pages.dev](https://priyanshughosh.pages.dev)).
