// Reads the Hugo-era posts under content/posts without modifying them.
//
// Shared by the inventory scripts, the migration tests and the Astro build
// itself (astro.config.mjs, src/lib/legacy/hugo-loader.ts, src/lib/posts.ts),
// so all of them derive slugs, dates and permalinks from one place: a change
// here changes the site's URLs. The rules mirror the
// Hugo configuration that produced the deployed site:
//   [permalinks] posts = "/:year/:month/:day/:contentbasename/"
// with :year/:month/:day taken from the frontmatter `date` in its own UTC
// offset (every post is written with +09:00), not converted to UTC.

import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { parse as parseYaml } from 'yaml';

export const POSTS_DIR = 'content/posts';

const FRONTMATTER = {
  toml: /^\+\+\+\r?\n([\s\S]*?)\r?\n\+\+\+\r?\n?/,
  yaml: /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/,
};

export function splitFrontmatter(text) {
  for (const [format, re] of Object.entries(FRONTMATTER)) {
    const m = text.match(re);
    if (m) {
      // YAML is parsed with the 1.2 core schema, which keeps timestamps as
      // strings; the original offset is needed for the permalink date.
      const data = format === 'toml' ? parseToml(m[1]) : parseYaml(m[1]);
      return { format, raw: m[1], data, body: text.slice(m[0].length) };
    }
  }
  throw new Error('no frontmatter');
}

// "2013-07-29T00:00:00+09:00" -> { year: "2013", month: "07", day: "29" }
// Only the calendar date written in the file is used, so a post dated
// 00:30+09:00 stays on its local day.
export function localDateParts(date) {
  const s = typeof date === 'string' ? date : String(date);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) throw new Error(`unparseable date: ${s}`);
  return { year: m[1], month: m[2], day: m[3] };
}

export function permalinkPath(slug, date) {
  const { year, month, day } = localDateParts(date);
  return `/${year}/${month}/${day}/${slug}/`;
}

// Hugo resolves an alias without a leading slash against the directory that
// contains the page, so "blog/2013/07/29/first-post" on
// /2013/07/29/first-post/ is published at
// /2013/07/29/blog/2013/07/29/first-post/ (observed on the gh-pages branch).
export function hugoAliasPath(alias, pagePath) {
  if (alias.startsWith('/')) return withTrailingSlash(alias);
  const parent = pagePath.replace(/[^/]+\/$/, '');
  return withTrailingSlash(parent + alias);
}

// Taxonomy term -> URL segment, matching what Hugo's urlize produced for the
// terms in use: lower-cased, spaces to hyphens, "/" kept as a path separator
// ("HTTP/2" -> /tags/http/2/). Terms differing only in case share a page.
export function urlize(term) {
  return term.trim().toLowerCase().replace(/\s+/g, '-');
}

// Redirect pages the Hugo site publishes, as { from: to } paths.
//   - every alias, at the path Hugo resolved it to
//   - with `octopress`, also the alias as a root path (/blog/2013/...):
//     the aliases are written without a leading slash, so Hugo published
//     them under the post's directory and the Octopress URL itself is 404
//   - "page/1/" of every paginated list, which Hugo points at the list
export function legacyRedirects(posts, { octopress }) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const p of posts) {
    for (const alias of p.data.aliases ?? []) {
      out[hugoAliasPath(alias, p.path)] = p.path;
      if (octopress) out[withTrailingSlash(`/${alias.replace(/^\/+/, '')}`)] = p.path;
    }
  }
  const lists = ['/', '/posts/'];
  for (const key of ['tags', 'categories']) {
    const terms = new Set(posts.flatMap((p) => (p.data[key] ?? []).map(urlize)));
    for (const t of terms) lists.push(`/${key}/${t}/`);
  }
  for (const l of lists) out[`${l}page/1/`] = l;
  return out;
}

function withTrailingSlash(p) {
  return p.endsWith('/') || /\.[a-z0-9]+$/i.test(p) ? p : `${p}/`;
}

export function readPosts(dir = POSTS_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((file) => {
      const text = readFileSync(join(dir, file), 'utf8');
      const fm = splitFrontmatter(text);
      const slug = basename(file, '.md');
      const path = permalinkPath(slug, fm.data.date);
      return { file: join(dir, file), slug, text, path, ...fm };
    });
}
