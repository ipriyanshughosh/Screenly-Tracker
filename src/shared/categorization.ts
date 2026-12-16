import { BUILTIN_DOMAIN_CATEGORY_MAP, BUILTIN_KEYWORD_CATEGORY_RULES } from './constants';
import type { Category, DomainRule, TrackerSettings } from './types';

const INTERNAL_PROTOCOLS = new Set([
  'chrome:',
  'chrome-extension:',
  'moz-extension:',
  'edge:',
  'about:',
  'brave:',
  'opera:',
  'vivaldi:',
  'arc:',
  'view-source:',
  'devtools:',
  'data:',
  'blob:',
  'file:',
]);

export function compileSafeRegex(pattern: string): RegExp | null {
  const match = /^\/(.+)\/([a-z]*)$/i.exec(pattern.trim());
  if (!match) return null;
  try {
    // Strip stateful g/y flags so repeated tests stay deterministic
    const flags = match[2].replace(/[gy]/g, '');
    return new RegExp(match[1], flags || 'i');
  } catch {
    return null;
  }
}

export function normalizeDomainInput(input: string): string {
  let clean = input.trim().toLowerCase();
  if (!clean) return '';

  if (clean.includes('://')) {
    try {
      const parsed = new URL(clean);
      clean = parsed.hostname.toLowerCase();
    } catch {
      clean = clean.split('://')[1] ?? clean;
    }
  } else {
    clean = clean.split('/')[0] ?? clean;
  }

  clean = clean.split(':')[0] ?? clean;
  if (clean.startsWith('www.')) {
    clean = clean.slice(4);
  }
  return clean.replace(/\.$/, '');
}

/**
 * Normalizes a rule or ignore pattern while preserving:
 * - Regex literals (`/shorts|reels/i`)
 * - Subdomain wildcards (`*.corp.com`)
 * - Path-scoped rules (`youtube.com/shorts`, `reddit.com/r/programming`)
 * - Plain domains (`github.com`)
 */
export function normalizeRulePattern(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('/') && /^\/.+\/[a-z]*$/i.test(trimmed)) {
    return compileSafeRegex(trimmed) ? trimmed : '';
  }

  let lower = trimmed.toLowerCase();
  let hostPart = '';
  let pathPart = '';

  if (lower.includes('://')) {
    try {
      const parsed = new URL(lower);
      hostPart = parsed.hostname.toLowerCase();
      pathPart = parsed.pathname.toLowerCase();
    } catch {
      lower = lower.split('://')[1] ?? lower;
    }
  }

  if (!hostPart) {
    const slashIdx = lower.indexOf('/');
    const rawHost = slashIdx >= 0 ? lower.slice(0, slashIdx) : lower;
    pathPart = slashIdx >= 0 ? lower.slice(slashIdx) : '';
    hostPart = rawHost.split(':')[0] ?? '';
  }

  if (hostPart.startsWith('www.')) {
    hostPart = hostPart.slice(4);
  }
  hostPart = hostPart.replace(/\.$/, '');
  if (!hostPart) return '';

  const cleanPath = pathPart.split('?')[0].split('#')[0].replace(/\/+$/, '');
  if (!cleanPath || cleanPath === '/') {
    return hostPart;
  }
  return `${hostPart}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
}

export function extractUrlHostPath(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (INTERNAL_PROTOCOLS.has(parsed.protocol)) return null;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    let host = parsed.hostname.toLowerCase();
    if (!host) return null;
    if (host.startsWith('www.')) host = host.slice(4);
    const cleanPath = parsed.pathname.toLowerCase().replace(/\/+$/, '');
    return cleanPath && cleanPath !== '/' ? `${host}${cleanPath}` : host;
  } catch {
    return null;
  }
}

export function extractRootDomain(target: string): string {
  const withoutWildcard = target.startsWith('*.') ? target.slice(2) : target;
  return (withoutWildcard.split('/')[0] ?? withoutWildcard).toLowerCase();
}

function matchesWildcardHost(host: string, wildcardPattern: string): boolean {
  const base = wildcardPattern.slice(2); // after "*."
  return Boolean(base) && (host === base || host.endsWith(`.${base}`));
}

function matchesRulePattern(
  target: string,
  pattern: string,
  haystack?: string | null,
): boolean {
  if (!pattern) return false;

  if (pattern.startsWith('/') && /^\/.+\/[a-z]*$/i.test(pattern)) {
    const re = compileSafeRegex(pattern);
    if (!re) return false;
    return re.test(`${target} ${haystack ?? ''}`);
  }

  const targetHost = extractRootDomain(target);
  const slashIdx = pattern.indexOf('/');

  if (slashIdx >= 0) {
    const patHost = pattern.slice(0, slashIdx);
    const patPath = pattern.slice(slashIdx);
    const hostOk = patHost.startsWith('*.')
      ? matchesWildcardHost(targetHost, patHost)
      : targetHost === patHost || targetHost.endsWith(`.${patHost}`);
    if (!hostOk) return false;

    const targetSlash = target.indexOf('/');
    const targetPath = targetSlash >= 0 ? target.slice(targetSlash) : '';
    return targetPath === patPath || targetPath.startsWith(`${patPath}/`);
  }

  if (pattern.startsWith('*.')) {
    return matchesWildcardHost(targetHost, pattern);
  }

  return targetHost === pattern || targetHost.endsWith(`.${pattern}`);
}

/**
 * Resolves the tracking bucket key for a URL. Defaults to normalized root domain,
 * unless an explicit path rule (e.g. `youtube.com/shorts`) matches the URL.
 */
export function resolveTrackableTarget(
  rawUrl: string | undefined | null,
  settings: TrackerSettings,
): { domainKey: string; rootDomain: string; urlTarget: string } | null {
  const rootDomain = extractTrackableDomain(rawUrl);
  const urlTarget = extractUrlHostPath(rawUrl);
  if (!rootDomain || !urlTarget) return null;

  const pathRules = Object.keys(settings.domainRules ?? {})
    .filter((k) => k.includes('/') && !k.startsWith('/'))
    .sort((a, b) => b.length - a.length);

  for (const ruleKey of pathRules) {
    if (matchesRulePattern(urlTarget, ruleKey, rawUrl)) {
      return { domainKey: ruleKey, rootDomain, urlTarget };
    }
  }

  return { domainKey: rootDomain, rootDomain, urlTarget };
}

/**
 * Cleans leading unread counters like "(3) " or "[12] " from tab titles.
 */
export function cleanPageTitle(rawTitle: string | null | undefined, fallbackDomain: string): string {
  if (!rawTitle) return fallbackDomain;
  const cleaned = rawTitle
    .replace(/^\s*(?:\(\d+\)|\[\d+\])\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallbackDomain;
}

export function makeTitleEntryKey(domain: string, cleanTitle: string): string {
  return `${domain}::${cleanTitle}`;
}

/**
 * Extracts a normalized domain for trackable HTTP/HTTPS pages.
 * Returns null for browser-internal pages, extension views, or malformed URLs.
 */
export function extractTrackableDomain(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (INTERNAL_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname) return null;
    return hostname.startsWith('www.') ? hostname.slice(4) : hostname;
  } catch {
    return null;
  }
}

export function isDomainIgnored(
  domainOrTarget: string,
  ignoreDomains: string[],
  rawUrl?: string | null,
): boolean {
  const urlTarget = extractUrlHostPath(rawUrl) ?? normalizeRulePattern(domainOrTarget);
  if (!urlTarget) return true;

  for (const entry of ignoreDomains) {
    const pattern = normalizeRulePattern(entry);
    if (!pattern) continue;
    if (
      matchesRulePattern(urlTarget, pattern, rawUrl ?? domainOrTarget) ||
      matchesRulePattern(domainOrTarget, pattern, rawUrl)
    ) {
      return true;
    }
  }
  return false;
}

function lookupSuffixMatch<T>(domain: string, map: Record<string, T>): T | undefined {
  const host = extractRootDomain(domain);
  const parts = host.split('.');
  for (let i = 0; i < parts.length; i++) {
    const candidate = parts.slice(i).join('.');
    if (candidate in map) {
      return map[candidate];
    }
  }
  return undefined;
}

export function findMatchingDomainRule(
  domainOrTarget: string,
  rules: Record<string, DomainRule>,
  titleOrUrl?: string | null,
): DomainRule | undefined {
  const norm = normalizeRulePattern(domainOrTarget);
  if (!norm) return undefined;

  if (norm in rules) {
    return rules[norm];
  }

  const urlTarget = extractUrlHostPath(titleOrUrl) ?? norm;
  if (urlTarget in rules) {
    return rules[urlTarget];
  }

  // Path & wildcard rules ordered from longest (most specific) to shortest
  const patternKeys = Object.keys(rules)
    .filter((k) => k.includes('/') || k.startsWith('*.'))
    .sort((a, b) => b.length - a.length);

  for (const key of patternKeys) {
    if (key.startsWith('/')) {
      if (matchesRulePattern(urlTarget, key, titleOrUrl)) {
        return rules[key];
      }
      continue;
    }
    if (matchesRulePattern(urlTarget, key, titleOrUrl) || matchesRulePattern(norm, key, titleOrUrl)) {
      return rules[key];
    }
  }

  return lookupSuffixMatch(norm, rules);
}

export function resolveDomainCategoryId(
  domain: string,
  settings: TrackerSettings,
  titleOrUrl?: string | null,
): string {
  const norm = normalizeRulePattern(domain);
  if (!norm) return 'other';
  const rootDomain = extractRootDomain(norm);

  const validCategoryIds = new Set(settings.categories.map((c) => c.id));

  // 1. User-configured explicit domain/path/wildcard/regex rules
  const userRule = findMatchingDomainRule(norm, settings.domainRules, titleOrUrl);
  if (userRule && validCategoryIds.has(userRule.categoryId)) {
    return userRule.categoryId;
  }

  // 2. User-configured keyword / regex rules (always override built-in defaults)
  const haystackRaw = `${norm} ${titleOrUrl ?? ''}`;
  const haystack = haystackRaw.toLowerCase();
  for (const kr of settings.keywordRules ?? []) {
    const kw = kr.keyword.trim();
    if (!kw || !validCategoryIds.has(kr.categoryId)) continue;
    if (kw.startsWith('/') && /^\/.+\/[a-z]*$/i.test(kw)) {
      const re = compileSafeRegex(kw);
      if (re && re.test(haystackRaw)) return kr.categoryId;
    } else if (haystack.includes(kw.toLowerCase())) {
      return kr.categoryId;
    }
  }

  // 3. Built-in offline auto-categorization domain dictionary
  const builtinCat = lookupSuffixMatch(rootDomain, BUILTIN_DOMAIN_CATEGORY_MAP);
  if (builtinCat && validCategoryIds.has(builtinCat)) {
    return builtinCat;
  }

  // 4. Academic & Government TLD heuristics
  if (
    (/\.(edu|ac\.[a-z]{2}|edu\.[a-z]{2})$/i.test(rootDomain) || rootDomain.endsWith('.edu')) &&
    validCategoryIds.has('education')
  ) {
    return 'education';
  }
  if (/\.(gov|gov\.[a-z]{2}|nic\.in)$/i.test(rootDomain) && validCategoryIds.has('news')) {
    return 'news';
  }

  // 5. Built-in keyword heuristics
  for (const rule of BUILTIN_KEYWORD_CATEGORY_RULES) {
    if (haystack.includes(rule.keyword) && validCategoryIds.has(rule.categoryId)) {
      return rule.categoryId;
    }
  }

  return validCategoryIds.has('other') ? 'other' : (settings.categories[0]?.id ?? 'other');
}

export function resolveDomainCategory(
  domain: string,
  settings: TrackerSettings,
  titleOrUrl?: string | null,
): Category {
  const catId = resolveDomainCategoryId(domain, settings, titleOrUrl);
  return (
    settings.categories.find((c) => c.id === catId) ?? {
      id: 'other',
      name: 'Other',
      color: '#71717A',
    }
  );
}

export function resolveSiteDailyLimit(
  domain: string,
  settings: TrackerSettings,
  rawUrl?: string | null,
): number | null {
  const userRule = findMatchingDomainRule(domain, settings.domainRules, rawUrl);
  if (userRule?.dailyLimitSeconds && userRule.dailyLimitSeconds > 0) {
    return userRule.dailyLimitSeconds;
  }
  return null;
}
