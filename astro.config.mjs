// @ts-check
import { satteri } from '@astrojs/markdown-satteri';
import { defineConfig } from 'astro/config';
import { legacyRedirects, readPosts } from './scripts/legacy/hugo-source.mjs';

export default defineConfig({
  site: 'https://blog.zoncoen.net',
  // Hugo's static/ is served from the site root unchanged (images, OGP
  // images, CNAME), so existing asset URLs keep working without copies.
  publicDir: './static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  redirects: legacyRedirects(readPosts(), { octopress: true }),
  markdown: {
    processor: satteri({
      // Posts render with the punctuation written in the file. Hugo's
      // typographer curled quotes and mis-paired them next to Japanese text
      // ("icon"が"fa" came out as “icon"が"fa"). Astro's default is on.
      features: { smartPunctuation: false },
    }),
    shikiConfig: {
      themes: { light: 'github-light-default', dark: 'github-dark-default' },
      // Both themes become CSS variables; src/styles/global.css picks one by
      // prefers-color-scheme and supplies the background.
      defaultColor: false,
    },
  },
});
