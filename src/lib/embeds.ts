// HTML for content embedded from other services. Every post reaches these
// through one function per service, so a change of markup or of a service's
// URL scheme is made here once; their styles are in src/styles/global.css.
//
// No service's script runs in the page itself. The player iframes (YouTube,
// Speaker Deck) run the service's code inside the frame, and load only when
// the reader scrolls near them (loading="lazy").

export interface QuotedPost {
  lang: string | null;
  /** Post text as HTML, recorded from the source (links kept). */
  html: string;
  name: string;
  user: string;
  url: string;
  date: string;
}

export interface Product {
  title: string;
}

const escapeAttr = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * A post on X (Twitter), rendered from its recorded text instead of X's
 * widgets.js, so it stays readable after the post or the API is gone.
 */
export function quotedPost(p: QuotedPost): string {
  const lang = p.lang ? ` lang="${escapeAttr(p.lang)}"` : '';
  return (
    `<blockquote class="embedded-post" cite="${escapeAttr(p.url)}">` +
    `<p${lang}>${p.html}</p>` +
    `<footer>&mdash; ${escapeText(p.name)} (@${escapeText(p.user)}) <a href="${escapeAttr(p.url)}">${escapeText(p.date)}</a></footer>` +
    `</blockquote>`
  );
}

export function youtube(id: string): string {
  return (
    `<div class="embedded-video"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}" ` +
    `title="YouTube video" loading="lazy" allowfullscreen></iframe></div>`
  );
}

/** Slides on Speaker Deck, in the official player. `ratio` is width / height. */
export function speakerDeck(id: string, ratio: number): string {
  if (!/^[0-9a-f]+$/.test(id)) throw new Error(`not a Speaker Deck id: ${id}`);
  if (!(ratio > 0)) throw new Error(`Speaker Deck ratio must be positive: ${ratio}`);
  const player = `https://speakerdeck.com/player/${id}`;
  return (
    `<figure class="embedded-slides">` +
    `<iframe src="${player}" title="Speaker Deck のスライド" loading="lazy" allowfullscreen ` +
    `style="aspect-ratio: ${Number(ratio.toFixed(4))}"></iframe>` +
    `<figcaption><a href="${player}">Speaker Deck で開く</a></figcaption>` +
    `</figure>`
  );
}

/**
 * An Amazon.co.jp product as a link card. The title comes from
 * src/data/amazon-products.json; the card loads nothing from Amazon.
 */
export function amazonProduct(asin: string, product: Product | undefined, tag: string | null): string {
  if (!/^[A-Z0-9]{10}$/.test(asin)) throw new Error(`not an ASIN: ${asin}`);
  if (!product) throw new Error(`no title for ASIN ${asin}; add it to src/data/amazon-products.json`);
  const href = `https://www.amazon.co.jp/dp/${asin}${tag ? `?tag=${encodeURIComponent(tag)}` : ''}`;
  return (
    `<a class="product-card" href="${escapeAttr(href)}">` +
    `<span class="product-card-title">${escapeText(product.title)}</span>` +
    `<span class="product-card-store">Amazon.co.jp</span>` +
    `</a>`
  );
}
