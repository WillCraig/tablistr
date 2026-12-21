import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_FORMAT,
  FORMATS,
  copiedButtonLabel,
  copyButtonLabel,
  formatTabs,
  getTabUrl,
  normalizeTabs,
  tabBadge,
} from '../extension/popup/formatters.js';

const sampleTabs = [
  { index: 1, title: 'Apple Developer Documentation', url: 'https://developer.apple.com/documentation/' },
  { index: 0, title: 'GitHub', url: 'https://github.com/WillCraig/tablistr' },
  { index: 2, title: 'Hacker News', url: 'https://news.ycombinator.com/' },
];

test('normalizeTabs sorts by Safari tab index without mutating input', () => {
  const raw = [
    { index: 2, title: 'Third', url: 'https://third.example/' },
    { index: 0, title: 'First', url: 'https://first.example/' },
    { index: 1, title: 'Second', url: 'https://second.example/' },
  ];
  const snapshot = structuredClone(raw);

  const normalized = normalizeTabs(raw);

  assert.deepEqual(normalized.map((tab) => tab.title), ['First', 'Second', 'Third']);
  assert.deepEqual(raw, snapshot);
});

test('normalizeTabs keeps original order when tab indexes are missing and breaks ties stably', () => {
  const normalized = normalizeTabs([
    { title: 'No index A', url: 'https://a.example/' },
    { index: 1, title: 'Tie first', url: 'https://tie1.example/' },
    { index: 1, title: 'Tie second', url: 'https://tie2.example/' },
    { title: 'No index B', url: 'https://b.example/' },
  ]);

  assert.deepEqual(
    normalized.map((tab) => tab.title),
    ['No index A', 'Tie first', 'Tie second', 'No index B'],
  );
  assert.deepEqual(normalized.map((tab) => tab.index), [0, 1, 1, 3]);
});

test('normalizeTabs cleans titles, falls back to pendingUrl, and survives missing tabs', () => {
  const normalized = normalizeTabs([
    { index: 0, title: '  Tab\n  title  ', pendingUrl: ' https://pending.example/path ' },
    { index: 1, title: '   ', pendingUrl: '   ' },
    null,
  ]);

  assert.deepEqual(normalized, [
    { index: 0, title: 'Tab title', url: 'https://pending.example/path' },
    { index: 1, title: 'Untitled tab', url: '' },
    { index: 2, title: 'Untitled tab', url: '' },
  ]);
});

test('normalizeTabs returns an empty list for non-array input', () => {
  assert.deepEqual(normalizeTabs(undefined), []);
  assert.deepEqual(normalizeTabs(null), []);
  assert.deepEqual(normalizeTabs({}), []);
});

test('getTabUrl prefers url over pendingUrl', () => {
  assert.equal(getTabUrl({ url: 'https://one.example/', pendingUrl: 'https://two.example/' }), 'https://one.example/');
  assert.equal(getTabUrl({ url: '  ', pendingUrl: 'https://two.example/' }), 'https://two.example/');
  assert.equal(getTabUrl({}), '');
  assert.equal(getTabUrl(null), '');
});

test('formatTabs defaults to one URL per line in tab order', () => {
  assert.equal(DEFAULT_FORMAT, 'urls');
  assert.equal(
    formatTabs(sampleTabs),
    [
      'https://github.com/WillCraig/tablistr',
      'https://developer.apple.com/documentation/',
      'https://news.ycombinator.com/',
    ].join('\n'),
  );
  assert.equal(formatTabs(sampleTabs, 'urls'), formatTabs(sampleTabs));
});

test('formatTabs keeps every tab, including duplicates, with ten tabs producing ten lines', () => {
  const tenTabs = Array.from({ length: 10 }, (_, index) => ({
    index: 9 - index,
    title: `Tab ${index + 1}`,
    url: index === 4 ? 'https://example.com/1' : `https://example.com/${index + 1}`,
  }));

  const output = formatTabs(tenTabs, 'urls');
  assert.equal(output.split('\n').length, 10);
  assert.equal(new Set(output.split('\n')).size, 9);
  assert.equal(output.split('\n')[0], 'https://example.com/10');
  assert.equal(output.split('\n')[9], 'https://example.com/1');
});

test('formatTabs titled format joins title and URL with an em dash', () => {
  assert.equal(
    formatTabs(sampleTabs, 'titled'),
    [
      'GitHub — https://github.com/WillCraig/tablistr',
      'Apple Developer Documentation — https://developer.apple.com/documentation/',
      'Hacker News — https://news.ycombinator.com/',
    ].join('\n'),
  );
});

test('formatTabs titled format avoids duplicating a URL used as the title and handles missing URLs', () => {
  const tabs = [
    { index: 0, title: 'https://plain.example/', url: 'https://plain.example/' },
    { index: 1, title: 'No URL tab', url: '' },
    { index: 2, title: '', url: 'https://untitled.example/' },
  ];

  assert.equal(
    formatTabs(tabs, 'titled'),
    [
      'https://plain.example/',
      'No URL tab',
      'https://untitled.example/',
    ].join('\n'),
  );
});

test('formatTabs markdown format creates one list item per tab and escapes syntax characters', () => {
  const tabs = [
    { index: 0, title: '[Draft] Notes \\ 2026', url: 'https://example.com/a_(b)?x=1 2' },
    { index: 1, title: 'Docs <v2>', url: 'https://example.com/docs' },
    { index: 2, title: 'Title only', url: '' },
  ];

  assert.equal(
    formatTabs(tabs, 'markdown'),
    [
      '- [\\[Draft\\] Notes \\\\ 2026](https://example.com/a_%28b%29?x=1%202)',
      '- [Docs <v2>](https://example.com/docs)',
      '- Title only',
    ].join('\n'),
  );
});

test('formatTabs falls back to URLs for an unknown format and returns an empty string with no tabs', () => {
  assert.equal(formatTabs(sampleTabs, 'not-a-format'), formatTabs(sampleTabs, 'urls'));
  assert.equal(formatTabs([], 'urls'), '');
  assert.equal(formatTabs([], 'markdown'), '');
  assert.equal(formatTabs(undefined, 'titled'), '');
});

test('formatTabs accepts already-normalized tabs without changing meaning', () => {
  const normalized = normalizeTabs(sampleTabs);
  assert.equal(formatTabs(normalized, 'urls'), formatTabs(sampleTabs, 'urls'));
  assert.equal(formatTabs(normalized, 'titled'), formatTabs(sampleTabs, 'titled'));
  assert.equal(formatTabs(normalized, 'markdown'), formatTabs(sampleTabs, 'markdown'));
});

test('copy button labels are singular or plural and match the selected format', () => {
  assert.equal(copyButtonLabel(1, 'urls'), 'Copy 1 URL');
  assert.equal(copyButtonLabel(10, 'urls'), 'Copy 10 URLs');
  assert.equal(copyButtonLabel(1, 'titled'), 'Copy 1 tab');
  assert.equal(copyButtonLabel(10, 'markdown'), 'Copy 10 tabs');

  assert.equal(copiedButtonLabel(1, 'urls'), 'Copied 1 URL');
  assert.equal(copiedButtonLabel(10, 'urls'), 'Copied 10 URLs');
  assert.equal(copiedButtonLabel(1, 'titled'), 'Copied 1 tab');
  assert.equal(copiedButtonLabel(10, 'markdown'), 'Copied 10 tabs');
});

test('FORMATS lists the three supported formats', () => {
  assert.deepEqual(FORMATS, ['urls', 'titled', 'markdown']);
});

test('tabBadge derives a stable letter and hue from the hostname of web URLs', () => {
  const github = tabBadge('https://www.github.com/WillCraig/tablistr');
  const githubRoot = tabBadge('https://github.com/');
  const other = tabBadge('https://news.ycombinator.com/');

  assert.equal(github.letter, 'G');
  assert.equal(github.hue, githubRoot.hue);
  assert.ok(Number.isInteger(github.hue) && github.hue >= 0 && github.hue < 360);
  assert.equal(other.letter, 'N');
  assert.ok(Number.isInteger(other.hue) && other.hue >= 0 && other.hue < 360);
});

test('tabBadge handles non-web, invalid, and missing URLs without throwing', () => {
  assert.equal(tabBadge('about:blank').letter, 'A');
  assert.equal(tabBadge('file:///Users/me/My%20File.pdf').letter, 'F');
  assert.equal(tabBadge('').letter, '?');
  assert.equal(tabBadge(undefined).letter, '?');
  assert.ok(tabBadge('').hue >= 0 && tabBadge('').hue < 360);
});
