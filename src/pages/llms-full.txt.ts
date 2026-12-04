import type { APIRoute } from 'astro';
import { SITE_CONFIG } from '../config/site';
import { cleanMdxToMarkdown, getPostsByLocale } from '../lib/content';

export const GET: APIRoute = async () => {
  const zhPosts = await getPostsByLocale('zh');
  const enPosts = await getPostsByLocale('en');

  const chunks: string[] = [
    `# ${SITE_CONFIG.brandName} — Complete Bilingual Corpus`,
    '',
  ];

  for (const post of enPosts) {
    chunks.push(
      cleanMdxToMarkdown(
        post.entry.data.title,
        post.entry.data.description,
        post.entry.data.pubDate,
        `${SITE_CONFIG.siteUrl}/en/posts/${post.slug}`,
        SITE_CONFIG.author.en,
        post.entry.body
      ),
      '\n---\n'
    );
  }

  for (const post of zhPosts) {
    chunks.push(
      cleanMdxToMarkdown(
        post.entry.data.title,
        post.entry.data.description,
        post.entry.data.pubDate,
        `${SITE_CONFIG.siteUrl}/posts/${post.slug}`,
        SITE_CONFIG.author.zh,
        post.entry.body
      ),
      '\n---\n'
    );
  }

  return new Response(chunks.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
