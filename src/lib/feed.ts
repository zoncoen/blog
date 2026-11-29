import type { Post } from './posts.ts';
import { SITE } from './site.ts';

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** RFC 822 date in the post's own offset, as Hugo wrote pubDate ("Thu, 19 May 2022 01:55:20 +0900"). */
export function rfc822(date: string): string {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})(Z|[+-]\d{2}:\d{2})$/);
  if (!m) throw new Error(`unexpected date: ${date}`);
  const [, y, mo, d, time, tz] = m;
  const weekday = new Date(Date.UTC(+y, +mo - 1, +d)).toUTCString().slice(0, 3);
  const month = new Date(Date.UTC(2000, +mo - 1, 1)).toUTCString().slice(8, 11);
  return `${weekday}, ${d} ${month} ${y} ${time} ${tz === 'Z' ? '+0000' : tz.replace(':', '')}`;
}

/** The part before <!--more-->, or the first paragraph when a post has none. */
export function summaryHtml(post: Post): string {
  return post.data.summaryHtml ?? post.rendered?.html.match(/<p>[\s\S]*?<\/p>/)?.[0] ?? '';
}

export interface FeedItem {
  title: string;
  link: string;
  date: string;
  description: string;
}

export const postItem = (post: Post): FeedItem => ({
  title: post.data.title,
  link: post.data.permalink,
  date: post.data.date,
  description: summaryHtml(post),
});

export function rss(title: string, self: string, items: FeedItem[]): string {
  const top = items.slice(0, SITE.feedSize);
  const abs = (p: string) => new URL(p, SITE.url).href;
  const channelLink = abs(self.replace(/index\.xml$/, ''));
  return (
    `<?xml version="1.0" encoding="utf-8" standalone="yes"?>` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>` +
    `<title>${xml(title)}</title><link>${channelLink}</link>` +
    `<description>${xml(`Recent content ${title === SITE.title ? 'on' : 'in'} ${title}`)}</description>` +
    `<language>${SITE.language}</language>` +
    (top[0] ? `<lastBuildDate>${rfc822(top[0].date)}</lastBuildDate>` : '') +
    `<atom:link href="${abs(self)}" rel="self" type="application/rss+xml"/>` +
    top
      .map(
        (i) =>
          `<item><title>${xml(i.title)}</title><link>${abs(i.link)}</link>` +
          `<pubDate>${rfc822(i.date)}</pubDate><guid>${abs(i.link)}</guid>` +
          `<description>${xml(i.description)}</description></item>`,
      )
      .join('') +
    `</channel></rss>`
  );
}
