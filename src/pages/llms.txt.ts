import type { APIRoute } from 'astro';
import { SITE_CONFIG } from '../config/site';
import { formatIsoDate, getLabProjects, getPostsByLocale } from '../lib/content';

export const GET: APIRoute = async () => {
  const zhPosts = await getPostsByLocale('zh');
  const enPosts = await getPostsByLocale('en');
  const lab = await getLabProjects();

  const lines: string[] = [
    `# ${SITE_CONFIG.brandName} (${SITE_CONFIG.domainLabel})`,
    '',
    `> AI engineering research, Multi-Agent architectures, local LLM distillation, and $0 FinOps indie builds by ${SITE_CONFIG.author.zh} (${SITE_CONFIG.author.en}).`,
    '',
    `- Full LLM corpus: ${SITE_CONFIG.siteUrl}/llms-full.txt`,
    `- Chinese RSS: ${SITE_CONFIG.siteUrl}/rss.xml`,
    `- English RSS: ${SITE_CONFIG.siteUrl}/en/rss.xml`,
    '',
    '## Live AI Products & Builds',
    ...lab.map(
      (item) =>
        `- [${item.data.title.en} / ${item.data.title.zh}](${item.data.url}): ${item.data.summary.en}`
    ),
    '',
    '## Essays (English — Markdown Twins)',
    ...enPosts.map(
      (p) =>
        `- [${p.entry.data.title}](${SITE_CONFIG.siteUrl}/en/posts/${p.slug}.md) (${formatIsoDate(p.entry.data.pubDate)}): ${p.entry.data.description}`
    ),
    '',
    '## 深度文章 (简体中文 — Markdown 原文)',
    ...zhPosts.map(
      (p) =>
        `- [${p.entry.data.title}](${SITE_CONFIG.siteUrl}/posts/${p.slug}.md) (${formatIsoDate(p.entry.data.pubDate)}): ${p.entry.data.description}`
    ),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
