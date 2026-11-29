import { type CollectionEntry, getCollection } from 'astro:content';
import { urlize } from '../../scripts/legacy/hugo-source.mjs';
import { SITE } from './site.ts';
import { htmlToText, truncate } from './text.ts';

export type Post = CollectionEntry<'posts'>;
export type TaxonomyKey = 'tags' | 'categories';

/** Newest first, as Hugo ordered every list. */
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('posts');
  return posts.sort((a, b) => Date.parse(b.data.date) - Date.parse(a.data.date));
}

export interface Term {
  slug: string;
  /** The spelling of the first (newest) post that uses the term. */
  name: string;
  posts: Post[];
}

export function terms(posts: Post[], key: TaxonomyKey): Term[] {
  const map = new Map<string, Term>();
  for (const post of posts) {
    for (const name of post.data[key]) {
      const slug = urlize(name);
      const term: Term = map.get(slug) ?? { slug, name, posts: [] };
      if (!term.posts.includes(post)) term.posts.push(post);
      map.set(slug, term);
    }
  }
  return [...map.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

export interface Page<T> {
  items: T[];
  current: number;
  last: number;
  /** URL of the list's first page, e.g. "/" or "/tags/go/". */
  base: string;
}

export const pageUrl = (base: string, n: number) => (n === 1 ? base : `${base}page/${n}/`);

export function paginate<T>(items: T[], base: string): Page<T>[] {
  const last = Math.max(1, Math.ceil(items.length / SITE.pageSize));
  return Array.from({ length: last }, (_, i) => ({
    items: items.slice(i * SITE.pageSize, (i + 1) * SITE.pageSize),
    current: i + 1,
    last,
    base,
  }));
}

/** The part before <!--more-->, or the first paragraph of a post without one. */
export function summaryHtml(post: Post): string {
  return post.data.summaryHtml ?? post.rendered?.html.match(/<p>[\s\S]*?<\/p>/)?.[0] ?? '';
}

/**
 * The summary as plain text for list pages and meta descriptions, cut at
 * `max` characters. Returns unescaped text: render it as text, never as HTML.
 */
export const excerpt = (post: Post, max = 160): string => truncate(htmlToText(summaryHtml(post)), max);

/** "2022-01-26T17:55:20+09:00" -> "2022-01-26", the date as written. */
export const localDate = (date: string) => date.slice(0, 10);
