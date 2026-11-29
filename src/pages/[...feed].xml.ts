// Every RSS feed the Hugo site published, at the same URLs: /index.xml (the
// one subscribers use), /posts/index.xml, /tags/index.xml,
// /categories/index.xml and one per tag and category.

import type { APIRoute, GetStaticPaths } from 'astro';
import { postItem, rss } from '../lib/feed.ts';
import { getPosts, type TaxonomyKey, terms } from '../lib/posts.ts';
import { SITE } from '../lib/site.ts';

// Hugo shows a section or term in feeds in title case, and titles every feed
// but the home one "<Title> on <site>". Upper-casing the first letter of each
// word gives Hugo's result for every current term ("text editor" -> "Text
// Editor", "HTTP/2" as is); Hugo's AP style differs for words like "of" or
// "e-mail", which no term uses. test/fixtures/legacy-feed-titles.json pins
// every title.
const titleCase = (name: string) => name.replace(/(^|\s)(\S)/g, (_, s: string, c: string) => s + c.toUpperCase());
const titled = (name: string) => `${titleCase(name)} on ${SITE.title}`;

type Props = {
  title: string;
  items: ReturnType<typeof postItem>[];
};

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
          .map((t) => ({
            title: titleCase(t.name),
            link: `/${key}/${t.slug}/`,
            date: t.posts[0].data.date,
            description: '',
          }))
          .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
      },
    });
    for (const t of list) {
      paths.push({
        params: { feed: `${key}/${t.slug}/index` },
        props: { title: titled(t.name), items: t.posts.map(postItem) },
      });
    }
  }
  return paths;
}) satisfies GetStaticPaths;

export const GET: APIRoute<Props> = ({ props, params }) =>
  new Response(rss(props.title, `/${params.feed}.xml`, props.items), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
