// HTML -> comparable text lines, for checking that migrated posts keep every
// word the Hugo site showed. Markup differences (Chroma vs Shiki spans,
// minified attributes, <budoux-ja> wrappers) disappear; each block element
// becomes its own line and whitespace inside a line is collapsed.

const NAMED = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  mldr: '…',
  copy: '©',
  laquo: '«',
  raquo: '»',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const BLOCK =
  /<\/?(?:p|div|h[1-6]|li|ul|ol|pre|blockquote|figure|figcaption|table|thead|tbody|tr|td|th|hr|br|section|footer|dl|dt|dd)\b[^>]*>/gi;

export function htmlToLines(html) {
  const text = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    // Code keeps its own line breaks.
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, (pre) => `\n${pre.replace(/<[^>]+>/g, '')}\n`)
    .replace(BLOCK, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** The article body of a page on the deployed Hugo site. */
export function hugoPostBody(html) {
  const m = html.match(/<section id=js-article class=p-article__body>([\s\S]*?)<\/section><footer>/);
  if (!m) throw new Error('Hugo article body not found');
  return m[1];
}

/** The article body of a page built by Astro (src/pages/[year]/…/[slug].astro). */
export function astroPostBody(html) {
  const m = html.match(/<div class="post-body"[^>]*>([\s\S]*?)<\/div>\s*<\/article>/);
  if (!m) throw new Error('Astro article body not found');
  return m[1];
}
