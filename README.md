# Degorgement

The source of the blog Degorgement, <https://blog.zoncoen.net/>.

Posts are Markdown files in `content/posts/`. The site is being rebuilt
with [Astro](https://astro.build/) (`src/`). Until the switch-over, the
live site is still built by Hugo and published from the `gh-pages`
branch; see [Deployment](#deployment).

## Requirements

- Node.js 24.18 or later
- For the OGP card of a new post: Go, to install
  [tcardgen](https://github.com/zoncoen/tcardgen) (`make tools`)
- To build the Hugo site locally: Hugo 0.151.0 and the theme submodule
  (`git submodule update --init`)

## Commands

```sh
npm ci                  # install the exact dependencies in package-lock.json
npm run dev             # serve the site with live reload at http://localhost:4321/
npm run build           # build the site into dist/
npm run preview         # serve dist/ at http://localhost:4321/
npm test                # run the tests against dist/ (build first)
npm run check           # what CI runs: format check, type check, build, tests
npm run format          # format the code with Prettier
npm run screenshot -- --dir dist --out <dir>   # screenshots of representative pages
npm run check:live -- <dir>                     # compare the live site with a deployed copy
```

## Writing a post

Until the switch-over, posts reach readers through the Hugo build, while
`npm run dev` and the pull request preview show the Astro build. The
steps below say where the two differ.

1. Create `content/posts/<slug>.md`. The file name becomes the last part
   of the URL, and the date the rest: a post `chezmoi.md` dated
   2022-01-26 is published at `/2022/01/26/chezmoi/`.

   ```yaml
   ---
   title: "Title of the post"
   date: 2026-11-29T21:00:00+09:00
   author: zoncoen
   tags: [go, testing]
   categories: [programming]
   draft: true
   ---
   ```

   Fill in every field shown. The Astro build requires `title`, `date`
   (a full timestamp with its offset) and `author`, and `make ogp`
   (step 4) also needs `tags` and `categories`. `draft` takes `true`
   or `false` only, and keys are plain names (no YAML tags, aliases or
   merge keys); anything else, or a `published` key, stops the Astro
   build and names the file. Both builds leave a draft out, `npm run dev` included;
   remove the `draft` line to see the post and to publish it. The live Hugo build
   also holds back a post dated in the future until a build after that
   date. The Astro build publishes it at once.

2. Write the post in Markdown. Text before `<!--more-->` is the summary
   on the home page and in the feeds. Without it, the Astro build uses
   the first paragraph, and Hugo makes a summary of its own.

3. Put images in `static/images/` and link them by their path from the
   site root, such as `![alt](/images/2026/11/photo.jpg)`. The Astro
   build adds the width and height of each image, and gives every JPEG
   and PNG WebP copies that browsers choose by screen width; the
   original stays at its URL.

4. Generate the OGP card: stage the post with `git add`, then run
   `make ogp` before you commit. It writes `static/ogp/<slug>.png` for
   every post that differs from the last commit, staged or not; a new
   file that is not staged is skipped. The tests fail for a published
   post without its card, and Hugo's `make lint` for any post.

5. Run `npm run check`, then look at the post with `npm run dev`.

Code blocks are fenced with the language name (` ```go `). Embeds work
as follows:

- YouTube: `{{< youtube VIDEO_ID >}}`
- Speaker Deck: the embed code Speaker Deck gives, an `<iframe>` or the
  older `<script async class="speakerdeck-embed" ...>`. Like any raw HTML in
  a post, it shows only in the Astro build: the live Hugo build drops raw
  HTML, so the deck appears after the switch-over.
- A post on X: quote it as a blockquote with a link. The
  `{{< tweet >}}` shortcode works only for the posts recorded in
  `src/data/legacy-tweets.json`, and the build fails for any other.
- An Amazon product: an ordinary link. Amazon retired its ad iframes;
  the old ones are shown as product cards from
  `src/data/amazon-products.json`.

## Previewing a pull request

CI builds every pull request and, when every check passes, keeps the
built site for 14 days as the artifact `site`. To view it, download the artifact from the run's
summary page, unpack it into `dist/`, and run `npm run preview`.

## Deployment

The live site is built by Hugo from `main` and published by
`.github/workflows/gh-pages.yml` to the `gh-pages` branch, which GitHub
Pages serves at `blog.zoncoen.net`. `.github/workflows/astro.yml` builds
and tests the Astro site but does not deploy it. Switching the live site
to the Astro build is a separate change that needs the owner's approval.

## For coding agents

Read [AGENTS.md](AGENTS.md) first.
