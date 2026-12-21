#!/usr/bin/env node
// Builds loadable Chrome and Firefox packages from the shared extension/
// source. Safari keeps using extension/manifest.json via the Xcode target;
// this script never writes into extension/.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TARGETS = Object.freeze(['chrome', 'firefox']);

// Firefox requires a stable, email-like add-on ID. Replace this placeholder
// with an ID based on a domain you control before submitting to AMO.
export const FIREFOX_ADDON_ID = 'tablistr-extension@example.com';

const GENERIC_DESCRIPTION = 'Copy a clean list of every tab open in the current window.';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SOURCE_DIR = path.join(rootDir, 'extension');
const DEFAULT_OUT_ROOT = path.join(rootDir, 'build', 'extensions');

export function buildManifest(target, baseManifest) {
  if (!TARGETS.includes(target)) {
    throw new Error(`Unknown extension target "${target}". Expected one of: ${TARGETS.join(', ')}.`);
  }

  const manifest = { ...baseManifest, description: GENERIC_DESCRIPTION };

  if (target === 'firefox') {
    manifest.browser_specific_settings = {
      gecko: {
        id: FIREFOX_ADDON_ID,
        strict_min_version: '109.0',
        data_collection_permissions: { required: ['none'] },
      },
    };
  }

  return manifest;
}

function listFiles(dir, prefix = '') {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...listFiles(path.join(dir, entry.name), relativePath));
    } else {
      files.push(relativePath);
    }
  }
  return files.sort();
}

export function packageExtension(target, { sourceDir = DEFAULT_SOURCE_DIR, outDir } = {}) {
  if (!outDir) throw new Error('packageExtension requires an outDir.');
  const baseManifest = JSON.parse(readFileSync(path.join(sourceDir, 'manifest.json'), 'utf8'));
  const manifest = buildManifest(target, baseManifest);

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  for (const dir of ['popup', 'icons']) {
    cpSync(path.join(sourceDir, dir), path.join(outDir, dir), { recursive: true });
  }
  writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  return { target, outDir, manifest, files: listFiles(outDir) };
}

export function zipExtension(dir, zipPath) {
  rmSync(zipPath, { force: true });
  try {
    execFileSync('zip', ['-qry', zipPath, '.'], { cwd: dir, stdio: 'inherit' });
  } catch (error) {
    throw new Error(
      `Could not create ${zipPath}. The --zip option needs the "zip" command on PATH (${error.message}).`,
    );
  }
  return zipPath;
}

function main(argv) {
  const args = argv.filter((arg) => arg !== '--zip');
  const targetArg = args[0] ?? 'all';
  const wantZip = argv.includes('--zip');
  const outRoot = process.env.TABLISTR_EXT_OUT_DIR ?? DEFAULT_OUT_ROOT;

  if (targetArg !== 'all' && !TARGETS.includes(targetArg)) {
    console.error(`Usage: node scripts/package-extensions.mjs [chrome|firefox|all] [--zip]`);
    process.exit(2);
  }

  const targets = targetArg === 'all' ? [...TARGETS] : [targetArg];
  for (const target of targets) {
    const outDir = path.join(outRoot, target);
    const { manifest } = packageExtension(target, { outDir });
    console.log(`Packaged ${target} extension in ${outDir}`);

    if (wantZip) {
      const zipPath = path.join(rootDir, 'build', `tablistr-${target}-v${manifest.version}.zip`);
      mkdirSync(path.dirname(zipPath), { recursive: true });
      zipExtension(outDir, zipPath);
      console.log(`Zipped ${target} extension at ${zipPath}`);
    }
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  main(process.argv.slice(2));
}
