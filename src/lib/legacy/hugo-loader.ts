// Content loader for the Hugo-era posts in content/posts.
//
// content/posts stays the single source while gh-pages.yml still builds the
// Hugo site to roll back to: the loader reads TOML and YAML frontmatter,
// rewrites Hugo-only syntax in memory (./transform.ts) and renders with
// Astro's Markdown pipeline.

import { pathToFileURL } from 'node:url';
import type { Loader } from 'astro/loaders';
import { readPosts } from '../../../scripts/legacy/hugo-source.mjs';
import products from '../../data/amazon-products.json';
import tweets from '../../data/legacy-tweets.json';
import { splitSummary, transformHugoBody, type Tweet } from './transform.ts';

export function hugoPosts(): Loader {
  return {
    name: 'hugo-posts',
    async load({ store, parseData, renderMarkdown, generateDigest }) {
      const posts = readPosts();
      const permalinkBySource = new Map(posts.map((p) => [`/posts/${p.slug}.md`, p.path]));
      const ctx = {
        relref(target: string) {
          const path = permalinkBySource.get(target);
          if (!path) throw new Error(`relref to unknown post: ${target}`);
          return path;
        },
        tweets: tweets as Record<string, Tweet>,
        products,
      };

      store.clear();
      for (const p of posts) {
        const body = transformHugoBody(p.body, ctx);
        const rendered = await renderMarkdown(body, { fileURL: pathToFileURL(p.file) });
        // The summary is cut from the rendered post, as Hugo did, so references
        // such as footnotes resolve against the whole document.
        const summaryHtml = splitSummary(rendered.html).summary;
        const data = await parseData({
          id: p.slug,
          data: { ...p.data, permalink: p.path, summaryHtml },
          filePath: p.file,
        });
        store.set({
          id: p.slug,
          data,
          body,
          rendered,
          digest: generateDigest(p.text),
          filePath: p.file,
        });
      }
    },
  };
}
