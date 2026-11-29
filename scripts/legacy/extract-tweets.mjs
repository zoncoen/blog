// Records the tweets embedded by Hugo's `{{< tweet >}}` shortcode as they
// appear on the deployed site, so the Astro build never calls X's oEmbed API.
//
// Usage: node scripts/legacy/extract-tweets.mjs --live <dir>
// Writes src/data/legacy-tweets.json keyed by status id.
//
// The deployed HTML is the only copy of these texts that does not depend on
// the tweets still existing; run this against a gh-pages checkout, not a
// fresh Hugo build (which fetches whatever X returns today).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readPosts } from './hugo-source.mjs';

const { values } = parseArgs({ options: { live: { type: 'string' } } });
if (!values.live) {
  console.error('--live <dir> is required');
  process.exit(2);
}

const tweets = {};
for (const post of readPosts()) {
  const ids = [...post.body.matchAll(/\{\{<\s*tweet\b[^>]*\bid="(\d+)"/g)].map((m) => m[1]);
  if (ids.length === 0) continue;
  const html = readFileSync(join(values.live, post.path, 'index.html'), 'utf8');
  for (const m of html.matchAll(/<blockquote class=twitter-tweet[^>]*>([\s\S]*?)<\/blockquote>/g)) {
    const inner = m[1]
      .replace(/<\/?budoux-ja>/g, '')
      // The tracking parameter X appends to every link carries no content.
      .replace(/[?&]ref_src=twsrc%5Etfw/g, '');
    const id = inner
      .match(/\/status\/(\d+)/g)
      ?.pop()
      ?.split('/')
      .pop();
    if (!id || !ids.includes(id)) continue;
    const text = inner.match(/^<p[^>]*>([\s\S]*?)<\/p>/)?.[1];
    const lang = inner.match(/^<p[^>]*\blang=["']?([\w-]+)/)?.[1] ?? null;
    const byline = inner.match(
      /<\/p>&mdash;\s*([\s\S]*?)\s*\(@(\w+)\)\s*<a href=["']?([^"'\s>]+)["']?>([^<]+)<\/a>\s*$/,
    );
    if (!text || !byline) throw new Error(`unexpected tweet markup in ${post.slug}: ${inner}`);
    tweets[id] = {
      post: post.slug,
      lang,
      html: text.trim(),
      name: byline[1],
      user: byline[2],
      url: byline[3],
      date: byline[4],
    };
  }
  for (const id of ids) if (!tweets[id]) throw new Error(`tweet ${id} of ${post.slug} not found on live`);
}

writeFileSync('src/data/legacy-tweets.json', `${JSON.stringify(tweets, null, 2)}\n`);
console.log(`${Object.keys(tweets).length} tweets`);
