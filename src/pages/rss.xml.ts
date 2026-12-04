import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE_CONFIG } from '../config/site';
import { getMessages } from '../i18n/ui';
import { getPostsByLocale } from '../lib/content';

export async function GET(context: APIContext) {
  const s = getMessages('zh');
  const posts = await getPostsByLocale('zh');

  return rss({
    title: s.defaultTitle,
    description: s.defaultDesc,
    site: context.site ?? SITE_CONFIG.siteUrl,
    customData: '<language>zh-cn</language>',
    items: posts.map((post) => ({
      title: post.entry.data.title,
      description: post.entry.data.description,
      pubDate: post.entry.data.pubDate,
      link: `/posts/${post.slug}`,
      categories: post.entry.data.tags,
      author: SITE_CONFIG.author.zh,
    })),
  });
}
