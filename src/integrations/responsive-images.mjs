// Gives every local image in the built pages its intrinsic size, and every
// JPEG and PNG WebP copies in srcset: one at the column width and one at
// twice that, each capped at the original's width. GIFs (some animated) keep
// only the original.
//
// The original file stays at its URL and remains the `src`: links to it,
// the feeds, and browsers that ignore srcset keep working. Only dist/ is written;
// static/ is never touched.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/** Target widths of the copies: the 700px column at 1x and 2x. */
export const WIDTHS = [700, 1400];
/** Matches the column: full width minus the 16px gutters below 732px. */
export const SIZES = '(min-width: 732px) 700px, calc(100vw - 32px)';
const OUT_DIR = '_img';
const RASTER = /\.(?:jpe?g|png)$/i;

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );

const attrOf = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

/**
 * Size and copies of one image, read from the built site. EXIF orientation 5-8
 * swaps width and height; the copies are rotated upright.
 */
async function describe(dist, src, cacheDir) {
  const file = join(dist, decodeURI(src));
  const input = readFileSync(file);
  const meta = await sharp(input).metadata();
  const swap = (meta.orientation ?? 1) >= 5;
  const width = swap ? meta.height : meta.width;
  const height = swap ? meta.width : meta.height;
  const hash = createHash('sha256').update(input).digest('hex').slice(0, 12);
  const base = src.split('/').pop().replace(/\.[^.]+$/, '');
  const copies = [];
  if (RASTER.test(src)) {
    // PNGs here are screenshots with text, which needs a higher quality.
    const quality = /\.png$/i.test(src) ? 90 : 80;
    for (const w of [...new Set(WIDTHS.map((t) => Math.min(t, width)))]) {
      const name = `${base}-${hash}-${w}.webp`;
      const cached = join(cacheDir, name);
      if (!existsSync(cached)) {
        writeFileSync(cached, await sharp(input).rotate().resize({ width: w }).webp({ quality }).toBuffer());
      }
      writeFileSync(join(dist, OUT_DIR, name), readFileSync(cached));
      copies.push({ url: `/${OUT_DIR}/${name}`, w });
    }
  }
  return { width, height, copies };
}

export default function responsiveImages() {
  return {
    name: 'responsive-images',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const dist = fileURLToPath(dir);
        const cacheDir = fileURLToPath(new URL('../../node_modules/.cache/responsive-images/', import.meta.url));
        mkdirSync(cacheDir, { recursive: true });
        mkdirSync(join(dist, OUT_DIR), { recursive: true });
        const seen = new Map();
        let pages = 0;
        for (const page of walk(dist).filter((f) => f.endsWith('.html'))) {
          const html = readFileSync(page, 'utf8');
          const tags = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
          const local = tags.filter((t) => /^\/(?!\/)/.test(attrOf(t, 'src') ?? '') && !/\swidth="/.test(t));
          if (local.length === 0) continue;
          let out = html;
          for (const tag of new Set(local)) {
            const src = attrOf(tag, 'src');
            if (!seen.has(src)) seen.set(src, describe(dist, src, cacheDir));
            const { width, height, copies } = await seen.get(src);
            const srcset = copies.length
              ? ` srcset="${copies.map((c) => `${c.url} ${c.w}w`).join(', ')}" sizes="${SIZES}"`
              : '';
            const sized = tag.replace(/^<img\b/, `<img width="${width}" height="${height}"${srcset}`);
            out = out.split(tag).join(sized);
          }
          writeFileSync(page, out);
          pages++;
        }
        logger.info(`sized ${seen.size} images on ${pages} pages`);
      },
    },
  };
}
