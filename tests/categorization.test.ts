import { describe, expect, it } from 'vitest';
import {
  cleanPageTitle,
  extractTrackableDomain,
  isDomainIgnored,
  normalizeDomainInput,
  normalizeRulePattern,
  resolveDomainCategory,
  resolveSiteDailyLimit,
  resolveTrackableTarget,
} from '../src/shared/categorization';
import { DEFAULT_SETTINGS } from '../src/shared/constants';
import type { TrackerSettings } from '../src/shared/types';

describe('categorization & domain normalization', () => {
  it('extracts trackable domains and filters internal protocols', () => {
    expect(extractTrackableDomain('https://www.github.com/org/repo')).toBe('github.com');
    expect(extractTrackableDomain('http://app.notion.so/page')).toBe('app.notion.so');
    expect(extractTrackableDomain('chrome://extensions')).toBeNull();
    expect(extractTrackableDomain('about:debugging')).toBeNull();
    expect(extractTrackableDomain('moz-extension://abc/dashboard.html')).toBeNull();
    expect(extractTrackableDomain('file:///C:/index.html')).toBeNull();
  });

  it('matches 11 built-in categories, subdomains, user rules, and keyword rules', () => {
    expect(resolveDomainCategory('gist.github.com', DEFAULT_SETTINGS).id).toBe('ai_dev');
    expect(resolveDomainCategory('chatgpt.com', DEFAULT_SETTINGS).id).toBe('ai_dev');
    expect(resolveDomainCategory('notion.so', DEFAULT_SETTINGS).id).toBe('productivity');
    expect(resolveDomainCategory('music.youtube.com', DEFAULT_SETTINGS).id).toBe('video');
    expect(resolveDomainCategory('mail.google.com', DEFAULT_SETTINGS).id).toBe('communication');
    expect(resolveDomainCategory('leetcode.com', DEFAULT_SETTINGS).id).toBe('education');
    expect(resolveDomainCategory('chess.com', DEFAULT_SETTINGS).id).toBe('gaming');
    expect(resolveDomainCategory('dribbble.com', DEFAULT_SETTINGS).id).toBe('design');
    expect(resolveDomainCategory('zerodha.com', DEFAULT_SETTINGS).id).toBe('shopping');
    expect(resolveDomainCategory('mit.edu', DEFAULT_SETTINGS).id).toBe('education');
    expect(resolveDomainCategory('india.gov.in', DEFAULT_SETTINGS).id).toBe('news');
    expect(resolveDomainCategory('deepseek.com', DEFAULT_SETTINGS).id).toBe('ai_dev');
    expect(resolveDomainCategory('hotstar.com', DEFAULT_SETTINGS).id).toBe('video');

    // Built-in keyword matching on title/domain
    expect(
      resolveDomainCategory('example.org', DEFAULT_SETTINGS, 'React Hooks Tutorial').id,
    ).toBe('education');

    const customSettings: TrackerSettings = {
      ...DEFAULT_SETTINGS,
      domainRules: {
        'youtube.com': {
          domain: 'youtube.com',
          categoryId: 'productivity',
          updatedAt: 1,
        },
      },
      keywordRules: [
        { id: 'k1', keyword: 'sprint planning', categoryId: 'productivity' },
      ],
    };
    expect(resolveDomainCategory('youtube.com', customSettings).id).toBe('productivity');
    expect(resolveDomainCategory('m.youtube.com', customSettings).id).toBe('productivity');
    expect(
      resolveDomainCategory('custom-internal.org', customSettings, 'Q4 Sprint Planning').id,
    ).toBe('productivity');
  });

  it('cleans unread counters from page titles and ignores whitelisted domains cleanly', () => {
    expect(cleanPageTitle('(4) Inbox - Gmail', 'mail.google.com')).toBe('Inbox - Gmail');
    expect(cleanPageTitle('[12] Notifications', 'github.com')).toBe('Notifications');
    expect(cleanPageTitle('   ', 'github.com')).toBe('github.com');

    expect(normalizeDomainInput('https://www.LocalHost:3000/test')).toBe('localhost');
    expect(isDomainIgnored('localhost', DEFAULT_SETTINGS.ignoreDomains)).toBe(true);
    expect(isDomainIgnored('api.localhost', DEFAULT_SETTINGS.ignoreDomains)).toBe(true);
    expect(isDomainIgnored('127.0.0.1', DEFAULT_SETTINGS.ignoreDomains)).toBe(true);
    expect(isDomainIgnored('github.com', DEFAULT_SETTINGS.ignoreDomains)).toBe(false);
  });

  it('supports path-scoped rules, wildcards, and regex patterns for tracking, categories, and ignore rules', () => {
    const patternSettings: TrackerSettings = {
      ...DEFAULT_SETTINGS,
      ignoreDomains: [...DEFAULT_SETTINGS.ignoreDomains, '*.internal.corp', '/staging-/i'],
      domainRules: {
        'youtube.com/shorts': {
          domain: 'youtube.com/shorts',
          categoryId: 'social',
          dailyLimitSeconds: 600,
          updatedAt: 1,
        },
        '*.internal.io': {
          domain: '*.internal.io',
          categoryId: 'productivity',
          updatedAt: 1,
        },
      },
      keywordRules: [
        { id: 'rx1', keyword: '/design\\s+review/i', categoryId: 'design' },
      ],
    };

    expect(normalizeRulePattern('https://www.youtube.com/shorts/abc123?t=5')).toBe(
      'youtube.com/shorts/abc123',
    );
    expect(normalizeRulePattern('  /Shorts|Reels/i  ')).toBe('/Shorts|Reels/i');

    // Path rule splits YouTube Shorts into its own trackable bucket while keeping regular videos under youtube.com
    expect(resolveTrackableTarget('https://www.youtube.com/shorts/xyz', patternSettings)?.domainKey).toBe(
      'youtube.com/shorts',
    );
    expect(resolveTrackableTarget('https://www.youtube.com/watch?v=123', patternSettings)?.domainKey).toBe(
      'youtube.com',
    );
    expect(resolveDomainCategory('youtube.com/shorts', patternSettings).id).toBe('social');
    expect(resolveDomainCategory('youtube.com', patternSettings).id).toBe('video');
    expect(resolveSiteDailyLimit('youtube.com/shorts', patternSettings)).toBe(600);
    expect(resolveSiteDailyLimit('youtube.com', patternSettings)).toBeNull();

    // Wildcard domain & regex keyword matching
    expect(resolveDomainCategory('wiki.internal.io', patternSettings).id).toBe('productivity');
    expect(
      resolveDomainCategory('custom-app.org', patternSettings, 'Q1 Design Review Deck').id,
    ).toBe('design');

    // Wildcard & regex ignore patterns
    expect(isDomainIgnored('hr.internal.corp', patternSettings.ignoreDomains)).toBe(true);
    expect(isDomainIgnored('staging-web.myapp.com', patternSettings.ignoreDomains)).toBe(true);
    expect(isDomainIgnored('myapp.com', patternSettings.ignoreDomains)).toBe(false);
  });
});
