export type CategoryValence = 'productive' | 'neutral' | 'distracting';

export interface CategoryDef {
  id: string;
  name: string;
  color: string;
  valence: CategoryValence;
}

export interface SiteSample {
  domain: string;
  title: string;
  categoryId: string;
  seconds: number;
  visits: number;
}

export function isDecemberHolidaySeason(now: Date = new Date()): boolean {
  return now.getMonth() === 11;
}

export function applyWebsiteTheme(): void {
  if (typeof document === 'undefined') return;
  const inDecember = isDecemberHolidaySeason();

  const root = document.documentElement;
  root.setAttribute('data-theme', 'oled');
  root.removeAttribute('data-palette');
  root.setAttribute('data-holiday-hat', inDecember ? 'on' : 'off');
  root.setAttribute('data-holiday-snow', inDecember ? 'on' : 'off');
  root.style.colorScheme = 'dark';
}

export const CATEGORIES: CategoryDef[] = [
  { id: 'productivity', name: 'Productivity & Work', color: '#3B82F6', valence: 'productive' },
  { id: 'ai_dev', name: 'AI & Dev Tools', color: '#06B6D4', valence: 'productive' },
  { id: 'video', name: 'Video & Streaming', color: '#A855F7', valence: 'distracting' },
  { id: 'social', name: 'Social Media', color: '#EC4899', valence: 'distracting' },
  { id: 'communication', name: 'Communication & Mail', color: '#6366F1', valence: 'neutral' },
  { id: 'news', name: 'News & Reading', color: '#10B981', valence: 'neutral' },
  { id: 'education', name: 'Education & Learning', color: '#84CC16', valence: 'productive' },
  { id: 'shopping', name: 'Shopping & Finance', color: '#F59E0B', valence: 'neutral' },
  { id: 'gaming', name: 'Gaming & Entertainment', color: '#F97316', valence: 'distracting' },
  { id: 'design', name: 'Design & Creative', color: '#F43F5E', valence: 'productive' },
  { id: 'other', name: 'Other', color: '#71717A', valence: 'neutral' },
];

export const BUILTIN_DOMAIN_MAP: Record<string, string> = {
  'notion.so': 'productivity',
  'docs.google.com': 'productivity',
  'sheets.google.com': 'productivity',
  'drive.google.com': 'productivity',
  'calendar.google.com': 'productivity',
  'linear.app': 'productivity',
  'figma.com': 'productivity',
  'slack.com': 'productivity',
  'trello.com': 'productivity',
  'asana.com': 'productivity',
  'jira.com': 'productivity',
  'miro.com': 'productivity',
  'zoom.us': 'productivity',
  'meet.google.com': 'productivity',
  'obsidian.md': 'productivity',
  'clickup.com': 'productivity',
  'todoist.com': 'productivity',
  'github.com': 'ai_dev',
  'gitlab.com': 'ai_dev',
  'chatgpt.com': 'ai_dev',
  'claude.ai': 'ai_dev',
  'gemini.google.com': 'ai_dev',
  'aistudio.google.com': 'ai_dev',
  'perplexity.ai': 'ai_dev',
  'deepseek.com': 'ai_dev',
  'cursor.com': 'ai_dev',
  'stackoverflow.com': 'ai_dev',
  'vercel.com': 'ai_dev',
  'supabase.com': 'ai_dev',
  'cloudflare.com': 'ai_dev',
  'developer.mozilla.org': 'ai_dev',
  'npmjs.com': 'ai_dev',
  'huggingface.co': 'ai_dev',
  'youtube.com': 'video',
  'youtu.be': 'video',
  'music.youtube.com': 'video',
  'netflix.com': 'video',
  'twitch.tv': 'video',
  'primevideo.com': 'video',
  'hotstar.com': 'video',
  'spotify.com': 'video',
  'open.spotify.com': 'video',
  'crunchyroll.com': 'video',
  'x.com': 'social',
  'twitter.com': 'social',
  'instagram.com': 'social',
  'reddit.com': 'social',
  'linkedin.com': 'social',
  'facebook.com': 'social',
  'threads.net': 'social',
  'tiktok.com': 'social',
  'bsky.app': 'social',
  'mail.google.com': 'communication',
  'web.whatsapp.com': 'communication',
  'discord.com': 'communication',
  'teams.microsoft.com': 'communication',
  'telegram.org': 'communication',
  'outlook.live.com': 'communication',
  'proton.me': 'communication',
  'medium.com': 'news',
  'substack.com': 'news',
  'bbc.com': 'news',
  'nytimes.com': 'news',
  'wikipedia.org': 'news',
  'news.ycombinator.com': 'news',
  'reuters.com': 'news',
  'theverge.com': 'news',
  'techcrunch.com': 'news',
  'arxiv.org': 'news',
  'coursera.org': 'education',
  'udemy.com': 'education',
  'khanacademy.org': 'education',
  'leetcode.com': 'education',
  'freecodecamp.org': 'education',
  'geeksforgeeks.org': 'education',
  'kaggle.com': 'education',
  'overleaf.com': 'education',
  'amazon.in': 'shopping',
  'amazon.com': 'shopping',
  'flipkart.com': 'shopping',
  'zerodha.com': 'shopping',
  'groww.in': 'shopping',
  'tradingview.com': 'shopping',
  'stripe.com': 'shopping',
  'steampowered.com': 'gaming',
  'chess.com': 'gaming',
  'lichess.org': 'gaming',
  'ign.com': 'gaming',
  'imdb.com': 'gaming',
  'letterboxd.com': 'gaming',
  'dribbble.com': 'design',
  'behance.net': 'design',
  'canva.com': 'design',
  'unsplash.com': 'design',
  'framer.com': 'design',
  'webflow.com': 'design',
  'excalidraw.com': 'design',
};

const KEYWORD_RULES: Array<{ keyword: string; categoryId: string }> = [
  { keyword: 'mail', categoryId: 'communication' },
  { keyword: 'inbox', categoryId: 'communication' },
  { keyword: 'course', categoryId: 'education' },
  { keyword: 'academy', categoryId: 'education' },
  { keyword: 'university', categoryId: 'education' },
  { keyword: 'tutorial', categoryId: 'education' },
  { keyword: 'docs', categoryId: 'ai_dev' },
  { keyword: 'developer', categoryId: 'ai_dev' },
  { keyword: 'api', categoryId: 'ai_dev' },
  { keyword: 'github', categoryId: 'ai_dev' },
  { keyword: 'coding', categoryId: 'ai_dev' },
  { keyword: 'workspace', categoryId: 'productivity' },
  { keyword: 'calendar', categoryId: 'productivity' },
  { keyword: 'stream', categoryId: 'video' },
  { keyword: 'watch', categoryId: 'video' },
  { keyword: 'music', categoryId: 'video' },
  { keyword: 'shop', categoryId: 'shopping' },
  { keyword: 'bank', categoryId: 'shopping' },
  { keyword: 'finance', categoryId: 'shopping' },
  { keyword: 'news', categoryId: 'news' },
  { keyword: 'wiki', categoryId: 'news' },
  { keyword: 'blog', categoryId: 'news' },
  { keyword: 'design', categoryId: 'design' },
  { keyword: 'palette', categoryId: 'design' },
  { keyword: 'game', categoryId: 'gaming' },
  { keyword: 'forum', categoryId: 'social' },
];

export function classifyOfflineInput(rawInput: string): {
  domain: string;
  category: CategoryDef;
  matchedBy: string;
} {
  let clean = rawInput.trim().toLowerCase();
  clean = clean.replace(/^https?:\/\//, '').replace(/^www\./, '');
  const domain = clean.split(/[/?#]/)[0] || 'github.com';

  // 1. Direct or parent domain lookup
  const parts = domain.split('.');
  for (let i = 0; i < parts.length; i++) {
    const candidate = parts.slice(i).join('.');
    if (BUILTIN_DOMAIN_MAP[candidate]) {
      const catId = BUILTIN_DOMAIN_MAP[candidate];
      return {
        domain,
        category: CATEGORIES.find((c) => c.id === catId) ?? CATEGORIES[10],
        matchedBy: `Offline domain dictionary (${candidate})`,
      };
    }
  }

  // 2. .edu / .ac.* heuristics
  if (domain.endsWith('.edu') || /\.edu\.[a-z]{2}$/.test(domain) || /\.ac\.[a-z]{2}$/.test(domain)) {
    return {
      domain,
      category: CATEGORIES.find((c) => c.id === 'education')!,
      matchedBy: 'Academic TLD rule (.edu / .ac.*)',
    };
  }

  // 3. .gov heuristics
  if (domain.endsWith('.gov') || /\.gov\.[a-z]{2}$/.test(domain)) {
    return {
      domain,
      category: CATEGORIES.find((c) => c.id === 'news')!,
      matchedBy: 'Public sector TLD rule (.gov)',
    };
  }

  // 4. Keyword heuristic
  for (const rule of KEYWORD_RULES) {
    if (clean.includes(rule.keyword)) {
      return {
        domain,
        category: CATEGORIES.find((c) => c.id === rule.categoryId) ?? CATEGORIES[10],
        matchedBy: `Local keyword heuristic ("${rule.keyword}")`,
      };
    }
  }

  return {
    domain,
    category: CATEGORIES[10],
    matchedBy: 'Default fallback (assignable with 1 click)',
  };
}

export const INITIAL_SAMPLE_SITES: SiteSample[] = [
  { domain: 'github.com', title: 'Screenly MV3 Repository · GitHub', categoryId: 'ai_dev', seconds: 3120, visits: 18 },
  { domain: 'youtube.com', title: 'Lo-Fi Deep Focus Stream · YouTube', categoryId: 'video', seconds: 2760, visits: 11 },
  { domain: 'chatgpt.com', title: 'Architecture Review · ChatGPT', categoryId: 'ai_dev', seconds: 2180, visits: 14 },
  { domain: 'figma.com', title: 'Bento Grid Design Tokens · Figma', categoryId: 'productivity', seconds: 1740, visits: 9 },
  { domain: 'discord.com', title: 'Open Source Maintainers · Discord', categoryId: 'communication', seconds: 1320, visits: 24 },
  { domain: 'news.ycombinator.com', title: 'Hacker News', categoryId: 'news', seconds: 1080, visits: 7 },
  { domain: 'notion.so', title: 'Weekly Sprint Notes · Notion', categoryId: 'productivity', seconds: 920, visits: 6 },
  { domain: 'leetcode.com', title: 'Daily Challenge · LeetCode', categoryId: 'education', seconds: 740, visits: 4 },
];

export const WEEKLY_DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Per-day base minutes split across main categories (Today = Sun scales dynamically with sample sites)
export const WEEKLY_HISTORY_DAYS: Array<{
  label: string;
  dateLabel: string;
  byCategory: Record<string, number>;
}> = [
  { label: 'Mon', dateLabel: 'Dec 7', byCategory: { ai_dev: 96, productivity: 62, video: 44, communication: 24, news: 18 } },
  { label: 'Tue', dateLabel: 'Dec 8', byCategory: { ai_dev: 112, productivity: 78, video: 72, communication: 30, social: 28, news: 19 } },
  { label: 'Wed', dateLabel: 'Dec 9', byCategory: { ai_dev: 88, productivity: 54, video: 38, communication: 22, education: 26 } },
  { label: 'Thu', dateLabel: 'Dec 10', byCategory: { ai_dev: 104, productivity: 66, video: 49, communication: 18, news: 21 } },
  { label: 'Fri', dateLabel: 'Dec 11', byCategory: { ai_dev: 92, productivity: 74, video: 52, social: 22, education: 18 } },
  { label: 'Sat', dateLabel: 'Dec 12', byCategory: { video: 86, ai_dev: 64, gaming: 42, social: 32, news: 24 } },
];

// Deterministic 7x24 hourly activity intensities (0..4 levels matching extension heatmap)
export const SAMPLE_HEATMAP: number[][] = [
  [0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 3, 2, 1, 3, 4, 3, 2, 2, 1, 1, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 1, 3, 4, 4, 3, 2, 3, 4, 4, 3, 4, 2, 1, 1, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 2, 2, 3, 3, 2, 2, 1, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 1, 3, 4, 3, 2, 1, 2, 4, 3, 3, 2, 2, 1, 1, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 3, 2, 3, 3, 2, 2, 2, 1, 2, 1, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 2, 1, 2, 3, 3, 2, 2, 3, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 0, 0],
];

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

export interface ScreenshotItem {
  id: string;
  title: string;
  caption: string;
  group: 'Dashboard' | 'Controls' | 'Responsive';
  src: string;
}

export const SCREENSHOTS: ScreenshotItem[] = [
  {
    id: 'dashboard',
    title: 'Live Bento Analytics',
    caption: 'Symmetrical 2x3 dashboard with live daily limits, category donut, and 24-hour heatmap.',
    group: 'Dashboard',
    src: './screenshots/01-live-bento-dashboard.png',
  },
  {
    id: 'popup-focus',
    title: 'Quick Popup & Focus Mode',
    caption: 'Compact 440px toolbar popup paired with Pomodoro blocking and calm mindful pauses.',
    group: 'Controls',
    src: './screenshots/02-toolbar-popup-and-focus.png',
  },
  {
    id: 'report-card',
    title: 'Shareable Report Card',
    caption: 'Black-only summary card with custom date ranges, domain masking, and offline PNG/PDF export.',
    group: 'Dashboard',
    src: './screenshots/03-shareable-report-card.png',
  },
];

export const PERMISSION_CARDS = [
  {
    perm: 'tabs',
    scope: 'Core',
    reason: 'Reads active tab host & media state locally to attribute browsing time.',
  },
  {
    perm: 'storage & unlimitedStorage',
    scope: 'Core',
    reason: 'Stores settings, rules, and daily history inside browser storage & IndexedDB.',
  },
  {
    perm: 'alarms & idle',
    scope: 'Core',
    reason: 'Drives lightweight heartbeats, Focus schedules, and idle/lock pausing.',
  },
  {
    perm: 'favicon (Chromium)',
    scope: 'Local Cache',
    reason: 'Renders browser-cached site icons without remote server calls.',
  },
  {
    perm: 'http://*/* content script',
    scope: 'Overlays Only',
    reason: 'Shows the calm Shadow DOM breathing pause or break toast when limits trigger.',
  },
  {
    perm: "CSP: connect-src 'none'",
    scope: 'Enforced',
    reason: 'Blocks outbound fetch, XHR, and WebSockets at the browser level.',
  },
];

export const FAQ_ITEMS = [
  {
    q: 'Does Screenly send any browsing data to a server?',
    a: 'No. Everything stays 100% on your computer inside your browser storage. No data is ever uploaded or shared.',
  },
  {
    q: 'Does it slow down my browser or drain battery?',
    a: 'No. Screenly only wakes up when you switch tabs or open windows, so it uses almost zero CPU and RAM.',
  },
  {
    q: 'Which browsers work with Screenly?',
    a: 'It works seamlessly on Chrome, Edge, Brave, Arc, Vivaldi, and Firefox.',
  },
  {
    q: 'How do Focus Mode and daily limits work?',
    a: 'When you reach a limit or turn on Focus Mode, Screenly shows a calm 5-second breathing screen to help you pause and stay on track.',
  },
  {
    q: 'Can I customize themes, colors, and dashboard cards?',
    a: 'Yes. In Settings -> Appearance, you can switch between Dark and Light mode, pick accent colors, and change the order of all 6 dashboard cards.',
  },
  {
    q: 'Does clearing my browser cache delete my tracking history?',
    a: 'No. Clearing normal browser cache or cookies will not remove your Screenly history. Your logs are only removed if you uninstall the extension or clear them inside Settings.',
  },
];
