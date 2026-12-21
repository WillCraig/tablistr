import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { FORMATS } from '../extension/popup/formatters.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extensionDir = path.join(root, 'extension');
const manifest = JSON.parse(readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8'));
const popupHtml = readFileSync(path.join(extensionDir, 'popup/popup.html'), 'utf8');
const popupCss = readFileSync(path.join(extensionDir, 'popup/popup.css'), 'utf8');
const popupJs = readFileSync(path.join(extensionDir, 'popup/popup.js'), 'utf8');
const formattersJs = readFileSync(path.join(extensionDir, 'popup/formatters.js'), 'utf8');

test('manifest is a Manifest V3 Safari web extension with a toolbar popup', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'TabListr');
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.action.default_popup, 'popup/popup.html');
  assert.equal(manifest.action.default_title, 'Copy tab list');
});

test('manifest requests only the tabs permission and no host or background access', () => {
  assert.deepEqual(manifest.permissions, ['tabs']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.background, undefined);
  assert.equal(manifest.externally_connectable, undefined);
});

test('every file referenced by the manifest exists and every PNG has a valid signature', () => {
  const referencedPaths = [
    manifest.action.default_popup,
    ...Object.values(manifest.action.default_icon),
    ...Object.values(manifest.icons),
  ];

  for (const relativePath of referencedPaths) {
    const absolutePath = path.join(extensionDir, relativePath);
    assert.ok(existsSync(absolutePath), `missing ${relativePath}`);

    if (relativePath.endsWith('.png')) {
      const bytes = readFileSync(absolutePath);
      assert.deepEqual(
        [...bytes.subarray(0, 8)],
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
        `${relativePath} is not a PNG`,
      );
    }
  }
});

test('popup HTML radio values match the format list', () => {
  const values = [...popupHtml.matchAll(/<input\b[^>]*\bname="format"[^>]*\bvalue="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(values, [...FORMATS]);
});

test('every id used by popup JavaScript exists in popup HTML', () => {
  const htmlIds = new Set([...popupHtml.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const jsIds = [...popupJs.matchAll(/getElementById\('([^']+)'\)/g)].map((match) => match[1]);

  assert.ok(jsIds.length > 0);
  for (const id of jsIds) {
    assert.ok(htmlIds.has(id), `popup.js references missing id "${id}"`);
  }
});

test('popup JavaScript imports resolve to files in the extension', () => {
  const imports = [...popupJs.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(imports, ['./formatters.js']);

  for (const specifier of imports) {
    assert.ok(existsSync(path.join(extensionDir, 'popup', specifier)), `missing import ${specifier}`);
  }
});

test('popup uses only local resources and makes no network references', () => {
  for (const [name, source] of [
    ['popup.html', popupHtml],
    ['popup.css', popupCss],
    ['popup.js', popupJs],
    ['formatters.js', formattersJs],
  ]) {
    assert.doesNotMatch(source, /https?:\/\//i, `${name} contains a remote URL`);
    assert.doesNotMatch(source, /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/, `${name} uses a network API`);
  }

  assert.doesNotMatch(popupHtml, /<script\b[^>]*\bsrc="(?!popup\.js")/);
  assert.doesNotMatch(popupHtml, /<link\b[^>]*\bhref="(?!popup\.css")/);
});

test('popup HTML has no inline event handlers or remote stylesheets', () => {
  assert.doesNotMatch(popupHtml, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(popupHtml, /<link\b[^>]*\bhref="https?:/i);
  assert.doesNotMatch(popupHtml, /@import\b/i);
});
