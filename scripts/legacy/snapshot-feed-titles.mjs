// Saves the channel title of every RSS feed on the deployed Hugo site, as the
// reference the migration test compares the Astro feeds against. Feed readers
// show this title to subscribers.
//
// Usage: node scripts/legacy/snapshot-feed-titles.mjs --live <gh-pages checkout>
// Writes test/fixtures/legacy-feed-titles.json ({ "/tags/go/index.xml": "Go on Degorgement", ... }).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { live: { type: 'string' } } });
if (!values.live) {
  console.error('--live <dir> is required');
  process.exit(2);
}

const feeds = readFileSync('test/fixtures/legacy-urls.txt', 'utf8')
  .split('\n')
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split('\t')[0])
  .filter((u) => u.endsWith('/index.xml') || u === '/index.xml');

const out = {};
for (const url of feeds) {
  const xml = readFileSync(join(values.live, url), 'utf8');
  out[url] = xml.match(/<channel>\s*<title>([^<]*)<\/title>/)?.[1] ?? null;
}
writeFileSync('test/fixtures/legacy-feed-titles.json', `${JSON.stringify(out, null, 2)}\n`);
console.log(`${Object.keys(out).length} feeds`);
