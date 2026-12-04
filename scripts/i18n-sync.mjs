#!/usr/bin/env node
/**
 * scripts/i18n-sync.mjs
 * Tracks SHA-256 hashes of canonical Chinese posts/notes (`zh/`) against English translations (`en/`).
 *
 * Usage:
 *   node scripts/i18n-sync.mjs check   # Report missing or stale English translations
 *   node scripts/i18n-sync.mjs stamp   # Stamp current zh SHA-256 into existing en frontmatter
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const COLLECTIONS = ['posts', 'notes'];
const mode = process.argv[2] || 'check';

function sha256Short(content) {
  return crypto.createHash('sha256').update(content.trim(), 'utf8').digest('hex').slice(0, 12);
}

function listMarkdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md') || f.endsWith('.mdx'))
    .sort();
}

function extractFrontmatterHash(raw) {
  const m = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const hashMatch = m[1].match(/^sourceHash:\s*["']?([a-f0-9]+)["']?\s*$/m);
  return hashMatch ? hashMatch[1] : null;
}

function upsertFrontmatterHash(raw, hash) {
  const m = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return raw;
  const fm = m[1];
  const updatedFm = /^sourceHash:/m.test(fm)
    ? fm.replace(/^sourceHash:.*$/m, `sourceHash: "${hash}"`)
    : `${fm}\nsourceHash: "${hash}"`;
  return raw.replace(/^---\n[\s\S]*?\n---/, `---\n${updatedFm}\n---`);
}

let missingCount = 0;
let staleCount = 0;
let okCount = 0;

for (const col of COLLECTIONS) {
  const zhDir = path.resolve('src/content', col, 'zh');
  const enDir = path.resolve('src/content', col, 'en');
  const zhFiles = listMarkdownFiles(zhDir);

  for (const file of zhFiles) {
    const zhPath = path.join(zhDir, file);
    const baseSlug = file.replace(/\.(mdx|md)$/, '');
    const enCandidates = [`${baseSlug}.mdx`, `${baseSlug}.md`].map((f) => path.join(enDir, f));
    const enPath = enCandidates.find((p) => fs.existsSync(p));

    const zhRaw = fs.readFileSync(zhPath, 'utf8');
    const expectedHash = sha256Short(zhRaw);

    if (!enPath) {
      missingCount++;
      console.log(`[MISSING EN] ${col}/zh/${file} -> expected src/content/${col}/en/${file}`);
      continue;
    }

    const enRaw = fs.readFileSync(enPath, 'utf8');
    if (mode === 'stamp') {
      const stamped = upsertFrontmatterHash(enRaw, expectedHash);
      fs.writeFileSync(enPath, stamped, 'utf8');
      okCount++;
      console.log(`[STAMPED]    ${col}/en/${path.basename(enPath)} <- sourceHash: "${expectedHash}"`);
    } else {
      const currentHash = extractFrontmatterHash(enRaw);
      if (currentHash === expectedHash) {
        okCount++;
        console.log(`[OK]         ${col}/${baseSlug} (${expectedHash})`);
      } else {
        staleCount++;
        console.log(
          `[STALE EN]   ${col}/en/${path.basename(enPath)} (have: ${currentHash || 'none'}, zh: ${expectedHash})`
        );
      }
    }
  }
}

console.log(
  `\nSummary (${mode}): ${okCount} synced, ${missingCount} missing EN, ${staleCount} stale EN.`
);
if (mode === 'check' && (missingCount > 0 || staleCount > 0)) {
  process.exitCode = 0; // Informational by default so draft zh-only posts never block builds
}
