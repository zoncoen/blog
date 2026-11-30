// Rewrites Hugo- and Octopress-specific syntax in a post body into plain
// Markdown/HTML before Astro renders it. The files under content/posts are
// never modified; this runs in memory on every build.
//
// Every rule here exists because some post in content/posts uses that syntax. A body that contains none of it passes through
// byte for byte, so prose is never touched.

import { amazonProduct, type Product, type QuotedPost, quotedPost, speakerDeck, youtube } from '../embeds.ts';

export type Tweet = QuotedPost;

export interface TransformContext {
  /** Maps a relref target such as "/posts/build-windows-pc.md" to its permalink path. */
  relref(target: string): string;
  tweets: Record<string, Tweet>;
  /** Product titles by ASIN, for the Amazon Associates iframes. */
  products: Record<string, Product>;
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const attr = (params: string, name: string) => params.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? null;

// Hugo expands shortcodes before Markdown, so they are rewritten everywhere,
// fenced code included. `{{</* x */>}}` is Hugo's escape for printing a
// shortcode literally (migrate-to-hugo.md shows one inside a code block);
// it is protected first so the rules below do not expand it.
const ESCAPED = /\{\{([<%])\/\*\s*([\s\S]*?)\s*\*\/([>%])\}\}/g;

export function transformHugoBody(body: string, ctx: TransformContext): string {
  const escaped: string[] = [];
  let out = body.replace(ESCAPED, (_, open: string, inner: string, close: string) => {
    escaped.push(`{{${open} ${inner} ${close}}}`);
    return `\u0000ESCAPED${escaped.length - 1}\u0000`;
  });

  // {{< highlight go >}} ... {{< /highlight >}} -> a fenced code block in the
  // same language. Options after the language (linenos etc.) are not used by
  // any post. A fence longer than any backtick run inside keeps the code intact.
  out = out.replace(
    /\{\{<\s*highlight\s+([\w+-]+)[^>]*>\}\}\r?\n?([\s\S]*?)\r?\n?\{\{<\s*\/highlight\s*>\}\}/g,
    (_, lang: string, code: string) => {
      const longest = Math.max(2, ...[...code.matchAll(/`+/g)].map((m) => m[0].length));
      const fence = '`'.repeat(longest + 1);
      return `${fence}${lang}\n${code}\n${fence}`;
    },
  );

  // {{<figure src="..." alt="...">}} -> the same <figure> Hugo's built-in
  // shortcode emits for src/alt (no post sets title or caption), plus
  // loading="lazy".
  out = out.replace(/\{\{<\s*figure\b([^>]*?)\s*>\}\}/g, (_, params: string) => {
    const src = attr(params, 'src');
    if (!src) throw new Error(`figure without src: ${params}`);
    const alt = attr(params, 'alt') ?? '';
    return `<figure><img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}" loading="lazy"></figure>`;
  });

  out = out.replace(/\{\{<\s*relref\s+"([^"]+)"\s*>\}\}/g, (_, target: string) => ctx.relref(target));

  // Tweets are rendered from the text recorded off the deployed site, without
  // X's widgets.js: the post stays readable if the tweet or the API is gone.
  out = out.replace(/\{\{<\s*tweet\b([^>]*?)\s*>\}\}/g, (_, params: string) => {
    const id = attr(params, 'id');
    const t = id ? ctx.tweets[id] : undefined;
    if (!t) throw new Error(`tweet ${id} has no recorded text; run scripts/legacy/extract-tweets.mjs`);
    return quotedPost(t);
  });

  out = out.replace(/\{\{<\s*youtube\s+(?:id=")?([\w-]+)"?\s*>\}\}/g, (_, id: string) => youtube(id));

  // Octopress links that Hugo printed as literal text:
  // ({{ root_url }}/blog/2013/11/12/slug) -> (/2013/11/12/slug/).
  // The /blog/ prefix was the Octopress permalink; the Hugo permalink drops it.
  out = out.replace(
    /\(\{\{\s*root_url\s*\}\}\/+blog\/(\d{4})\/(\d{2})\/(\d{2})\/([\w.-]+?)\/?\)/g,
    (_, y: string, m: string, d: string, slug: string) => `(/${y}/${m}/${d}/${slug}/)`,
  );

  // Amazon Associates iframes (rcm-fe.amazon-adsystem.com) become a product
  // card carrying the same ASIN and associate tag. Amazon retired these
  // "text and image" links (reported for 2023-11-30); in 2026-11 the host
  // had no address record in public DNS, so the frame renders blank.
  out = out.replace(/<iframe\b[^>]*\bsrc="[^"]*amazon-adsystem\.com[^"]*"[^>]*><\/iframe>/g, (iframe) => {
    const src = iframe.match(/\bsrc="([^"]*)"/)![1].replace(/&amp;/g, '&');
    const q = new URLSearchParams(src.split('?')[1] ?? '');
    const asin = q.get('asins');
    if (!asin) throw new Error(`amazon iframe without asins: ${src}`);
    return amazonProduct(asin, ctx.products[asin], q.get('t'));
  });

  // Speaker Deck's embed.js becomes the same player as a plain iframe.
  out = out.replace(/<script\b[^>]*class="speakerdeck-embed"[^>]*><\/script>/g, (script) => {
    const id = attr(script, 'data-id');
    if (!id) throw new Error(`speakerdeck embed without data-id: ${script}`);
    return speakerDeck(id, Number(attr(script, 'data-ratio') ?? 4 / 3));
  });

  // The placeholders made at the top are delimited by NUL on purpose.
  // eslint-disable-next-line no-control-regex
  return out.replace(/\u0000ESCAPED(\d+)\u0000/g, (_, i: string) => escaped[Number(i)]);
}

/**
 * Returns the part before Hugo's summary divider `<!--more-->` (null without
 * one) and the input unchanged as `body`. Works on Markdown and on rendered
 * HTML, where the renderer keeps the divider as a comment.
 */
export function splitSummary(body: string): { summary: string | null; body: string } {
  const i = body.indexOf('<!--more-->');
  return i < 0 ? { summary: null, body } : { summary: body.slice(0, i), body };
}
