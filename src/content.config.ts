import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    category: z
      .enum(['architecture', 'agent', 'indie', 'research', 'tooling'])
      .default('research'),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    readingMinutes: z.number().int().positive().optional(),
    /** Optional SHA-256 hash of canonical zh markdown body for incremental translation tracking */
    sourceHash: z.string().optional(),
  }),
});

const notes = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/notes' }),
  schema: z.object({
    title: z.string(),
    pubDate: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    sourceHash: z.string().optional(),
  }),
});

const lab = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/lab' }),
  schema: z.object({
    slug: z.string(),
    status: z.enum(['live', 'oss', 'experiment']),
    featured: z.boolean().default(false),
    order: z.number().int().default(10),
    url: z.string(),
    repoUrl: z.string().optional(),
    domain: z.string().optional(),
    stack: z.array(z.string()).default([]),
    metrics: z
      .object({
        zh: z.string(),
        en: z.string(),
      })
      .optional(),
    title: z.object({
      zh: z.string(),
      en: z.string(),
    }),
    summary: z.object({
      zh: z.string(),
      en: z.string(),
    }),
  }),
});

export const collections = { posts, notes, lab };
