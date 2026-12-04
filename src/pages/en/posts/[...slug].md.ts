import type { APIRoute, GetStaticPaths } from 'astro';
import { SITE_CONFIG } from '../../../config/site';
import { cleanMdxToMarkdown, getPostsByLocale } from '../../../lib/content';

export const getStaticPaths: GetStaticPaths = async () => {
  const posts = await getPostsByLocale('en');
  return posts.map((post) => ({
    params: { slug: post.slug },
    props: { entry: post.entry, slug: post.slug },
  }));
};

export const GET: APIRoute = async ({ props }) => {
  const { entry, slug } = props as any;
  const canonicalUrl = `${SITE_CONFIG.siteUrl}/en/posts/${slug}`;
  const md = cleanMdxToMarkdown(
    entry.data.title,
    entry.data.description,
    entry.data.pubDate,
    canonicalUrl,
    SITE_CONFIG.author.en,
    entry.body
  );
  return new Response(md, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
    },
  });
};
