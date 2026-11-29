// Saves the text of every post as the deployed Hugo site shows it, as the
// reference the migration test compares the Astro build against.
//
// Usage: node scripts/legacy/snapshot-text.mjs --live <gh-pages checkout>
// Writes test/fixtures/legacy-post-text.json ({ slug: [line, ...] }).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readPosts } from './hugo-source.mjs';
import { htmlToLines, hugoPostBody } from './html-text.mjs';

const { values } = parseArgs({ options: { live: { type: 'string' } } });
if (!values.live) {
  console.error('--live <dir> is required');
  process.exit(2);
}

const out = {};
for (const p of readPosts()) {
  const html = readFileSync(join(values.live, p.path, 'index.html'), 'utf8');
  out[p.slug] = htmlToLines(hugoPostBody(html));
}
writeFileSync('test/fixtures/legacy-post-text.json', `${JSON.stringify(out, null, 1)}\n`);
console.log(`${Object.keys(out).length} posts`);
