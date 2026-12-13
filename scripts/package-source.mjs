// Export the staged public source files without checking out or changing the index.
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../', import.meta.url));
const required = [
  '.gitignore',
  'LICENSE',
  'README.md',
  'package.json',
  'examples/buymecompute.json',
  'scripts/acceptance/acceptance.mjs',
  'scripts/acceptance/browser.html',
  'scripts/acceptance/gallery.py',
  'scripts/acceptance/landing-hit.mjs',
  'scripts/package-source.mjs',
  'scripts/render-gallery.mjs',
  'site/.nojekyll',
  'site/404.html',
  'site/_headers',
  'site/badge.svg',
  'site/crystal.mjs',
  'site/demo-checkout/index.html',
  'site/docs/guide.css',
  'site/docs/index.html',
  'site/flap-phrases.mjs',
  'site/fonts/LICENSE.md',
  'site/fonts/fonts.css',
  'site/gallery/art.mjs',
  'site/gallery/catalog.mjs',
  'site/gallery/sizes-v3.mjs',
  'site/gallery/sizes.mjs',
  'site/index.html',
  'site/landing.config.js',
  'site/landing.css',
  'site/landing.js',
  'site/pay/index.html',
  'site/pivot-board.mjs',
  'site/product.css',
  'site/release.json',
  'site/site.css',
  'site/start/classic.html',
  'site/start/index.html',
  'site/studio/badge.mjs',
  'site/studio/chip.svg',
  'site/studio/crypto-addresses.mjs',
  'site/studio/exports.mjs',
  'site/studio/payments.mjs',
  'site/studio/profile.mjs',
  'site/studio/repo.mjs',
  'site/studio/studio.css',
  'site/studio/studio.mjs',
  'site/studio/supporter.mjs',
  'site/studio/tips.css',
  'site/studio/tips.mjs',
  'site/studio/vendor/PROVENANCE.md',
  'site/studio/vendor/address-primitives.mjs',
  'site/studio/vendor/noble-hashes.LICENSE',
  'site/studio/vendor/scure-base.LICENSE',
  'site/support/index.html',
  'site/v/0.1.0/widget.js',
  'site/v/0.1.1/widget.js',
  'site/vendor/liquid-glass-98ed97b/LICENSE',
  'site/vendor/liquid-glass-98ed97b/PROVENANCE.md',
  'site/vendor/liquid-glass-98ed97b/liquid-glass.js',
  'site/widget.js',
  'test/landing.test.mjs',
  'test/studio.test.mjs',
  'test/widget.test.js',
];
const publicFiles = new Set(required);
const publicAssets = [
  /^site\/fonts\/[a-z0-9-]+\.woff2$/,
  /^site\/gallery\/(?:[46]x\/)?[a-z0-9-]+\.png$/,
  /^site\/gallery\/(?:preview|preview-v3)\/[a-z0-9-]+(?:@[23]x)?\.webp$/,
];
const gitEnv = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' };

function git(...args) {
  return execFileSync('git', args, { cwd: source, env: gitEnv, maxBuffer: 64 * 1024 * 1024 });
}

function stagedFiles() {
  const entries = new Map();
  // Comparing with an empty tree includes unchanged files and omits intent-to-add placeholders.
  const emptyTree = git('hash-object', '-t', 'tree', '--stdin').toString().trim();
  const records = git('diff', '--cached', '--raw', '--no-abbrev', '--no-renames', '--no-ext-diff',
    '--ignore-submodules=none', '--ita-invisible-in-index', '-z', emptyTree, '--').toString('utf8').split('\0');
  for (let index = 0; index < records.length - 1; index += 2) {
    const [summary, path] = records.slice(index, index + 2);
    if (!publicFiles.has(path) && !publicAssets.some(pattern => pattern.test(path))) continue;

    const [, mode, , oid, status] = summary.split(' ');
    if (status !== 'A') throw new Error(`Resolve the index conflict for ${path} before exporting.`);
    if (mode !== '100644' && mode !== '100755') {
      throw new Error(`Expected a regular file in the index for ${path}.`);
    }
    entries.set(path, { oid, mode: mode === '100755' ? 0o755 : 0o644 });
  }

  const missing = required.filter(path => !entries.has(path));
  if (missing.length) throw new Error(`Required files missing from the index: ${missing.join(', ')}`);
  return entries;
}

function exportSource(destination) {
  const entries = stagedFiles();
  mkdirSync(destination);
  try {
    for (const [path, { oid, mode }] of entries) {
      const file = join(destination, path);
      const bytes = git('cat-file', 'blob', oid);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes, { flag: 'wx', mode });
      chmodSync(file, mode);
    }
  } catch (error) {
    rmSync(destination, { recursive: true, force: true });
    throw error;
  }
  console.log(`Exported ${entries.size} files to ${destination}`);
}

try {
  const [target, ...extra] = process.argv.slice(2);
  if (!target || extra.length || target.startsWith('-')) {
    throw new Error('Usage: node scripts/package-source.mjs <new-directory>');
  }
  exportSource(resolve(target));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
