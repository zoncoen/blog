import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { hugoPosts } from './lib/legacy/hugo-loader.ts';

const posts = defineCollection({
  loader: hugoPosts(),
  schema: z.object({
    title: z.string(),
    // Kept as the string written in the file: the permalink uses its local
    // calendar date, which converting to a Date (UTC) would lose.
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[+-]\d{2}:\d{2}|Z)$/),
    author: z.string(),
    categories: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    aliases: z.array(z.string()).default([]),
    permalink: z.string(),
    summaryHtml: z.string().nullable(),
  }),
});

export const collections = { posts };
