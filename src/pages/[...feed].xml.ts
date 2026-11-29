// Every RSS feed the Hugo site published, at the same URLs: /index.xml (the
// one subscribers use), /posts/index.xml, /tags/index.xml,
// /categories/index.xml and one per tag and category.

import type { APIRoute, GetStaticPaths } from 'astro';
import { postItem, rss } from '../lib/feed.ts';
import { getPosts, type TaxonomyKey, terms } from '../lib/posts.ts';
import { SITE } from '../lib/site.ts';

// Hugo titled every feed but the home one "<Title> on <site>", upper-casing
// the first letter of each word of the section or term and keeping the rest
// ("text editor" -> "Text Editor", "HTTP/2" as is); readers show this title.
const titled = (name: string) => `${name.replace(/(^|\s)(\S)/g, (_, s: string, c: string) => s + c.toUpperCase())} on ${SITE.title}`;

interface Props {
  title: string;
  items: ReturnType<typeof postItem>[];
}

export const getStaticPaths = (async () => {
  const posts = await getPosts();
  const items = posts.map(postItem);
  const paths: { params: { feed: string }; props: Props }[] = [
    { params: { feed: 'index' }, props: { title: SITE.title, items } },
    { params: { feed: 'posts/index' }, props: { title: titled('Posts'), items } },
  ];
  for (const key of ['tags', 'categories'] as TaxonomyKey[]) {
    const list = terms(posts, key);
    const label = key === 'tags' ? 'Tags' : 'Categories';
    paths.push({
      params: { feed: `${key}/index` },
      props: {
        title: titled(label),
        // Hugo lists terms by their newest post.
        items: list
          .map((t) => ({ title: t.name, link: `/${key}/${t.slug}/`, date: t.posts[0].data.date, description: '' }))
          .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
      },
    });
    for (const t of list) {
      paths.push({ params: { feed: `${key}/${t.slug}/index` }, props: { title: titled(t.name), items: t.posts.map(postItem) } });
    }
  }
  return paths;
}) satisfies GetStaticPaths;

export const GET: APIRoute<Props> = ({ props, params }) =>
  new Response(rss(props.title, `/${params.feed}.xml`, props.items), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
