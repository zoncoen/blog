import type { APIRoute, GetStaticPaths } from 'astro';
import { renderCard } from '../../lib/ogp.ts';
import { getPosts, localDate, type Post } from '../../lib/posts.ts';
import { SITE } from '../../lib/site.ts';

export const getStaticPaths = (async () => {
  const posts = await getPosts();
  return posts.map((post) => ({ params: { slug: post.id }, props: { post } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ post: Post }> = async ({ props: { post } }) => {
  const png = await renderCard({
    site: SITE.title,
    title: post.data.title,
    author: SITE.author,
    date: localDate(post.data.date),
    tags: post.data.tags,
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
