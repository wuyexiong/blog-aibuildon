import { getCollection, type CollectionEntry } from 'astro:content';
import type { Locale } from '../i18n/config';

export function extractLocaleAndSlug(rawId: string): { locale: Locale; slug: string } {
  const withoutExt = rawId.replace(/\.(mdx|md)$/i, '');
  const [first, ...rest] = withoutExt.split('/');
  if ((first === 'zh' || first === 'en') && rest.length > 0) {
    return { locale: first, slug: rest.join('/') };
  }
  return { locale: 'zh', slug: withoutExt };
}

export function estimateReadingMinutes(body?: string, explicit?: number): number {
  if (explicit && explicit > 0) return explicit;
  if (!body) return 3;
  const cleaned = body
    .replace(/```[\s\S]*?```/g, (m) => ' '.repeat(Math.floor(m.length / 4)))
    .replace(/import\s+.*?from\s+['"].*?['"];?/g, '');
  const cjkCount = (cleaned.match(/[\u4e00-\u9fff]/g) || []).length;
  const latinWords = cleaned
    .replace(/[\u4e00-\u9fff]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const mins = Math.ceil(cjkCount / 360 + latinWords / 220);
  return Math.max(1, mins);
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export interface LocalizedPost {
  entry: CollectionEntry<'posts'>;
  locale: Locale;
  slug: string;
  readingMinutes: number;
  hasAlternate: boolean;
}

export async function getPostsByLocale(locale: Locale): Promise<LocalizedPost[]> {
  const all = await getCollection('posts', ({ data }) => !data.draft);
  const parsed = all.map((entry) => {
    const { locale: itemLocale, slug } = extractLocaleAndSlug(entry.id);
    return { entry, locale: itemLocale, slug };
  });

  const slugLocales = new Map<string, Set<Locale>>();
  for (const item of parsed) {
    if (!slugLocales.has(item.slug)) slugLocales.set(item.slug, new Set());
    slugLocales.get(item.slug)!.add(item.locale);
  }

  return parsed
    .filter((item) => item.locale === locale)
    .map((item) => ({
      ...item,
      readingMinutes: estimateReadingMinutes(item.entry.body, item.entry.data.readingMinutes),
      hasAlternate: (slugLocales.get(item.slug)?.size ?? 0) > 1,
    }))
    .sort((a, b) => b.entry.data.pubDate.valueOf() - a.entry.data.pubDate.valueOf());
}

export interface LocalizedNote {
  entry: CollectionEntry<'notes'>;
  locale: Locale;
  slug: string;
}

export async function getNotesByLocale(locale: Locale): Promise<LocalizedNote[]> {
  const all = await getCollection('notes', ({ data }) => !data.draft);
  return all
    .map((entry) => {
      const { locale: itemLocale, slug } = extractLocaleAndSlug(entry.id);
      return { entry, locale: itemLocale, slug };
    })
    .filter((item) => item.locale === locale)
    .sort((a, b) => b.entry.data.pubDate.valueOf() - a.entry.data.pubDate.valueOf());
}

export async function getLabProjects() {
  const items = await getCollection('lab');
  return items.sort((a, b) => a.data.order - b.data.order);
}

export function cleanMdxToMarkdown(
  title: string,
  description: string,
  pubDate: Date,
  canonicalUrl: string,
  author: string,
  rawBody = ''
): string {
  const body = rawBody
    .replace(/^import\s+.*?;?\s*$/gm, '')
    .replace(/<[A-Z][A-Za-z0-9]*[^>]*\/>/g, '_[Interactive Demo Component — view live on web]_')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return [
    `# ${title}`,
    '',
    `> ${description}`,
    '',
    `- **Author**: ${author}`,
    `- **Published**: ${formatIsoDate(pubDate)}`,
    `- **Canonical URL**: ${canonicalUrl}`,
    '',
    '---',
    '',
    body,
    '',
  ].join('\n');
}
