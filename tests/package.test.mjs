import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildManifest,
  packageExtension,
} from '../scripts/package-extensions.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extensionDir = path.join(root, 'extension');
const baseManifest = JSON.parse(readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8'));
const popupJs = readFileSync(path.join(extensionDir, 'popup/popup.js'), 'utf8');

test('chrome manifest keeps the tabs-only permission surface with a generic description', () => {
  const manifest = buildManifest('chrome', baseManifest);

  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['tabs']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.browser_specific_settings, undefined);
  assert.equal(manifest.action.default_popup, 'popup/popup.html');
  assert.doesNotMatch(manifest.description, /Safari/);
});

test('firefox manifest adds a gecko id and minimum version, still tabs-only', () => {
  const manifest = buildManifest('firefox', baseManifest);
  const gecko = manifest.browser_specific_settings?.gecko;

  assert.deepEqual(manifest.permissions, ['tabs']);
  assert.match(gecko?.id ?? '', /^[^@\s]+@[^@\s]+$/, 'gecko id must be email-like');
  assert.equal(gecko?.strict_min_version, '109.0');
  assert.deepEqual(gecko?.data_collection_permissions, { required: ['none'] });
  assert.doesNotMatch(manifest.description, /Safari/);
});

test('buildManifest does not mutate the base manifest and rejects unknown targets', () => {
  const snapshot = structuredClone(baseManifest);

  buildManifest('chrome', baseManifest);
  buildManifest('firefox', baseManifest);

  assert.deepEqual(baseManifest, snapshot);
  assert.throws(() => buildManifest('safari', baseManifest), /unknown/i);
});

test('packaged chrome and firefox extensions contain the shared popup, icons, and manifest', () => {
  const scratch = mkdtempSync(path.join(tmpdir(), 'tablistr-package-'));
  try {
    for (const target of ['chrome', 'firefox']) {
      const outDir = path.join(scratch, target);
      const result = packageExtension(target, { sourceDir: extensionDir, outDir });

      for (const relativePath of [
        'manifest.json',
        'popup/popup.html',
        'popup/popup.css',
        'popup/popup.js',
        'popup/formatters.js',
      ]) {
        assert.ok(result.files.includes(relativePath), `${target} package missing ${relativePath}`);
        assert.ok(existsSync(path.join(outDir, relativePath)), `${target} file missing on disk`);
      }

      const written = JSON.parse(readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
      assert.deepEqual(written, buildManifest(target, baseManifest));

      const referenced = [
        written.action.default_popup,
        ...Object.values(written.action.default_icon),
        ...Object.values(written.icons),
      ];
      for (const relativePath of referenced) {
        assert.ok(existsSync(path.join(outDir, relativePath)), `${target} references missing ${relativePath}`);
      }

      assert.deepEqual(
        readFileSync(path.join(outDir, 'popup/popup.js')),
        readFileSync(path.join(extensionDir, 'popup/popup.js')),
        `${target} popup.js must be byte-identical to the shared source`,
      );
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('popup error copy is browser-aware instead of always naming Safari', () => {
  assert.match(popupJs, /detectBrowserKind/);
  assert.match(popupJs, /Firefox/);
  assert.match(popupJs, /Chrome/);
  assert.match(popupJs, /Safari/);
});
