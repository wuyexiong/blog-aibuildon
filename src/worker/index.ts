import { Hono } from 'hono';
import {
  computeSourceHash,
  isValidSlug,
  parseMarkdownFile,
  serializeEnContent,
  serializeZhContent,
  type AdminContentType,
  type AdminListItem,
  type AdminSavePayload,
} from '../lib/admin-markdown';
import { translateZhToEn } from '../lib/admin-ai';

interface WorkerBindings {
  ASSETS: Fetcher;
  GITHUB_REPOSITORY?: string;
  GITHUB_BRANCH?: string;
  GITHUB_TOKEN?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  LLM_API_KEY?: string;
  LLM_BASE_URL?: string;
  LLM_MODEL?: string;
}

interface JwksKey {
  kid: string;
  kty: string;
  alg: string;
  use: string;
  n: string;
  e: string;
}

let cachedJwks: { domain: string; expiresAt: number; keys: JwksKey[] } | null = null;

function isLocalhostRequest(urlStr: string): boolean {
  const host = new URL(urlStr).hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  const b64 = (b64url + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifyCloudflareAccessJwt(
  token: string,
  teamDomain: string,
  expectedAud: string
): Promise<{ valid: boolean; email?: string }> {
  try {
    const cleanDomain = teamDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    const parts = token.split('.');
    if (parts.length !== 3) return { valid: false };

    const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[0]))) as {
      kid?: string;
      alg?: string;
    };
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[1]))) as {
      aud?: string | string[];
      exp?: number;
      nbf?: number;
      iss?: string;
      email?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return { valid: false };
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) return { valid: false };
    if (payload.nbf && payload.nbf > nowSec + 60) return { valid: false };

    const audList = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
    if (!audList.includes(expectedAud)) return { valid: false };
    if (payload.iss && payload.iss !== `https://${cleanDomain}`) return { valid: false };

    if (!cachedJwks || cachedJwks.domain !== cleanDomain || cachedJwks.expiresAt <= Date.now()) {
      const certsRes = await fetch(`https://${cleanDomain}/cdn-cgi/access/certs`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!certsRes.ok) return { valid: false };
      const certsJson = (await certsRes.json()) as { keys?: JwksKey[] };
      cachedJwks = {
        domain: cleanDomain,
        expiresAt: Date.now() + 10 * 60 * 1000,
        keys: certsJson.keys ?? [],
      };
    }

    const jwk = cachedJwks.keys.find((k) => k.kid === header.kid);
    if (!jwk) return { valid: false };

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = base64UrlToBytes(parts[2]);
    const dataBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      sigBytes.buffer as ArrayBuffer,
      dataBytes.buffer as ArrayBuffer
    );
    return ok ? { valid: true, email: payload.email } : { valid: false };
  } catch {
    return { valid: false };
  }
}

type Variables = {
  accessEmail: string;
};

const app = new Hono<{ Bindings: WorkerBindings; Variables: Variables }>();

// Fail-closed Zero-Trust middleware for /admin* and /api/admin/*
const requireAccessAuth = async (c: any, next: () => Promise<void>) => {
  const isApi = c.req.path.startsWith('/api/');
  if (isLocalhostRequest(c.req.url)) {
    c.set('accessEmail', 'localhost-preview');
    await next();
    return;
  }

  const teamDomain = c.env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const aud = c.env.CF_ACCESS_AUD?.trim();
  const jwt = c.req.header('Cf-Access-Jwt-Assertion');

  if (!teamDomain || !aud) {
    const msg =
      'Zero-Trust Gate Active: Configure CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD via wrangler secret put.';
    return isApi
      ? c.json({ ok: false, error: msg }, 401)
      : c.html(
          `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="robots" content="noindex,nofollow"/><title>401 · Zero-Trust Protected</title></head><body style="font-family:system-ui,sans-serif;background:#09090b;color:#fafafa;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;"><div style="max-width:520px;border:1px solid #27272a;background:#111113;padding:28px;border-radius:12px;"><div style="font-family:monospace;font-size:12px;color:#a1a1aa;margin-bottom:8px;">HTTP 401 · FAIL-CLOSED GUARD</div><h1 style="font-size:20px;margin:0 0 12px;">/admin 已启用零信任门禁保护</h1><p style="font-size:14px;line-height:1.7;color:#a1a1aa;margin:0;">请在 Cloudflare Zero Trust 为 <code>blog.aibuildon.com/admin*</code> 创建 Access 应用，并在终端设置 Worker 密钥：<code>CF_ACCESS_TEAM_DOMAIN</code> 与 <code>CF_ACCESS_AUD</code>。</p></div></body></html>`,
          401,
          { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' }
        );
  }

  if (!jwt) {
    return isApi
      ? c.json({ ok: false, error: 'Missing Cf-Access-Jwt-Assertion header' }, 401)
      : c.text('Unauthorized: Valid Cloudflare Access session required.', 401, {
          'X-Robots-Tag': 'noindex, nofollow',
        });
  }

  const verified = await verifyCloudflareAccessJwt(jwt, teamDomain, aud);
  if (!verified.valid) {
    return isApi
      ? c.json({ ok: false, error: 'Invalid or expired Cloudflare Access JWT' }, 401)
      : c.text('Unauthorized: Invalid Cloudflare Access JWT.', 401, {
          'X-Robots-Tag': 'noindex, nofollow',
        });
  }

  c.set('accessEmail', verified.email || 'verified-owner');
  await next();
};

app.use('/admin', requireAccessAuth);
app.use('/admin/*', requireAccessAuth);
app.use('/api/admin/*', requireAccessAuth);

function githubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'blog-aibuildon-admin-worker',
  };
}

// 1. Status & Capabilities Check
app.get('/api/admin/status', (c) => {
  const repo = c.env.GITHUB_REPOSITORY || 'wuyexiong/blog-aibuildon';
  const branch = c.env.GITHUB_BRANCH || 'main';
  return c.json(
    {
      ok: true,
      mode: 'github',
      userEmail: c.get('accessEmail'),
      repo,
      branch,
      hasWriteAccess: Boolean(c.env.GITHUB_TOKEN?.trim()),
      hasAiKey: Boolean(c.env.GEMINI_API_KEY?.trim() || c.env.LLM_API_KEY?.trim()),
    },
    200,
    { 'Cache-Control': 'private, no-store' }
  );
});

// 2. List Existing Posts & Notes from GitHub Tree (1 single subrequest)
app.get('/api/admin/items', async (c) => {
  const token = c.env.GITHUB_TOKEN?.trim();
  if (!token) {
    return c.json(
      { ok: false, error: '尚未配置 GITHUB_TOKEN 密钥（npx wrangler secret put GITHUB_TOKEN）' },
      503
    );
  }
  const repo = c.env.GITHUB_REPOSITORY || 'wuyexiong/blog-aibuildon';
  const branch = c.env.GITHUB_BRANCH || 'main';

  const treeRes = await fetch(
    `https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    {
      headers: githubHeaders(token),
      signal: AbortSignal.timeout(10_000),
    }
  );

  if (!treeRes.ok) {
    return c.json({ ok: false, error: `GitHub Tree API HTTP ${treeRes.status}` }, 502);
  }

  const treeData = (await treeRes.json()) as {
    tree?: Array<{ path: string; type: string }>;
  };

  const enSet = new Set<string>();
  const zhEntries: Array<{ type: AdminContentType; slug: string; ext: 'md' | 'mdx' }> = [];

  for (const node of treeData.tree || []) {
    if (node.type !== 'blob') continue;
    const m = node.path.match(/^src\/content\/(posts|notes)\/(zh|en)\/(.+)\.(mdx|md)$/);
    if (!m) continue;
    const [, col, lang, slug, ext] = m;
    const itemType: AdminContentType = col === 'posts' ? 'post' : 'note';
    if (lang === 'en') {
      enSet.add(`${itemType}:${slug}`);
    } else {
      zhEntries.push({ type: itemType, slug, ext: ext as 'md' | 'mdx' });
    }
  }

  const items: AdminListItem[] = zhEntries
    .map((e) => ({
      type: e.type,
      slug: e.slug,
      ext: e.ext,
      title: e.slug,
      pubDate: '',
      draft: false,
      featured: false,
      hasEn: enSet.has(`${e.type}:${e.slug}`),
    }))
    .sort((a, b) => a.slug.localeCompare(b.slug));

  return c.json({ ok: true, items }, 200, { 'Cache-Control': 'private, no-store' });
});

// 3. Load Single Post or Note (zh + optional en) from GitHub
app.get('/api/admin/item', async (c) => {
  const token = c.env.GITHUB_TOKEN?.trim();
  if (!token) {
    return c.json({ ok: false, error: 'Missing GITHUB_TOKEN' }, 503);
  }
  const type = (c.req.query('type') || 'post') as AdminContentType;
  const slug = (c.req.query('slug') || '').trim();
  if ((type !== 'post' && type !== 'note') || !isValidSlug(slug)) {
    return c.json({ ok: false, error: 'Invalid type or slug' }, 400);
  }

  const repo = c.env.GITHUB_REPOSITORY || 'wuyexiong/blog-aibuildon';
  const branch = c.env.GITHUB_BRANCH || 'main';
  const colDir = type === 'post' ? 'posts' : 'notes';

  const fetchRaw = async (filePath: string): Promise<string | null> => {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,
      {
        headers: {
          ...githubHeaders(token),
          Accept: 'application/vnd.github.raw+json',
        },
        signal: AbortSignal.timeout(8_000),
      }
    );
    if (!res.ok) return null;
    return await res.text();
  };

  const exts: Array<'mdx' | 'md'> = type === 'post' ? ['mdx', 'md'] : ['md', 'mdx'];
  let foundExt: 'mdx' | 'md' = exts[0];
  let zhRaw: string | null = null;

  for (const ext of exts) {
    const raw = await fetchRaw(`src/content/${colDir}/zh/${slug}.${ext}`);
    if (raw !== null) {
      zhRaw = raw;
      foundExt = ext;
      break;
    }
  }

  if (zhRaw === null) {
    return c.json({ ok: false, error: '未找到指定文章或随手记' }, 404);
  }

  const enRaw =
    (await fetchRaw(`src/content/${colDir}/en/${slug}.${foundExt}`)) ??
    (await fetchRaw(`src/content/${colDir}/en/${slug}.${foundExt === 'mdx' ? 'md' : 'mdx'}`));

  const zhParsed = parseMarkdownFile(zhRaw);
  const enParsed = enRaw ? parseMarkdownFile(enRaw) : null;

  return c.json(
    {
      ok: true,
      item: {
        type,
        slug,
        ext: foundExt,
        pubDate: zhParsed.pubDate,
        updatedDate: zhParsed.updatedDate,
        tags: zhParsed.tags,
        category: zhParsed.category,
        featured: zhParsed.featured,
        draft: zhParsed.draft,
        zh: {
          title: zhParsed.title,
          description: zhParsed.description,
          body: zhParsed.body,
        },
        en: enParsed
          ? {
              enabled: true,
              title: enParsed.title,
              description: enParsed.description,
              body: enParsed.body,
            }
          : {
              enabled: false,
              title: '',
              description: '',
              body: '',
            },
      },
    },
    200,
    { 'Cache-Control': 'private, no-store' }
  );
});

// 4. One-Click AI Translation (zh -> en)
app.post('/api/admin/translate', async (c) => {
  try {
    const body = (await c.req.json()) as {
      type?: AdminContentType;
      title?: string;
      description?: string;
      body?: string;
    };
    if (!body?.title?.trim() || !body?.body?.trim()) {
      return c.json({ ok: false, error: '请先填写中文标题和正文内容后再点击翻译' }, 400);
    }

    const translated = await translateZhToEn(
      {
        type: body.type === 'note' ? 'note' : 'post',
        title: body.title,
        description: body.description,
        body: body.body,
      },
      c.env
    );

    return c.json({ ok: true, result: translated });
  } catch (err: any) {
    return c.json({ ok: false, error: err?.message || '翻译请求失败' }, 500);
  }
});

// 5. Atomic Save & Publish to GitHub (Commits zh + optional en in ONE single commit)
app.post('/api/admin/save', async (c) => {
  const token = c.env.GITHUB_TOKEN?.trim();
  if (!token) {
    return c.json(
      { ok: false, error: '尚未配置 GITHUB_TOKEN 密钥（npx wrangler secret put GITHUB_TOKEN）' },
      503
    );
  }

  let payload: AdminSavePayload;
  try {
    payload = (await c.req.json()) as AdminSavePayload;
  } catch {
    return c.json({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  if (payload.type !== 'post' && payload.type !== 'note') {
    return c.json({ ok: false, error: 'Invalid content type' }, 400);
  }
  if (!isValidSlug(payload.slug)) {
    return c.json(
      { ok: false, error: 'Slug 格式不合法（仅允许小写字母、数字和短横线，如 my-ai-note）' },
      400
    );
  }
  if (!payload.zh?.title?.trim() || !payload.zh?.body?.trim()) {
    return c.json({ ok: false, error: '中文标题与正文不能为空' }, 400);
  }

  const colDir = payload.type === 'post' ? 'posts' : 'notes';
  const ext = payload.ext || (payload.type === 'post' ? 'mdx' : 'md');

  const zhContent = serializeZhContent(payload);
  const sourceHash = await computeSourceHash(zhContent);

  const filesToCommit: Array<{ path: string; content: string }> = [
    {
      path: `src/content/${colDir}/zh/${payload.slug}.${ext}`,
      content: zhContent,
    },
  ];

  if (payload.en?.enabled && payload.en.title.trim() && payload.en.body.trim()) {
    filesToCommit.push({
      path: `src/content/${colDir}/en/${payload.slug}.${ext}`,
      content: serializeEnContent(payload, sourceHash),
    });
  }

  const repo = c.env.GITHUB_REPOSITORY || 'wuyexiong/blog-aibuildon';
  const branch = c.env.GITHUB_BRANCH || 'main';
  const headers = { ...githubHeaders(token), 'Content-Type': 'application/json' };

  try {
    // Step A: Get latest commit SHA of target branch
    const refRes = await fetch(
      `https://api.github.com/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
      { headers, signal: AbortSignal.timeout(8_000) }
    );
    if (!refRes.ok) {
      throw new Error(`读取分支 HEAD 失败 (HTTP ${refRes.status})`);
    }
    const refJson = (await refRes.json()) as { object: { sha: string } };
    const latestCommitSha = refJson.object.sha;

    // Step B: Get base tree SHA
    const commitRes = await fetch(
      `https://api.github.com/repos/${repo}/git/commits/${latestCommitSha}`,
      { headers, signal: AbortSignal.timeout(8_000) }
    );
    if (!commitRes.ok) {
      throw new Error(`读取 Base Commit 失败 (HTTP ${commitRes.status})`);
    }
    const commitJson = (await commitRes.json()) as { tree: { sha: string } };

    // Step C: Create new Git tree with updated file(s)
    const treeRes = await fetch(`https://api.github.com/repos/${repo}/git/trees`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        base_tree: commitJson.tree.sha,
        tree: filesToCommit.map((f) => ({
          path: f.path,
          mode: '100644',
          type: 'blob',
          content: f.content,
        })),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!treeRes.ok) {
      throw new Error(`创建 Git Tree 失败 (HTTP ${treeRes.status})`);
    }
    const newTreeJson = (await treeRes.json()) as { sha: string };

    // Step D: Create atomic commit
    const actionWord = payload.draft ? 'draft' : 'publish';
    const commitMsg = `content(${payload.type}): ${actionWord} ${payload.slug}${
      filesToCommit.length > 1 ? ' (zh + en)' : ' (zh)'
    }`;
    const createCommitRes = await fetch(`https://api.github.com/repos/${repo}/git/commits`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: commitMsg,
        tree: newTreeJson.sha,
        parents: [latestCommitSha],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!createCommitRes.ok) {
      throw new Error(`创建 Git Commit 失败 (HTTP ${createCommitRes.status})`);
    }
    const createdCommit = (await createCommitRes.json()) as { sha: string; html_url: string };

    // Step E: Fast-forward branch ref
    const updateRefRes = await fetch(
      `https://api.github.com/repos/${repo}/git/refs/heads/${encodeURIComponent(branch)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ sha: createdCommit.sha, force: false }),
        signal: AbortSignal.timeout(8_000),
      }
    );
    if (!updateRefRes.ok) {
      throw new Error(`更新分支引用失败 (HTTP ${updateRefRes.status})`);
    }

    return c.json({
      ok: true,
      mode: 'github',
      commitSha: createdCommit.sha.slice(0, 7),
      commitUrl: `https://github.com/${repo}/commit/${createdCommit.sha}`,
      files: filesToCommit.map((f) => f.path),
    });
  } catch (err: any) {
    return c.json({ ok: false, error: err?.message || 'GitHub 提交流程失败' }, 502);
  }
});

// Serve Static Admin Shell via ASSETS binding after passing Zero-Trust middleware
app.get('/admin', async (c) => {
  const res = await c.env.ASSETS.fetch(c.req.raw);
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(res.body, { status: res.status, headers });
});

app.get('/admin/*', async (c) => {
  const res = await c.env.ASSETS.fetch(c.req.raw);
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(res.body, { status: res.status, headers });
});

// Fallback (in case any other path reaches Worker)
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
