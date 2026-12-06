# AGENTS.md

Instructions for coding agents working on this repository: the source of
the blog Degorgement, <https://blog.zoncoen.net/>. README.md covers the
commands and how to write a post; this file covers what an agent must
keep and must not do.

## What matters most

1. **Reading.** Long technical posts that mix Japanese, English, inline
   code, code blocks and images must read well on a phone and on a
   desktop, in light and dark mode. This outranks new features and new
   technology.
2. **URLs.** Every published URL keeps working: post permalinks, tag and
   category pages, feeds, the sitemap, the alias and Octopress redirects,
   and every file under `static/`.
3. **Posts as written.** The files in `content/posts/` are the author's
   text. The build adapts their Hugo-era syntax in memory and leaves the
   files unchanged.

## Two builds of one source

The live site is the Astro site (`src/`, `astro.config.mjs`).
`.github/workflows/astro.yml` checks every pull request, and on `main`
it deploys after every check passes, on each push and on a run by hand
(README, Deployment). The Hugo site (`config.toml`, `layouts/`,
`themes/`) builds the same `content/posts/` and `static/`:
`.github/workflows/gh-pages.yml` builds it on every push to `main` into
the `gh-pages` branch, to roll back to. While `gh-pages.yml` exists, a
change to a post or to `static/` must keep both builds working.

## Rules

- Do not edit, reformat or "fix" a post's text unless the owner asks for
  that exact change. This includes typos, quotes and whitespace.
- Do not rename a file in `content/posts/` or change the `date` or
  `aliases` of a published post. The permalink is
  `/YYYY/MM/DD/<file name>/`, with the date as written in the post's own
  offset, and the aliases are live redirects.
- Do not move or rename files under `static/`; they are served at the
  same paths.
- Do not deploy. Do not push to `main` or run `astro.yml` by hand
  (both deploy), and do not change GitHub Pages, DNS or repository
  settings. Work on a branch and open a pull request; the owner merges.
- Do not add React, Tailwind, a UI component library, a CMS or a
  client-side script to the pages. A new dependency needs a clear benefit
  for reading or maintenance; pin its exact version.
- Do not update a test fixture to make a test pass. The fixtures in
  `test/fixtures/` are snapshots of the Hugo site, taken while it was
  live. A change that alters URLs or post text needs the owner's
  approval, and an intended difference in post text is listed with its
  reason in `test/fixtures/expected-text-diff.json`.
- Do not commit `docs/`. It holds the owner's working notes and plans.
- Write commit messages and pull request text in English.

## Where things are

| Path | What it holds |
| --- | --- |
| `scripts/legacy/hugo-source.mjs` | Reads `content/posts/`: frontmatter, drafts, permalinks, alias redirects. A change here changes URLs. |
| `src/lib/legacy/transform.ts` | Rewrites Hugo shortcodes and Octopress links into Markdown and HTML, in memory. |
| `src/lib/ogp.ts` | Draws each post's OGP card at build time (Satori), served at `/og/<slug>.png`; the fonts are in `src/assets/ogp/`. |
| `src/lib/embeds.ts` | Markup for embedded content (YouTube, Speaker Deck, quoted posts on X, Amazon product cards). |
| `src/data/` | Recorded data the build needs: tweet text and Amazon product titles. |
| `src/integrations/responsive-images.mjs` | After the build, gives local images their size and JPEGs and PNGs WebP copies. |
| `src/styles/` | All CSS: colors in `global.css`, font families in `fonts.css`, both as custom properties. |
| `test/` | Unit tests, and migration tests that compare `dist/` with snapshots of the Hugo site. |
| `scripts/screenshot.mjs` | Full-page screenshots of representative pages, for visual review. |
| `scripts/check-live.mjs` | Compares the live site with a deployed copy, after a deploy or a rollback. |

## Checking a change

Run `npm run check` before you say a change is done. It checks the
formatting, lints the code, type-checks, builds the site and runs the
tests, which is what CI runs on a pull request. For a change to layout or CSS, also take
screenshots of the representative pages on desktop and mobile, light
and dark, and look at them:

```sh
npm run build
npm run screenshot -- --dir dist --out <dir> --schemes light,dark
```

The screenshot script drives the locally installed Google Chrome.
