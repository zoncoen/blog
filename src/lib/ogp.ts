// The OGP card (1200×630 PNG) of a post or of the site, drawn by Satori at
// build time. The panel, text, muted and accent colors are the light palette
// of src/styles/global.css; the frame is a light grey picked for the card.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadDefaultJapaneseParser } from 'budoux';
import satori from 'satori';
import sharp from 'sharp';

export const WIDTH = 1200;
export const HEIGHT = 630;

const COLOR = {
  frame: '#e6e7e2',
  panel: '#fafaf8',
  text: '#222421',
  muted: '#646864',
  accent: '#47604f',
};

// Satori needs one complete font per weight. The subset files that the site
// serves (@fontsource) each hold a slice of the glyphs; passed together, Satori
// drew every glyph in the regular weight and misplaced the lines.
// The path is from the repository root, where the build and the tests run: the
// build bundles this module elsewhere, so import.meta.url would not find it.
// IBM Plex Sans JP 3.0.0 (fonts/complete/woff2/hinted of @ibm/plex-sans-jp),
// copied here with its license: the npm package runs IBM's telemetry on install.
const FONT_DIR = 'src/assets/ogp';
const FONTS = [
  {
    name: 'Plex',
    weight: 400 as const,
    style: 'normal' as const,
    data: readFileSync(join(FONT_DIR, 'IBMPlexSansJP-Regular.woff2')),
  },
  {
    name: 'Plex',
    weight: 600 as const,
    style: 'normal' as const,
    data: readFileSync(join(FONT_DIR, 'IBMPlexSansJP-SemiBold.woff2')),
  },
];

export const TITLE = {
  maxWidth: 820,
  lineHeight: 1.36,
  sizes: { max: 76, min: 48, step: 2 },
  maxLines: 3,
};
const MAX_TAGS = 4;

interface Element {
  type: string;
  key?: string;
  props: Record<string, unknown>;
}
type SatoriInput = Parameters<typeof satori>[0];

const el = (
  type: string,
  style: Record<string, unknown>,
  children?: unknown,
  props: Record<string, unknown> = {},
): Element => ({
  type,
  props: { ...props, style, children },
});

const parser = loadDefaultJapaneseParser();

// After a space only when a Latin letter or a digit follows: a break before
// Japanese text would start a line with a particle ("Inbox と") or split a word
// from its counter ("2019 年") or its suffix ("macOS 上で").
const SPLIT = /(?<=\s)(?=[A-Za-z0-9])/;
const SPLIT_HYPHENS = /(?<=\s)(?=[A-Za-z0-9])|(?<=-)/;

/**
 * Splits a title into the pieces a line may break between: BudouX phrases,
 * then at a space followed by a Latin letter or a digit inside a phrase
 * ("Alfred Workflow を" is one phrase). With `hyphens`, also after every
 * hyphen in the title. A space stays at the end of the piece before it, so no
 * line but the first starts with a space.
 */
export function pieces(title: string, { hyphens = false } = {}): string[] {
  const out: string[] = [];
  for (const phrase of parser.parse(title)) {
    for (const piece of phrase.split(hyphens ? SPLIT_HYPHENS : SPLIT)) {
      const lead = /^\s*/.exec(piece)?.[0] ?? '';
      if (lead && out.length > 0) out[out.length - 1] += lead;
      const rest = out.length > 0 ? piece.slice(lead.length) : piece;
      if (rest) out.push(rest);
    }
  }
  return out;
}

// Each piece is a flex item that never wraps inside, so lines break only between
// pieces. Its trailing whitespace is a span of its own, so layout() can tell where
// the letters end.
const pieceElement = (part: string, i: number): Element => {
  const [, text, space] = /^(.*?)(\s*)$/s.exec(part) ?? [part, part, ''];
  const children = [
    ...(text ? [{ ...el('span', { whiteSpace: 'pre' }, text), key: `text-${i}` }] : []),
    ...(space ? [el('span', { whiteSpace: 'pre' }, space)] : []),
  ];
  return { ...el('div', { display: 'flex', flexShrink: 0 }, children), key: `piece-${i}` };
};

const titleElement = (parts: string[], size: number): Element => ({
  ...el(
    'div',
    {
      display: 'flex',
      flexWrap: 'wrap',
      maxWidth: TITLE.maxWidth,
      fontSize: size,
      fontWeight: 600,
      lineHeight: TITLE.lineHeight,
      color: COLOR.text,
    },
    parts.map(pieceElement),
  ),
  key: 'title',
});

/**
 * The height of the title box at a size, and for each piece the right edge of
 * its letters (`rights`, 0 for a piece of whitespace only) and of the piece
 * with its trailing whitespace (`ends`), in px from the left of the box.
 */
export async function layout(
  parts: string[],
  size: number,
): Promise<{ height: number; rights: number[]; ends: number[] }> {
  let height = 0;
  const rights: number[] = parts.map(() => 0);
  const ends: number[] = parts.map(() => 0);
  const index = (key: unknown, prefix: string) => Number(String(key).slice(prefix.length));
  await satori(
    el('div', { display: 'flex', width: 2 * TITLE.maxWidth }, titleElement(parts, size)) as unknown as SatoriInput,
    {
      width: 2 * TITLE.maxWidth,
      height: 1000,
      fonts: FONTS,
      onNodeDetected: (node) => {
        if (node.key === 'title') height = node.height;
        else if (String(node.key).startsWith('text-')) rights[index(node.key, 'text-')] = node.left + node.width;
        else if (String(node.key).startsWith('piece-')) ends[index(node.key, 'piece-')] = node.left + node.width;
      },
    },
  );
  return { height, rights, ends };
}

/** How many lines the pieces take at a size, and whether any letters stick out of the title box. */
export async function measure(parts: string[], size: number): Promise<{ lines: number; overflow: boolean }> {
  const { height, rights } = await layout(parts, size);
  // Trailing whitespace may hang past the edge, as it does in a browser.
  const overflow = rights.some((right) => right > TITLE.maxWidth);
  return { lines: Math.round(height / (size * TITLE.lineHeight)), overflow };
}

export interface Fit {
  size: number;
  lines: number;
  parts: string[];
}

/**
 * The largest title size, from 76px down to 48px, at which the title fits in
 * three lines with no piece sticking out. A title too long for that keeps
 * 48px and takes more lines. When a piece is too wide even at 48px, the title
 * may also break after every hyphen.
 */
export async function fitTitle(title: string): Promise<Fit> {
  const { max, min, step } = TITLE.sizes;
  const sizes: number[] = [];
  for (let s = max; s >= min; s -= step) sizes.push(s);
  let parts = pieces(title);
  const atMin = await measure(parts, min);
  if (atMin.overflow) parts = pieces(title, { hyphens: true });
  const floor = atMin.overflow ? await measure(parts, min) : atMin;
  let best: Fit = { size: min, lines: floor.lines, parts };
  if (floor.lines > TITLE.maxLines) return best;
  // Lines and overflow only grow with the size: search for the largest size that fits.
  let lo = 0;
  let hi = sizes.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const { lines, overflow } = await measure(parts, sizes[mid]);
    if (lines <= TITLE.maxLines && !overflow) {
      best = { size: sizes[mid], lines, parts };
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return best;
}

// Bubbles in panel coordinates (1144×574): [x, y, radius], largest at the top.
const PANEL = { width: WIDTH - 56, height: HEIGHT - 56 };
const BUBBLES: [number, number, number][] = [
  [PANEL.width - 92, 92, 40],
  [PANEL.width - 150, 168, 22],
  [PANEL.width - 60, 214, 28],
  [PANEL.width - 118, 292, 15],
  [PANEL.width - 54, 338, 11],
  [PANEL.width - 140, 380, 8],
  [PANEL.width - 86, 412, 5],
  [PANEL.width - 120, 440, 3],
];

const svgEl = (type: string, props: Record<string, unknown>): Element => ({ type, props });

function bubbles(): Element {
  const children: Element[] = [];
  BUBBLES.forEach(([x, y, r], i) => {
    const t = 1 - i / (BUBBLES.length - 1);
    children.push(
      svgEl('circle', {
        cx: x,
        cy: y,
        r,
        fill: 'none',
        stroke: COLOR.accent,
        'stroke-width': r > 10 ? 2.25 : 1.75,
        opacity: 0.45 + t * 0.45,
      }),
    );
    if (r > 8) {
      // A highlight: a short arc at the upper left, where light catches the bubble.
      const k = r * 0.62;
      const at = (deg: number) => [x + k * Math.cos((deg * Math.PI) / 180), y + k * Math.sin((deg * Math.PI) / 180)];
      const [x0, y0] = at(200);
      const [x1, y1] = at(250);
      children.push(
        svgEl('path', {
          d: `M${x0.toFixed(1)},${y0.toFixed(1)} A${k.toFixed(1)},${k.toFixed(1)} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}`,
          fill: 'none',
          stroke: COLOR.accent,
          'stroke-width': 2,
          'stroke-linecap': 'round',
          opacity: 0.9,
        }),
      );
    }
  });
  return {
    type: 'svg',
    props: {
      width: PANEL.width,
      height: PANEL.height,
      viewBox: `0 0 ${PANEL.width} ${PANEL.height}`,
      style: { position: 'absolute', left: 0, top: 0 },
      children,
    },
  };
}

// The site mark next to the site name: three bubbles.
const mark = (): Element => ({
  type: 'svg',
  props: {
    width: 30,
    height: 30,
    viewBox: '0 0 30 30',
    children: [
      svgEl('circle', { cx: 11, cy: 19, r: 8, fill: 'none', stroke: COLOR.accent, 'stroke-width': 2.5 }),
      svgEl('circle', { cx: 21, cy: 8, r: 5, fill: 'none', stroke: COLOR.accent, 'stroke-width': 2.5 }),
      svgEl('circle', { cx: 24, cy: 20, r: 2.5, fill: COLOR.accent }),
    ],
  },
});

export interface Card {
  /** The site name, shown above the title unless it is the title. */
  site: string;
  title: string;
  /** Who wrote it, shown at the bottom right. */
  author: string;
  /** YYYY-MM-DD, after the author. */
  date?: string;
  tags?: string[];
}

/** Renders the card as a 1200×630 PNG. */
export async function renderCard({ site, title, author, date, tags = [] }: Card): Promise<Buffer> {
  const { size, parts } = await fitTitle(title);
  const chips = tags.slice(0, MAX_TAGS).map((tag) =>
    el(
      'div',
      {
        border: `2px solid ${COLOR.accent}`,
        borderRadius: 999,
        padding: '2px 16px',
        fontSize: 22,
        fontWeight: 600,
        color: COLOR.accent,
      },
      tag,
    ),
  );
  const card = el(
    'div',
    { width: WIDTH, height: HEIGHT, display: 'flex', background: COLOR.frame, fontFamily: 'Plex' },
    el(
      'div',
      {
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        margin: 28,
        padding: '64px 80px 56px',
        borderRadius: 22,
        background: COLOR.panel,
      },
      [
        bubbles(),
        site === title
          ? null
          : el(
              'div',
              { display: 'flex', alignItems: 'center', gap: 14, fontSize: 28, fontWeight: 600, color: COLOR.accent },
              [mark(), site],
            ),
        el('div', { display: 'flex', marginTop: site === title ? 0 : 44 }, titleElement(parts, size)),
        el(
          'div',
          { display: 'flex', alignItems: 'center', gap: 18, marginTop: 'auto', fontSize: 26, color: COLOR.muted },
          [...chips, el('div', { flexGrow: 1 }), el('div', {}, date ? `${author} · ${date}` : author)],
        ),
      ],
    ),
  );
  const svg = await satori(card as unknown as SatoriInput, { width: WIDTH, height: HEIGHT, fonts: FONTS });
  return sharp(Buffer.from(svg)).png().toBuffer();
}
