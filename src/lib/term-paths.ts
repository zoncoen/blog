import { getPosts, type Page, paginate, type Post, type TaxonomyKey, terms } from './posts.ts';

export interface TermPageProps {
  page: Page<Post>;
  name: string;
}

// A term slug may contain "/" (HTTP/2 -> /tags/http/2/), so term pages use a
// rest parameter. Each term yields its first page and, past ten posts,
// page/N/; page/1/ is a redirect (astro.config.mjs).
export async function termPaths(taxonomy: TaxonomyKey) {
  return terms(await getPosts(), taxonomy).flatMap((term) =>
    paginate(term.posts, `/${taxonomy}/${term.slug}/`).map((page) => ({
      params: { path: page.current === 1 ? term.slug : `${term.slug}/page/${page.current}` },
      props: { page, name: term.name } satisfies TermPageProps,
    })),
  );
}
