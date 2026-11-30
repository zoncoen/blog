// Phase 0 inventory of the Hugo site.
//
// Usage:
//   node scripts/legacy/inventory.mjs --live <dir> [--raw <dir>]
//
//   --live  the Hugo site as deployed, e.g. `git archive origin/gh-pages | tar -x -C <dir>`
//   --raw   optional: an unminified Hugo build of the same commit
//           (`hugo --destination <dir>`); minify strips the
//           "raw HTML omitted" comments, so only this build shows where
//           Goldmark dropped raw HTML.
//
// Writes the URL and asset lists the migration tests compare against
// (test/fixtures/legacy-urls.txt, test/fixtures/legacy-assets.txt), a
// per-post report (docs/legacy-posts.json), and prints Markdown tables to
// stdout. Reads content/ and static/ only.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { hugoAliasPath, readPosts } from './hugo-source.mjs';

const SITE = 'https://blog.zoncoen.net';
const { values: args } = parseArgs({
  options: { live: { type: 'string' }, raw: { type: 'string' } },
});
if (!args.live) {
  console.error('--live <dir> is required');
  process.exit(2);
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// ---------------------------------------------------------------- live site
const liveFiles = walk(args.live)
  .map((p) => `/${relative(args.live, p)}`)
  .sort();
const refreshTarget = (file) => {
  const html = readFileSync(join(args.live, file), 'utf8');
  const m = html.match(/http-equiv=["']?refresh["']?\s+content=["']?0;\s*url=([^"'>\s]+)/i);
  return m ? m[1] : null;
};

const posts = readPosts();
const postPaths = new Set(posts.map((p) => p.path));

const pages = [];
const assets = [];
for (const f of liveFiles) {
  if (f.endsWith('/index.html') || f === '/404.html') {
    const url = f === '/404.html' ? f : f.replace(/index\.html$/, '');
    const target = f.endsWith('/index.html') ? refreshTarget(f) : null;
    let kind;
    if (target) kind = 'redirect';
    else if (postPaths.has(url)) kind = 'post';
    else if (url === '/') kind = 'home';
    else if (url === '/404.html') kind = '404';
    else if (/\/page\/\d+\/$/.test(url)) kind = 'pagination';
    else if (/^\/tags\//.test(url)) kind = 'tag';
    else if (/^\/categories\//.test(url)) kind = 'category';
    else kind = 'section';
    pages.push({ url, kind, target: target?.replace(SITE, '') ?? null });
  } else if (/\.(xml|txt)$/.test(f) && !f.startsWith('/images/')) {
    pages.push({ url: f, kind: f.endsWith('.xml') ? 'feed-or-sitemap' : 'robots', target: null });
  } else {
    assets.push(f);
  }
}

// ---------------------------------------------------------------- posts
const stripCode = (body) =>
  body
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '')
    .replace(/\{\{<\s*highlight[^>]*>\}\}[\s\S]*?\{\{<\s*\/highlight\s*>\}\}/g, '')
    .replace(/`[^`\n]+`/g, '')
    // Shortcodes are counted separately; `{{<figure ...>}}` must not read as <figure>.
    .replace(/\{\{[<%][\s\S]*?[>%]\}\}/g, (m) => (m.includes('relref') ? m : ''));

const count = (arr) => arr.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {});

const staticExists = (url) => existsSync(join('static', decodeURI(url.split(/[?#]/)[0])));
const liveExists = (path) => {
  const clean = decodeURI(path.split(/[?#]/)[0]);
  return [clean, join(clean, 'index.html')].some((p) => {
    const abs = join(args.live, p);
    return existsSync(abs) && statSync(abs).isFile();
  });
};

const omittedCount = (path) => {
  if (!args.raw) return null;
  const f = join(args.raw, path, 'index.html');
  return existsSync(f) ? (readFileSync(f, 'utf8').match(/raw HTML omitted/g) ?? []).length : null;
};

const report = posts.map((p) => {
  const prose = stripCode(p.body);
  const fences = [...p.body.matchAll(/^(?:```|~~~)\s*([\w+-]*)/gm)];
  // Opening and closing fences both match; openings are the even entries.
  const fenceLangs = fences.filter((_, i) => i % 2 === 0).map((m) => m[1] || '(none)');
  const highlightLangs = [...p.body.matchAll(/\{\{<\s*highlight\s+([\w+-]+)/g)].map((m) => m[1]);
  const shortcodes = [...p.body.matchAll(/\{\{[<%]\s*([\w-]+)/g)].map((m) => m[1]);
  const htmlTags = [...prose.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)(?=[\s>/])[^>]*>/g)].map((m) => m[1].toLowerCase());
  const images = [
    ...[...p.body.matchAll(/!\[([^\]]*)\]\(([^)\s]+)/g)].map((m) => ({ via: 'markdown', alt: m[1], src: m[2] })),
    ...[...prose.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)].map((m) => ({
      via: 'html',
      alt: m[0].match(/\balt=["']([^"']*)["']/)?.[1] ?? null,
      src: m[1],
    })),
    ...[...p.body.matchAll(/\{\{<\s*figure\b([^>]*)>\}\}/g)].map((m) => ({
      via: 'figure',
      alt: m[1].match(/\balt="([^"]*)"/)?.[1] ?? null,
      src: m[1].match(/\bsrc="([^"]*)"/)?.[1] ?? null,
    })),
  ].map((i) => ({
    ...i,
    local: i.src?.startsWith('/') ?? false,
    exists: i.src?.startsWith('/') ? staticExists(i.src) : null,
  }));
  // Hrefs may hold a template with spaces: ({{ root_url }}/blog/...) or ({{< relref "..." >}}).
  const links = [...prose.matchAll(/(?<!!)\[([^\]]*)\]\(((?:\{\{[^}]*\}\}|[^)\s])+)/g)].map((m) => m[2]);
  const internal = links
    .filter((u) => u.startsWith('/') || u.startsWith(SITE) || u.includes('root_url') || u.includes('relref'))
    .map((u) => {
      let kind = 'root-relative';
      if (u.includes('root_url')) kind = 'octopress-root_url';
      else if (u.includes('relref')) kind = 'hugo-relref';
      else if (u.startsWith(SITE)) kind = 'absolute';
      const path = kind === 'absolute' ? u.slice(SITE.length) : kind === 'root-relative' ? u : null;
      return { href: u, kind, resolves: path ? liveExists(path) : null };
    });
  const aliases = (p.data.aliases ?? []).map((a) => ({
    declared: a,
    published: hugoAliasPath(a, p.path),
    octopressIntent: a.startsWith('/') ? a : `/${a}/`.replace(/\/+$/, '/'),
  }));
  return {
    file: p.file,
    slug: p.slug,
    url: p.path,
    live: liveExists(p.path),
    frontmatter: p.format,
    keys: Object.keys(p.data),
    title: p.data.title,
    date: String(p.data.date),
    author: p.data.author ?? null,
    categories: p.data.categories ?? [],
    tags: p.data.tags ?? [],
    aliases,
    more: /<!--more-->/.test(p.body),
    shortcodes: count(shortcodes),
    codeFences: count(fenceLangs),
    highlightShortcodeLangs: count(highlightLangs),
    rawHtmlTags: count(htmlTags),
    rawHtmlOmittedOnLive: omittedCount(p.path),
    images,
    internalLinks: internal,
    footnotes: (p.body.match(/\[\^[^\]]+\]:/g) ?? []).length,
    tables: (prose.match(/^\|?\s*:?-{3,}:?\s*\|/gm) ?? []).length,
    headings: count([...prose.matchAll(/^(#{1,6})\s/gm)].map((m) => `h${m[1].length}`)),
    ogp: existsSync(join('static/ogp', `${p.slug}.png`)),
    chars: p.body.length,
  };
});

// ---------------------------------------------------------------- outputs
writeFileSync(
  'test/fixtures/legacy-urls.txt',
  `# Every HTML page, feed, sitemap and robots.txt on the deployed site (gh-pages),\n` +
    `# as "<url>\\t<kind>[\\t<redirect target>]". Generated by scripts/legacy/inventory.mjs.\n` +
    pages.map((p) => [p.url, p.kind, p.target].filter(Boolean).join('\t')).join('\n') +
    '\n',
);
writeFileSync(
  'test/fixtures/legacy-assets.txt',
  `# Every non-page file on the deployed site (gh-pages). Generated by scripts/legacy/inventory.mjs.\n` +
    assets.join('\n') +
    '\n',
);
mkdirSync('docs', { recursive: true });
writeFileSync('docs/legacy-posts.json', `${JSON.stringify(report, null, 2)}\n`);

const kinds = count(pages.map((p) => p.kind));
console.log('## pages by kind\n');
console.log('| kind | count |\n| --- | ---: |');
for (const [k, v] of Object.entries(kinds)) console.log(`| ${k} | ${v} |`);
console.log(`\nassets: ${assets.length}\n`);

console.log('## posts\n');
console.log(
  '| file | fm | date | aliases | more | shortcodes | raw HTML (omitted on live) | images (missing) | internal links (broken) |',
);
console.log('| --- | --- | --- | ---: | :---: | --- | --- | --- | --- |');
for (const r of report) {
  const sc =
    Object.entries(r.shortcodes)
      .map(([k, v]) => `${k}×${v}`)
      .join(', ') || '-';
  const html =
    Object.entries(r.rawHtmlTags)
      .map(([k, v]) => `${k}×${v}`)
      .join(', ') || '-';
  const omitted = r.rawHtmlOmittedOnLive ? ` (${r.rawHtmlOmittedOnLive})` : '';
  const missing = r.images.filter((i) => i.exists === false).length;
  const broken = r.internalLinks.filter((l) => l.resolves !== true).length;
  console.log(
    `| ${r.slug} | ${r.frontmatter} | ${r.date.slice(0, 10)} | ${r.aliases.length} | ${r.more ? '✓' : ''} | ${sc} | ${html}${omitted} | ${r.images.length}${missing ? ` (${missing})` : ''} | ${r.internalLinks.length}${broken ? ` (${broken})` : ''} |`,
  );
}

const fenceTotals = {};
for (const r of report)
  for (const [k, v] of [...Object.entries(r.codeFences), ...Object.entries(r.highlightShortcodeLangs)])
    fenceTotals[k] = (fenceTotals[k] ?? 0) + v;
console.log('\n## code languages (fences + highlight shortcode)\n');
console.log(
  Object.entries(fenceTotals)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}×${v}`)
    .join(', '),
);

console.log('\n## problems\n');
for (const r of report) {
  if (!r.live) console.log(`- ${r.slug}: permalink ${r.url} not on live`);
  for (const i of r.images.filter((i) => i.exists === false))
    console.log(`- ${r.slug}: image missing in static/: ${i.src}`);
  for (const l of r.internalLinks.filter((l) => l.resolves !== true))
    console.log(`- ${r.slug}: internal link ${l.kind}: ${l.href}`);
  for (const a of r.aliases) {
    const pub = pages.find((p) => p.url === a.published);
    if (!pub || pub.target !== r.url) console.log(`- ${r.slug}: alias ${a.declared} not published at ${a.published}`);
    if (liveExists(a.octopressIntent)) console.log(`- ${r.slug}: octopress URL ${a.octopressIntent} exists on live`);
  }
}
