import {
  DEFAULT_FORMAT,
  FORMATS,
  copiedButtonLabel,
  copyButtonLabel,
  formatTabs,
  normalizeTabs,
  tabBadge,
} from './formatters.js';

const STORAGE_KEY = 'tablistr.format';
const COPY_RESET_MS = 1800;
const ANNOUNCE_DELAY_MS = 30;

const api = globalThis.browser ?? globalThis.chrome;

const BROWSER_LABELS = Object.freeze({
  chrome: 'Chrome',
  edge: 'Edge',
  firefox: 'Firefox',
  safari: 'Safari',
});

// Only used to name the right settings screen in error messages, so the
// checks favor the definitive user-agent tokens; getBrowserInfo is just a
// fallback for unrecognized agents.
function detectBrowserKind() {
  const userAgent = globalThis.navigator?.userAgent ?? '';
  if (/Firefox\//.test(userAgent)) return 'firefox';
  if (/Edg\//.test(userAgent)) return 'edge';
  if (/Chrome\//.test(userAgent)) return 'chrome';
  if (/Safari\//.test(userAgent)) return 'safari';
  return globalThis.browser?.runtime?.getBrowserInfo ? 'firefox' : 'safari';
}

const browserKind = detectBrowserKind();
const browserLabel = BROWSER_LABELS[browserKind];

function extensionSettingsHint() {
  return browserKind === 'safari' ? 'Safari Settings' : `${browserLabel} extension settings`;
}

const els = {
  app: document.getElementById('app'),
  tabCount: document.getElementById('tab-count'),
  formatPicker: document.getElementById('format-picker'),
  formatInputs: [...document.querySelectorAll('input[name="format"]')],
  loading: document.getElementById('loading-state'),
  message: document.getElementById('message-state'),
  messageTitle: document.getElementById('message-title'),
  messageBody: document.getElementById('message-body'),
  retryButton: document.getElementById('retry-button'),
  tabPanel: document.getElementById('tab-panel'),
  tabList: document.getElementById('tab-list'),
  footer: document.getElementById('footer'),
  copyAll: document.getElementById('copy-all'),
  copyAllIcon: document.getElementById('copy-all-icon'),
  copyAllLabel: document.getElementById('copy-all-label'),
  liveRegion: document.getElementById('live-region'),
  iconTemplates: {
    copy: document.getElementById('icon-copy-template'),
    check: document.getElementById('icon-check-template'),
  },
};

let tabs = [];
let selectedFormat = loadSavedFormat();
let loadRequestId = 0;
let copyAllResetTimer = null;
let announceTimer = null;
const rowResetTimers = new WeakMap();

function loadSavedFormat() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return FORMATS.includes(saved) ? saved : DEFAULT_FORMAT;
  } catch {
    return DEFAULT_FORMAT;
  }
}

function saveSelectedFormat() {
  try {
    window.localStorage.setItem(STORAGE_KEY, selectedFormat);
  } catch {
    // Remembering the format is a convenience; copying still works without storage.
  }
}

function createIcon(name) {
  return els.iconTemplates[name].content.firstElementChild.cloneNode(true);
}

function announce(message) {
  window.clearTimeout(announceTimer);
  els.liveRegion.textContent = '';
  announceTimer = window.setTimeout(() => {
    els.liveRegion.textContent = message;
  }, ANNOUNCE_DELAY_MS);
}

function countLabel(count) {
  return `${count} ${count === 1 ? 'tab' : 'tabs'}`;
}

function resetCopyAllButton() {
  window.clearTimeout(copyAllResetTimer);
  copyAllResetTimer = null;
  els.copyAll.classList.remove('copied', 'error');
  els.copyAll.disabled = tabs.length === 0;
  els.copyAllLabel.textContent = copyButtonLabel(tabs.length, selectedFormat);
}

function showLoading() {
  window.clearTimeout(copyAllResetTimer);
  copyAllResetTimer = null;
  els.copyAll.classList.remove('copied', 'error');
  els.app.setAttribute('aria-busy', 'true');
  els.loading.hidden = false;
  els.message.hidden = true;
  els.tabPanel.hidden = true;
  els.footer.hidden = true;
  els.formatPicker.hidden = true;
  els.tabCount.hidden = true;
  els.tabList.replaceChildren();
}

function renderMessage(kind, title, body) {
  window.clearTimeout(copyAllResetTimer);
  copyAllResetTimer = null;
  els.app.setAttribute('aria-busy', 'false');
  els.loading.hidden = true;
  els.message.hidden = false;
  els.message.dataset.kind = kind;
  els.messageTitle.textContent = title;
  els.messageBody.textContent = body;
  els.retryButton.hidden = kind !== 'error';
  els.tabPanel.hidden = true;
  els.footer.hidden = true;
  els.formatPicker.hidden = true;
  els.tabCount.hidden = true;
  announce(`${title}. ${body}`);
}

function renderTabs() {
  if (tabs.length === 0) {
    renderMessage('empty', 'No tabs in this window', 'Open a few tabs, then reopen TabListr.');
    return;
  }

  els.app.setAttribute('aria-busy', 'false');
  els.loading.hidden = true;
  els.message.hidden = true;
  els.tabCount.hidden = false;
  els.tabCount.textContent = countLabel(tabs.length);
  els.formatPicker.hidden = false;
  els.tabPanel.hidden = false;
  els.footer.hidden = false;
  renderTabList();
  resetCopyAllButton();
}

function renderTabList() {
  const fragment = document.createDocumentFragment();

  tabs.forEach((tab, position) => {
    const badgeInfo = tabBadge(tab.url);

    const row = document.createElement('li');
    row.className = 'tab-row';

    const badge = document.createElement('span');
    badge.className = 'site-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = badgeInfo.letter;
    badge.style.setProperty('--badge-hue', String(badgeInfo.hue));

    const copy = document.createElement('div');
    copy.className = 'tab-copy';

    const title = document.createElement('span');
    title.className = 'tab-title';
    title.textContent = tab.title;
    title.title = tab.title;

    const url = document.createElement('span');
    url.className = 'tab-url';
    url.textContent = tab.url || 'No URL available';
    url.title = tab.url;

    copy.append(title, url);

    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.className = 'copy-one';
    copyButton.dataset.index = String(position);
    copyButton.title = 'Copy URL';
    copyButton.setAttribute('aria-label', `Copy URL for ${tab.title}`);
    copyButton.append(createIcon('copy'), createIcon('check'));

    row.append(badge, copy, copyButton);
    fragment.appendChild(row);
  });

  els.tabList.replaceChildren(fragment);
}

function describeQueryError(error) {
  const detail = error instanceof Error ? error.message : String(error ?? '');
  if (/permission|not allowed|denied|access/i.test(detail)) {
    return `Allow TabListr to read tabs in ${extensionSettingsHint()}, then try again.`;
  }
  return `Make sure TabListr is enabled in ${extensionSettingsHint()}, then try again.`;
}

async function queryCurrentWindowTabs() {
  if (!api?.tabs || typeof api.tabs.query !== 'function') {
    throw new Error(`Tab access is unavailable. Enable TabListr in ${extensionSettingsHint()}.`);
  }

  const result = await api.tabs.query({ currentWindow: true });
  if (!Array.isArray(result)) {
    throw new Error(`${browserLabel} returned an unexpected tab list.`);
  }
  return result;
}

async function loadTabs() {
  const requestId = ++loadRequestId;
  showLoading();

  try {
    const rawTabs = await queryCurrentWindowTabs();
    if (requestId !== loadRequestId) return;
    tabs = normalizeTabs(rawTabs);
    renderTabs();
  } catch (error) {
    if (requestId !== loadRequestId) return;
    console.error('TabListr could not read tabs:', error);
    tabs = [];
    renderMessage('error', 'Couldn’t read your tabs', describeQueryError(error));
  }
}

async function copyToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      console.warn('TabListr: Clipboard API failed, trying the legacy copy path.', error);
    }
  }

  let textarea;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch (error) {
    console.warn('TabListr: Could not copy to the clipboard.', error);
    return false;
  } finally {
    textarea?.remove();
  }
}

function setRowButtonState(button, tab, state) {
  const existingTimer = rowResetTimers.get(button);
  if (existingTimer) window.clearTimeout(existingTimer);

  button.classList.toggle('copied', state === 'copied');
  button.classList.toggle('error', state === 'error');

  if (state === 'copied') {
    button.title = 'Copied';
    button.setAttribute('aria-label', `Copied URL for ${tab.title}`);
  } else if (state === 'error') {
    button.title = 'Couldn’t copy';
    button.setAttribute('aria-label', `Couldn’t copy URL for ${tab.title}`);
  } else {
    button.title = 'Copy URL';
    button.setAttribute('aria-label', `Copy URL for ${tab.title}`);
    return;
  }

  const timer = window.setTimeout(() => {
    rowResetTimers.delete(button);
    setRowButtonState(button, tab, 'idle');
  }, COPY_RESET_MS);
  rowResetTimers.set(button, timer);
}

async function handleCopyAll() {
  if (tabs.length === 0) return;

  window.clearTimeout(copyAllResetTimer);
  const copied = await copyToClipboard(formatTabs(tabs, selectedFormat));

  if (copied) {
    els.copyAll.classList.remove('error');
    els.copyAll.classList.add('copied');
    els.copyAllLabel.textContent = copiedButtonLabel(tabs.length, selectedFormat);
    announce(`Copied ${countLabel(tabs.length)} to the clipboard.`);
  } else {
    els.copyAll.classList.remove('copied');
    els.copyAll.classList.add('error');
    els.copyAllLabel.textContent = 'Couldn’t copy. Try again';
    announce('Couldn’t copy to the clipboard. Try again.');
  }

  copyAllResetTimer = window.setTimeout(resetCopyAllButton, COPY_RESET_MS);
}

async function handleTabListClick(event) {
  const button = event.target instanceof Element ? event.target.closest('button.copy-one') : null;
  if (!button || !els.tabList.contains(button)) return;

  const tab = tabs[Number(button.dataset.index)];
  if (!tab) return;

  const copied = await copyToClipboard(tab.url || tab.title);
  if (copied) {
    setRowButtonState(button, tab, 'copied');
    announce(`Copied ${tab.url || tab.title}`);
  } else {
    setRowButtonState(button, tab, 'error');
    announce('Couldn’t copy that tab. Try again.');
  }
}

function handleFormatChange(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.name !== 'format' || !FORMATS.includes(input.value)) {
    return;
  }

  selectedFormat = input.value;
  saveSelectedFormat();
  resetCopyAllButton();
}

function init() {
  for (const input of els.formatInputs) {
    input.checked = input.value === selectedFormat;
  }

  els.copyAllIcon.replaceChildren(createIcon('copy'), createIcon('check'));
  els.formatPicker.addEventListener('change', handleFormatChange);
  els.copyAll.addEventListener('click', handleCopyAll);
  els.retryButton.addEventListener('click', () => void loadTabs());
  els.tabList.addEventListener('click', handleTabListClick);

  void loadTabs();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
