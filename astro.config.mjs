// @ts-check
import { satteri } from '@astrojs/markdown-satteri';
import { defineConfig } from 'astro/config';
import responsiveImages from './src/integrations/responsive-images.mjs';
import { legacyRedirects, readPosts } from './scripts/legacy/hugo-source.mjs';

export default defineConfig({
  site: 'https://blog.zoncoen.net',
  // Hugo's static/ is served from the site root unchanged (images, OGP
  // images, CNAME), so existing asset URLs keep working without copies.
  publicDir: './static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  redirects: legacyRedirects(readPosts(), { octopress: true }),
  integrations: [responsiveImages()],
  vite: {
    // Vite inlines files under 4 KiB as data URIs, which put 16 small font
    // subsets (as woff2 and woff) into the render-blocking stylesheet. Fonts
    // must stay separate files so a page downloads only the subsets it uses.
    build: { assetsInlineLimit: 0 },
  },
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
