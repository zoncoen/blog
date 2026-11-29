// Plain-text helpers for HTML produced by the Markdown renderer.

// Covers the named entities the renderer and src/lib/embeds.ts emit (amp,
// lt, gt, quot, mdash) and a few common ones; an unknown one stays as written.
const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
};

const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === '#'
      ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : (ENTITIES[e] ?? m),
  );

/**
 * Text content of an HTML fragment, whitespace collapsed. Footnote
 * references are dropped. Block boundaries become spaces; inline tags vanish,
 * so Japanese text around a link stays unspaced.
 */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<sup\b[\s\S]*?<\/sup>/g, '')
      .replace(/<\/?(?:p|br|li|ul|ol|h[1-6]|div|blockquote|pre|figure|figcaption|table|tr|td|th)\b[^>]*>/g, ' ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cuts at `max` code points and appends an ellipsis when anything was cut. */
export function truncate(text: string, max: number): string {
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max).join('').trimEnd()}…` : text;
}
