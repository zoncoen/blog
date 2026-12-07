# Degorgement

The source of the blog Degorgement, <https://blog.zoncoen.net/>.

Posts are Markdown files in `content/posts/`. The site is built with
[Astro](https://astro.build/) (`src/`) and published on every push to
`main`. The Hugo site it replaced is still built into the `gh-pages`
branch, to roll back to; see [Deployment](#deployment).

## Requirements

- Node.js 24.18 or later
- For the Hugo site's OGP card of a new post: Go, to install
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
npm run check           # what CI runs: format check, lint, type check, build, tests
npm run lint            # find likely bugs in the code with ESLint
npm run format          # format the code with Prettier
npm run screenshot -- --dir dist --out <dir>   # screenshots of representative pages
npm run check:live -- <dir>                     # compare the live site with a deployed copy
```

## Writing a post

Posts reach readers through the Astro build, which `npm run dev` and
the pull request preview show. While `gh-pages.yml` keeps a Hugo build
to roll back to, a post must build with Hugo too. The steps below say
where the two differ.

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
   remove the `draft` line to see the post and to publish it. The Hugo build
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

4. The Astro build draws the post's OGP card at `/og/<slug>.png`
   (`src/lib/ogp.ts`). The Hugo site still uses the older card at
   `static/ogp/<slug>.png`, and Hugo's `make lint` fails for a post
   without one: stage the post with `git add`, then run `make ogp`
   before you commit. It writes the card for every post that differs
   from the last commit, staged or not; a new file that is not staged
   is skipped.

5. Run `npm run check`, then look at the post with `npm run dev`.

Code blocks are fenced with the language name (` ```go `). Embeds work
as follows:

- YouTube: `{{< youtube VIDEO_ID >}}`
- Speaker Deck: the embed code Speaker Deck gives, an `<iframe>` or the
  older `<script async class="speakerdeck-embed" ...>`. Like any raw HTML in
  a post, it shows only in the Astro build: the Hugo build drops raw
  HTML, so a rollback to it hides the deck.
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

GitHub Pages serves `blog.zoncoen.net` from the source set in Settings →
Pages → Build and deployment → Source:

- **GitHub Actions** serves the Astro site; this is the source in use.
  `.github/workflows/astro.yml` runs every check on each push to `main`,
  builds the site and deploys it with `actions/deploy-pages`. A run
  deploys only while its commit is the head of `main`; otherwise its
  deploy job fails, so re-running an old run never puts an older commit
  live. To deploy again without a new commit, run it by hand on `main`
  (Actions → astro → Run workflow).
- **Deploy from a branch** (`gh-pages`, `/ (root)`) serves the Hugo site.
  `.github/workflows/gh-pages.yml` builds it on every push to `main` and
  commits it to the `gh-pages` branch. This is the source to roll back
  to.

`astro.yml` deploys only while `main` is an allowed deployment branch
of the `github-pages` environment (Settings → Environments →
`github-pages` → Deployment branches). While it is, a deploy puts the
Astro site live whatever the Pages source is, because the rules of a
protected environment take precedence over the source branch
([deploy-pages, Security Considerations](https://github.com/actions/deploy-pages#security-considerations)).
A rollback therefore removes `main` from that list too.

`gh-pages.yml` keeps running on every push to `main` whatever the Pages
source is, so the `gh-pages` branch keeps a Hugo build of the latest
posts to roll back to. While
`gh-pages.yml` exists, a post must build with both; see
[Writing a post](#writing-a-post).

### Checking the live site

After a deploy or a rollback, compare the live site with the files that
were deployed. The script checks that every file comes back with the
same bytes, that every URL of the Hugo site answers 200, and that a
missing page answers 404.

```sh
# After a deploy: the artifact of that run (kept for one day)
gh run download <run-id> --name github-pages --dir <tmp>
mkdir <tmp>/site && tar -xf <tmp>/artifact.tar -C <tmp>/site
npm run check:live -- <tmp>/site

# After a rollback: the gh-pages branch
git fetch origin gh-pages
mkdir <tmp>/hugo && git archive origin/gh-pages | tar -x -C <tmp>/hugo
npm run check:live -- <tmp>/hugo
```

GitHub Pages lets caches keep a file for up to 10 minutes
(`Cache-Control: max-age=600`). A difference right after a deploy can be
the previous version; check again after 10 minutes before acting on it.

### Rolling back to the Hugo site

1. In Settings → Pages, set Source to Deploy from a branch, with branch
   `gh-pages` and folder `/ (root)`. Check that the custom domain is
   still `blog.zoncoen.net` and Enforce HTTPS is still on.
2. In Settings → Environments → `github-pages` → Deployment branches,
   remove `main`. Otherwise the next push to `main`, or a run of
   `astro.yml` by hand, would put the Astro site live again. From then
   on the deploy job of every `astro.yml` run on `main` fails, until
   `main` is added back.
3. Once no `astro.yml` run is in progress (one that was already
   deploying still puts the Astro site live), check the live site
   against the `gh-pages` branch, as above.

## For coding agents

Read [AGENTS.md](AGENTS.md) first.
