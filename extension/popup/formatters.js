export const FORMATS = Object.freeze(['urls', 'titled', 'markdown']);
export const DEFAULT_FORMAT = 'urls';

function cleanText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function escapeMarkdownText(value) {
  return value.replace(/([\\[\]])/g, '\\$1');
}

function escapeMarkdownDestination(value) {
  return value.replace(/[\s()<>]/g, (character) => {
    if (character === '(') return '%28';
    if (character === ')') return '%29';
    if (character === '<') return '%3C';
    if (character === '>') return '%3E';
    return '%20';
  });
}

export function getTabUrl(tab) {
  return cleanText(tab?.url) || cleanText(tab?.pendingUrl);
}

/**
 * Turns raw browser tab objects into ordered, plain data safe to render and copy.
 * Tabs are sorted by their Safari tab index; the input array is never mutated.
 */
export function normalizeTabs(tabs) {
  if (!Array.isArray(tabs)) return [];

  return tabs
    .map((tab, position) => ({ tab, position }))
    .sort((a, b) => {
      const aIndex = Number.isFinite(a.tab?.index) ? a.tab.index : a.position;
      const bIndex = Number.isFinite(b.tab?.index) ? b.tab.index : b.position;
      return aIndex - bIndex || a.position - b.position;
    })
    .map(({ tab, position }) => {
      const url = getTabUrl(tab);
      return {
        index: Number.isFinite(tab?.index) ? tab.index : position,
        title: cleanText(tab?.title) || url || 'Untitled tab',
        url,
      };
    });
}

function formatTab(tab, format) {
  if (format === 'markdown') {
    if (!tab.url) return `- ${escapeMarkdownText(tab.title)}`;
    return `- [${escapeMarkdownText(tab.title)}](${escapeMarkdownDestination(tab.url)})`;
  }

  if (format === 'titled') {
    if (tab.url && tab.title && tab.title !== tab.url) return `${tab.title} — ${tab.url}`;
    return tab.url || tab.title;
  }

  return tab.url || tab.title;
}

/**
 * Formats tabs as newline-separated text.
 * formats: "urls" | "titled" | "markdown"
 */
export function formatTabs(tabs, format = DEFAULT_FORMAT) {
  const selectedFormat = FORMATS.includes(format) ? format : DEFAULT_FORMAT;
  return normalizeTabs(tabs)
    .map((tab) => formatTab(tab, selectedFormat))
    .filter(Boolean)
    .join('\n');
}

export function copyButtonLabel(count, format = DEFAULT_FORMAT) {
  if (format === 'urls') return `Copy ${count} ${count === 1 ? 'URL' : 'URLs'}`;
  return `Copy ${count} ${count === 1 ? 'tab' : 'tabs'}`;
}

export function copiedButtonLabel(count, format = DEFAULT_FORMAT) {
  if (format === 'urls') return `Copied ${count} ${count === 1 ? 'URL' : 'URLs'}`;
  return `Copied ${count} ${count === 1 ? 'tab' : 'tabs'}`;
}

/**
 * Picks a stable monogram and hue for a tab's local fallback favicon.
 * No network requests are made for favicons.
 */
export function tabBadge(url) {
  const rawUrl = cleanText(url);
  let source = '';

  try {
    const parsed = new URL(rawUrl);
    const isWeb = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    source = isWeb ? parsed.hostname.replace(/^www\./i, '') : parsed.protocol.replace(/:$/, '');
  } catch {
    source = rawUrl;
  }

  source = source || rawUrl || '?';
  const letter = (source.match(/[a-z0-9]/i)?.[0] ?? '?').toUpperCase();
  let hash = 0;
  for (const character of source.toLowerCase()) {
    hash = (hash * 31 + character.codePointAt(0)) >>> 0;
  }

  return { letter, hue: hash % 360 };
}
