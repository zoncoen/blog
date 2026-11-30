// Compares the live site with a directory holding the files it should serve:
// every file must come back with status 200 and the same bytes, every URL of
// the Hugo site (test/fixtures/legacy-urls.txt) must answer 200, and a page
// that does not exist must answer 404. Run it after a deploy or a rollback,
// against what was deployed: the `github-pages` artifact of the deploy run, or
// the `gh-pages` branch. A local `dist/` can hold files CI never builds (an
// untracked .DS_Store under static/, say).
//
//   node scripts/check-live.mjs <dir> [--site https://blog.zoncoen.net]
//
// GitHub Pages answers with `Cache-Control: max-age=600`, so for up to ten
// minutes after a deploy a cache can still serve the previous files.

import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const LEGACY_URLS = new URL('../test/fixtures/legacy-urls.txt', import.meta.url);

/** @returns {string[]} the paths of the Hugo site's pages, feeds and redirects */
export function legacyUrls() {
  return readFileSync(LEGACY_URLS, 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('\t')[0]);
}

/**
 * The URL path that serves a file of the site: `a/index.html` is `/a/`.
 * @param {string} rel the file's path relative to the site's root
 */
export function urlPath(rel) {
  const path = '/' + rel.split(sep).join('/');
  return path.endsWith('/index.html') ? path.slice(0, -'index.html'.length) : path;
}

/**
 * @param {object} options
 * @param {string} options.dir the files the site should serve
 * @param {string} options.site the site's origin, without a trailing slash
 * @param {string[]} [options.pages] paths that must answer 200 whether or not `dir` holds them
 * @param {typeof fetch} [options.fetchImpl]
 * @returns {Promise<{checked: number, problems: {path: string, problem: string}[]}>}
 */
export async function checkLive({ dir, site, pages = legacyUrls(), fetchImpl = fetch }) {
  /** @type {Map<string, string | null>} path → the file it must serve, or null for status only */
  const expected = new Map();
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    expected.set(urlPath(relative(dir, file)), file);
  }
  // An empty dir is a download or an unpack that failed; it would pass.
  if (expected.size === 0) throw new Error(`${dir} holds no files`);
  for (const path of pages) if (!expected.has(path)) expected.set(path, null);
  const missing = `/check-live-${Date.now()}-no-such-page/`;

  /** @type {{path: string, problem: string}[]} */
  const problems = [];
  // Paths are as written on disk (`a b/`, not `a%20b/`); `?` and `#` are part of
  // a file name, not a query or a fragment.
  const get = (path) => fetchImpl(site + encodeURI(path).replace(/[?#]/g, encodeURIComponent), { redirect: 'manual' });

  const queue = [...expected];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const [path, file] = item;
      try {
        const res = await get(path);
        if (res.status !== 200) {
          const location = res.headers.get('location');
          problems.push({ path, problem: `status ${res.status}${location ? ` to ${location}` : ''}` });
        } else if (file && !Buffer.from(await res.arrayBuffer()).equals(readFileSync(file))) {
          problems.push({ path, problem: 'served bytes differ from the file' });
        }
      } catch (e) {
        problems.push({ path, problem: `request failed: ${e.message}` });
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));

  try {
    const res = await get(missing);
    if (res.status !== 404) problems.push({ path: missing, problem: `status ${res.status}, not 404` });
  } catch (e) {
    problems.push({ path: missing, problem: `request failed: ${e.message}` });
  }

  problems.sort((a, b) => a.path.localeCompare(b.path));
  return { checked: expected.size + 1, problems };
}

// realpath: run by a path through a symlink (/tmp on macOS), the script must still run.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { site: { type: 'string', default: 'https://blog.zoncoen.net' } },
  });
  if (positionals.length !== 1) {
    console.error('usage: node scripts/check-live.mjs <dir> [--site <origin>]');
    process.exit(2);
  }
  const { checked, problems } = await checkLive({ dir: positionals[0], site: values.site.replace(/\/+$/, '') });
  for (const { path, problem } of problems) console.log(`${path}\t${problem}`);
  console.log(`checked ${checked} URLs on ${values.site}: ${problems.length} problems`);
  process.exit(problems.length > 0 ? 1 : 0);
}
