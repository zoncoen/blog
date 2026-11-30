// Migration acceptance tests: run against `dist/` after `astro build`.
//
//   npm run build && npm test
//
// The references are snapshots of the deployed Hugo site (test/fixtures/
// legacy-urls.txt, legacy-assets.txt and legacy-post-text.json, written by
// scripts/legacy/), so these tests need no network.

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { astroPostBody, htmlToLines } from '../scripts/legacy/html-text.mjs';
import { readPosts } from '../scripts/legacy/hugo-source.mjs';

const DIST = 'dist';
const SITE = 'https://blog.zoncoen.net';

const listFile = (f) =>
  readFileSync(f, 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'));

const distFile = (url) => {
  const p = join(DIST, decodeURI(url));
  return url.endsWith('/') ? join(p, 'index.html') : p;
};

const redirectTarget = (file) =>
  readFileSync(file, 'utf8')
    .match(/http-equiv="?refresh"?\s+content="?0;\s*url=([^"\s>]+)/i)?.[1]
    ?.replace(SITE, '');

describe('legacy URLs', () => {
  const entries = listFile('test/fixtures/legacy-urls.txt').map((l) => {
    const [url, kind, target] = l.split('\t');
    return { url, kind, target };
  });

  test('the reference lists 180 URLs', () => assert.equal(entries.length, 180));

  for (const { url, kind, target } of entries) {
    test(`${url} (${kind})`, () => {
      const file = distFile(url);
      assert.ok(existsSync(file), `${file} missing`);
      if (kind === 'redirect') assert.equal(redirectTarget(file), target);
      else assert.equal(redirectTarget(file), undefined, 'a page must not turn into a redirect');
    });
  }
});

// Octopress-era URLs (/blog/YYYY/MM/DD/slug/) that the aliases meant but Hugo
// never published: it resolved the slash-less aliases under the post.
test('Octopress URLs from aliases redirect to the post', () => {
  const wrong = [];
  for (const post of readPosts()) {
    for (const alias of post.data.aliases ?? []) {
      const from = `/${alias.replace(/^\/+|\/+$/g, '')}/`;
      const file = distFile(from);
      if (!existsSync(file) || redirectTarget(file) !== post.path) wrong.push(from);
    }
  }
  assert.deepEqual(wrong, []);
});

test('every feed keeps the channel and item titles readers show', () => {
  const legacy = JSON.parse(readFileSync('test/fixtures/legacy-feed-titles.json', 'utf8'));
  const actual = Object.fromEntries(
    Object.keys(legacy).map((url) => [
      url,
      [...readFileSync(distFile(url), 'utf8').matchAll(/<title>([^<]*)<\/title>/g)].map((m) => m[1]),
    ]),
  );
  assert.deepEqual(actual, legacy);
});

test('every legacy static file is published at the same path', () => {
  const missing = listFile('test/fixtures/legacy-assets.txt').filter((p) => !existsSync(join(DIST, p)));
  // Not carried over: the Pickles theme's own assets, which only the old
  // layout loaded, and .nojekyll, which the Pages deploy action adds. Every
  // static/ file that was on the live site must be published.
  assert.deepEqual(missing, [
    '/.nojekyll',
    '/css/style.css',
    '/fonts/OpenSans-Regular.ttf',
    '/images/default.jpg',
    '/js/bundle.js',
  ]);
  assert.deepEqual(
    missing.filter((p) => existsSync(join('static', p))),
    [],
  );
});

// Myers-free LCS over lines; posts are a few hundred lines at most.
function lineDiff(a, b) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const removed = [];
  const added = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) removed.push(a[i++]);
    else added.push(b[j++]);
  }
  removed.push(...a.slice(i));
  added.push(...b.slice(j));
  return { removed, added };
}

describe('post text matches the Hugo site', () => {
  const legacy = JSON.parse(readFileSync('test/fixtures/legacy-post-text.json', 'utf8'));
  // Intended differences, reviewed line by line (see the file's _comment).
  const expected = JSON.parse(readFileSync('test/fixtures/expected-text-diff.json', 'utf8'));
  for (const post of readPosts()) {
    test(post.slug, () => {
      const html = readFileSync(distFile(post.path), 'utf8');
      const diff = lineDiff(legacy[post.slug], htmlToLines(astroPostBody(html)));
      assert.deepEqual(diff, expected[post.slug] ?? { removed: [], added: [] });
    });
  }
});

test('feeds and page metadata carry no footnote markers, shortcodes, root_url or <!--more-->', () => {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  const leaks = [];
  for (const f of walk(DIST).filter((f) => /\.(xml|html)$/.test(f))) {
    const text = readFileSync(f, 'utf8');
    // Feed descriptions, and the head of HTML pages (description, og:*).
    const scope = f.endsWith('.xml') ? text : (text.split('</head>')[0] ?? '');
    for (const pattern of ['[^', '{{<', '{{ root_url', '<!--more-->']) {
      if (scope.includes(pattern)) leaks.push(`${f}: ${pattern}`);
    }
  }
  assert.deepEqual(leaks, []);
});

test('every local image declares its size, and its copies are WebP files no wider than it', () => {
  const problems = [];
  for (const post of readPosts()) {
    const html = astroPostBody(readFileSync(distFile(post.path), 'utf8'));
    for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
      const src = tag.match(/\ssrc="([^"]+)"/)?.[1] ?? '';
      if (!src.startsWith('/')) continue;
      const width = Number(tag.match(/\swidth="(\d+)"/)?.[1]);
      if (!(width > 0 && /\sheight="\d+"/.test(tag))) problems.push(`${post.slug}: ${src} has no size`);
      for (const [, url, w] of (tag.match(/\ssrcset="([^"]+)"/)?.[1] ?? '').matchAll(/(\S+) (\d+)w/g)) {
        if (!(url.endsWith('.webp') && Number(w) <= width)) problems.push(`${post.slug}: ${url} ${w}w`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('every page but 404 has a canonical URL to itself, and every og:image exists', () => {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  const problems = [];
  for (const f of walk(DIST).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(f, 'utf8');
    if (redirectTarget(f) !== undefined) continue;
    const url = `/${f.slice(DIST.length + 1)}`.replace(/index\.html$/, '');
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    // GitHub Pages serves 404.html at any missing URL, so it has no URL of its own.
    if (url === '/404.html') {
      if (canonical || !html.includes('<meta name="robots" content="noindex">')) problems.push(`${url}: indexable`);
    } else if (canonical !== `${SITE}${url}`) problems.push(`${url}: canonical ${canonical}`);
    const image = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? '';
    if (!image.startsWith(`${SITE}/`) || !existsSync(join(DIST, image.slice(SITE.length))))
      problems.push(`${url}: og:image ${image}`);
  }
  assert.deepEqual(problems, []);
});

// A post without its own card would share the default one; `make ogp` makes it.
test('every post page uses its own OGP image', () => {
  const missing = readPosts().filter((post) => {
    const html = readFileSync(distFile(post.path), 'utf8');
    return !html.includes(`<meta property="og:image" content="${SITE}/ogp/${post.slug}.png">`);
  });
  assert.deepEqual(
    missing.map((p) => p.slug),
    [],
  );
});

describe('links and images inside posts resolve', () => {
  for (const post of readPosts()) {
    test(post.slug, () => {
      const html = astroPostBody(readFileSync(distFile(post.path), 'utf8'));
      const srcset = [...html.matchAll(/\bsrcset="([^"]+)"/g)].flatMap((m) =>
        m[1].split(',').map((c) => c.trim().split(/\s+/)[0]),
      );
      const refs = [...[...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]), ...srcset]
        .map((u) => u.replace(/&amp;/g, '&'))
        .map((u) => (u.startsWith(SITE) ? u.slice(SITE.length) || '/' : u))
        .filter((u) => u.startsWith('/') && !u.startsWith('//'))
        .map((u) => u.split(/[?#]/)[0]);
      const broken = refs.filter((u) => {
        const f = distFile(u);
        return !(existsSync(f) && statSync(f).isFile());
      });
      assert.deepEqual(broken, []);
    });
  }
});
