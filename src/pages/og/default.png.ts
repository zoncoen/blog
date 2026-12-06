import type { APIRoute } from 'astro';
import { renderCard } from '../../lib/ogp.ts';
import { SITE } from '../../lib/site.ts';

// The card of every page that is not a post.
export const GET: APIRoute = async () => {
  const png = await renderCard({ site: SITE.title, title: SITE.title, author: SITE.author });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
