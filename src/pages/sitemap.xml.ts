// /sitemap.xml at the URL Hugo used (@astrojs/sitemap would publish
// /sitemap-index.xml instead). Lists the same kinds of pages Hugo listed:
// home, sections, posts, taxonomy indexes and terms; not pagination or
// redirects.

import type { APIRoute } from 'astro';
import { getPosts, type TaxonomyKey, terms } from '../lib/posts.ts';
import { SITE } from '../lib/site.ts';

export const GET: APIRoute = async () => {
  const posts = await getPosts();
  const newest = posts[0]?.data.date;
  const urls: { loc: string; lastmod?: string }[] = [
    { loc: '/', lastmod: newest },
    { loc: '/posts/', lastmod: newest },
    ...posts.map((p) => ({ loc: p.data.permalink, lastmod: p.data.date })),
  ];
  for (const key of ['tags', 'categories'] as TaxonomyKey[]) {
    urls.push({ loc: `/${key}/`, lastmod: newest });
    for (const t of terms(posts, key)) urls.push({ loc: `/${key}/${t.slug}/`, lastmod: t.posts[0].data.date });
  }
  const body =
    `<?xml version="1.0" encoding="utf-8" standalone="yes"?>` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
    urls
      .map(
        (u) =>
          `<url><loc>${new URL(u.loc, SITE.url).href}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`,
      )
      .join('') +
    `</urlset>`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
