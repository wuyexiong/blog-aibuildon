export type AdminContentType = 'post' | 'note';
export type PostCategory = 'architecture' | 'agent' | 'indie' | 'research' | 'tooling';

export const VALID_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const VALID_CATEGORIES: PostCategory[] = [
  'architecture',
  'agent',
  'indie',
  'research',
  'tooling',
];

export interface AdminListItem {
  type: AdminContentType;
  slug: string;
  ext: 'md' | 'mdx';
  title: string;
  pubDate: string;
  draft: boolean;
  featured: boolean;
  category?: PostCategory;
  hasEn: boolean;
}

export interface AdminSavePayload {
  type: AdminContentType;
  slug: string;
  ext?: 'md' | 'mdx';
  pubDate: string;
  updatedDate?: string;
  tags: string[];
  category?: PostCategory;
  featured?: boolean;
  draft?: boolean;
  zh: {
    title: string;
    description?: string;
    body: string;
  };
  en?: {
    enabled: boolean;
    title: string;
    description?: string;
    body: string;
  };
}

export function isValidSlug(slug: string): boolean {
  return slug.length >= 2 && slug.length <= 80 && VALID_SLUG_RE.test(slug);
}

export function slugifyInput(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/\.(mdx|md)$/i, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export async function computeSourceHash(zhRawContent: string): Promise<string> {
  const bytes = new TextEncoder().encode(zhRawContent.trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 12);
}

function yamlStr(val: string): string {
  return JSON.stringify(val.trim());
}

export function serializeZhContent(payload: AdminSavePayload): string {
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(payload.pubDate)
    ? payload.pubDate
    : new Date().toISOString().slice(0, 10);
  const tags = (payload.tags || [])
    .map((t) => t.trim().replace(/^#+/, ''))
    .filter(Boolean);
  const tagsYaml = `[${tags.map((t) => JSON.stringify(t)).join(', ')}]`;

  const fmLines: string[] = ['---', `title: ${yamlStr(payload.zh.title)}`];

  if (payload.type === 'post') {
    fmLines.push(`description: ${yamlStr(payload.zh.description || payload.zh.title)}`);
  }

  fmLines.push(`pubDate: ${dateStr}`);

  if (payload.updatedDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.updatedDate)) {
    fmLines.push(`updatedDate: ${payload.updatedDate}`);
  }

  fmLines.push(`tags: ${tagsYaml}`);

  if (payload.type === 'post') {
    const cat = VALID_CATEGORIES.includes(payload.category as PostCategory)
      ? payload.category!
      : 'research';
    fmLines.push(`category: "${cat}"`);
    fmLines.push(`featured: ${Boolean(payload.featured)}`);
  }

  fmLines.push(`draft: ${Boolean(payload.draft)}`, '---', '');

  return `${fmLines.join('\n')}\n${payload.zh.body.trim()}\n`;
}

export function serializeEnContent(payload: AdminSavePayload, sourceHash: string): string {
  if (!payload.en) throw new Error('Missing en payload');
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(payload.pubDate)
    ? payload.pubDate
    : new Date().toISOString().slice(0, 10);
  const tags = (payload.tags || [])
    .map((t) => t.trim().replace(/^#+/, ''))
    .filter(Boolean);
  const tagsYaml = `[${tags.map((t) => JSON.stringify(t)).join(', ')}]`;

  const fmLines: string[] = ['---', `title: ${yamlStr(payload.en.title)}`];

  if (payload.type === 'post') {
    fmLines.push(`description: ${yamlStr(payload.en.description || payload.en.title)}`);
  }

  fmLines.push(`pubDate: ${dateStr}`);

  if (payload.updatedDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.updatedDate)) {
    fmLines.push(`updatedDate: ${payload.updatedDate}`);
  }

  fmLines.push(`tags: ${tagsYaml}`);

  if (payload.type === 'post') {
    const cat = VALID_CATEGORIES.includes(payload.category as PostCategory)
      ? payload.category!
      : 'research';
    fmLines.push(`category: "${cat}"`);
    fmLines.push(`featured: ${Boolean(payload.featured)}`);
  }

  fmLines.push(
    `draft: ${Boolean(payload.draft)}`,
    `sourceHash: "${sourceHash}"`,
    '---',
    ''
  );

  return `${fmLines.join('\n')}\n${payload.en.body.trim()}\n`;
}

function unquoteYaml(val: string): string {
  const v = val.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    try {
      if (v.startsWith('"')) return JSON.parse(v);
    } catch {}
    return v.slice(1, -1);
  }
  return v;
}

export function parseMarkdownFile(raw: string): {
  title: string;
  description: string;
  pubDate: string;
  updatedDate: string;
  tags: string[];
  category: PostCategory;
  featured: boolean;
  draft: boolean;
  body: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return {
      title: '',
      description: '',
      pubDate: new Date().toISOString().slice(0, 10),
      updatedDate: '',
      tags: [],
      category: 'research',
      featured: false,
      draft: false,
      body: raw.trim(),
    };
  }

  const fm = match[1];
  const body = match[2].trim();
  const getScalar = (key: string): string => {
    const m = fm.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    return m ? unquoteYaml(m[1]) : '';
  };

  let tags: string[] = [];
  const tagsMatch = fm.match(/^tags:\s*\[([^\]]*)\]/m);
  if (tagsMatch) {
    tags = tagsMatch[1]
      .split(',')
      .map((s) => unquoteYaml(s))
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const rawCat = getScalar('category') as PostCategory;
  const category = VALID_CATEGORIES.includes(rawCat) ? rawCat : 'research';

  return {
    title: getScalar('title'),
    description: getScalar('description'),
    pubDate: getScalar('pubDate').slice(0, 10) || new Date().toISOString().slice(0, 10),
    updatedDate: getScalar('updatedDate').slice(0, 10),
    tags,
    category,
    featured: getScalar('featured') === 'true',
    draft: getScalar('draft') === 'true',
    body,
  };
}
