// Full-page screenshots of representative pages, for comparing the Hugo site
// with the Astro rebuild under the same conditions.
//
// Usage:
//   node scripts/screenshot.mjs (--base <url> | --dir <built site>) --out <dir>
//     [--schemes light,dark] [--viewports desktop,mobile] [--pages /a/,/b/]
//     [--max-height <css px>]   crop a full-page shot to its top part
//
// --dir serves a built site (e.g. dist/) on an ephemeral localhost port for
// the duration of the run.
//
// Drives the locally installed Google Chrome through playwright-core
// (no browser download). Chrome needs to create sockets, so this does not run
// inside the Claude Code sandbox.

import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

// Posts that each exercise one migration concern: first-post (TOML
// frontmatter, an alias), chezmoi (mixed Japanese, English, code and lists),
// rtx-3070-ti (relref, figure, images), migrate-to-hugo (escaped shortcodes),
// cli-toml-processor-with-goyacc (long code), isucon3-final (raw HTML Hugo
// dropped); plus the list, tag and 404 layouts.
export const REPRESENTATIVE_PAGES = [
  '/',
  '/2022/01/26/chezmoi/',
  '/2022/05/19/rtx-3070-ti/',
  '/2013/07/29/first-post/',
  '/2017/12/02/migrate-to-hugo/',
  '/2013/11/14/isucon3-final/',
  '/2015/12/22/cli-toml-processor-with-goyacc/',
  '/tags/go/',
  '/404.html',
];

const VIEWPORTS = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const { values } = parseArgs({
  options: {
    base: { type: 'string' },
    dir: { type: 'string' },
    viewports: { type: 'string', default: 'desktop,mobile' },
    out: { type: 'string' },
    schemes: { type: 'string', default: 'light' },
    pages: { type: 'string' },
    'max-height': { type: 'string' },
  },
});
if (!(values.base || values.dir) || !values.out) {
  console.error('--out and one of --base or --dir are required');
  process.exit(2);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml',
};

let server;
if (values.dir) {
  const root = values.dir;
  server = createServer((req, res) => {
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (p.endsWith('/')) p += 'index.html';
    const file = join(root, p);
    if (!file.startsWith(normalize(root)) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  values.base = `http://127.0.0.1:${server.address().port}/`;
}
const pages = values.pages ? values.pages.split(',') : REPRESENTATIVE_PAGES;
mkdirSync(values.out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const scheme of values.schemes.split(',')) {
    for (const name of values.viewports.split(',')) {
      const opts = VIEWPORTS[name];
      const context = await browser.newContext({ ...opts, colorScheme: scheme });
      const page = await context.newPage();
      for (const path of pages) {
        const res = await page.goto(new URL(path, values.base).href, { waitUntil: 'networkidle' });
        const slug =
          path === '/'
            ? 'home'
            : path
                .replace(/^\/|\/$/g, '')
                .split('/')
                .pop()
                .replace(/\.html$/, '');
        const file = join(values.out, `${slug}--${name}--${scheme}.jpg`);
        const maxHeight = Number(values['max-height']);
        const clip = maxHeight
          ? {
              x: 0,
              y: 0,
              width: opts.viewport.width,
              // The callback runs in the page, where document exists.
              // eslint-disable-next-line no-undef
              height: Math.min(maxHeight, await page.evaluate(() => document.documentElement.scrollHeight)),
            }
          : undefined;
        await page.screenshot({ path: file, fullPage: true, clip, type: 'jpeg', quality: 70 });
        console.log(`${res?.status()} ${file}`);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  server?.close();
}
