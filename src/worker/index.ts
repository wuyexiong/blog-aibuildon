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
  /** Zero-card built-in password gate (recommended) */
  ADMIN_SECRET?: string;
  /** Optional Cloudflare Zero Trust Access gate */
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

const SESSION_COOKIE_NAME = '__Host-aib_admin';
const SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 days
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

let cachedJwks: { domain: string; expiresAt: number; keys: JwksKey[] } | null = null;
const failedLoginMap = new Map<string, { count: number; resetAt: number }>();

function isLocalhostRequest(urlStr: string): boolean {
  const host = new URL(urlStr).hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

/** Constant-time equality over fixed 32-byte SHA-256 digests (immune to timing side-channels) */
async function timingSafeSecretMatch(candidate: string, secret: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256Bytes(candidate), sha256Bytes(secret)]);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hmacSignHex(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`aibuildon-admin-v1:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(sig));
}

async function createSessionToken(secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const payload = `v1.${exp}`;
  const sig = await hmacSignHex(payload, secret);
  return `${payload}.${sig}`;
}

async function verifySessionToken(token: string, secret: string): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(exp) || exp <= nowSec) return false;

  const expectedSig = await hmacSignHex(`v1.${exp}`, secret);
  return await timingSafeSecretMatch(parts[2], expectedSig);
}

function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(pair.slice(idx + 1).trim());
  }
  return null;
}

function checkSameOrigin(req: Request): boolean {
  const origin = req.headers.get('Origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(req.url).origin;
  } catch {
    return false;
  }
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

function renderGeistLoginPage(hasAdminSecretConfigured: boolean): string {
  if (!hasAdminSecretConfigured) {
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="robots" content="noindex,nofollow"/><title>待设置口令 · blog.aibuildon.com</title></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Inter',sans-serif;background:#09090b;color:#fafafa;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;"><div style="width:100%;max-width:440px;border:1px solid #27272a;background:#111113;padding:28px;border-radius:12px;"><div style="font-family:monospace;font-size:11.5px;color:#71717a;margin-bottom:8px;">FAIL-CLOSED GUARD · ZERO CREDIT CARD</div><h1 style="font-size:19px;margin:0 0 10px;">请先设置 ADMIN_SECRET 管理口令</h1><p style="font-size:13.5px;line-height:1.7;color:#a1a1aa;margin:0;">在本地项目终端运行一行命令设置你的专属强密码（无需绑任何信用卡）：<br/><code style="display:block;margin-top:10px;padding:10px 12px;background:#18181b;border:1px solid #27272a;border-radius:6px;color:#fafafa;font-family:monospace;font-size:12.5px;">npx wrangler secret put ADMIN_SECRET</code></p></div></body></html>`;
  }

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="robots" content="noindex,nofollow"/><title>写作台登录 · blog.aibuildon.com</title></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Inter','PingFang SC',sans-serif;background:#09090b;color:#fafafa;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;"><form id="loginForm" style="width:100%;max-width:380px;border:1px solid #27272a;background:#111113;padding:28px;border-radius:12px;"><div style="font-family:monospace;font-size:11px;color:#71717a;margin-bottom:6px;">AI BUILD ON · STUDIO AUTH</div><h1 style="font-size:19px;font-weight:700;margin:0 0 6px;">进入 /admin 写作台</h1><p style="font-size:12.5px;color:#a1a1aa;margin:0 0 18px;">验证通过后将在本设备保持 30 天加密会话（HttpOnly）。</p><input id="pwd" type="password" autocomplete="current-password" required placeholder="输入 ADMIN_SECRET 口令…" style="width:100%;box-sizing:border-box;height:40px;padding:0 12px;border-radius:8px;border:1px solid #27272a;background:#09090b;color:#fafafa;font-size:14px;outline:none;margin-bottom:12px;"/><div id="err" style="display:none;font-size:12px;color:#fb7185;margin-bottom:12px;"></div><button id="btn" type="submit" style="width:100%;height:38px;border:none;border-radius:8px;background:#fafafa;color:#09090b;font-size:13.5px;font-weight:600;cursor:pointer;">解锁进入 →</button></form><script>
const form = document.getElementById('loginForm');
const errEl = document.getElementById('err');
const btn = document.getElementById('btn');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errEl.style.display = 'none';
  btn.disabled = true;
  btn.textContent = '验证中…';
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: document.getElementById('pwd').value })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      window.location.reload();
      return;
    }
    errEl.textContent = data.error || '口令错误';
    errEl.style.display = 'block';
  } catch {
    errEl.textContent = '网络异常，请重试';
    errEl.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = '解锁进入 →';
  }
});
</script></body></html>`;
}

type Variables = {
  authMethod: 'localhost' | 'secret-cookie' | 'cf-access';
  accessEmail: string;
};

const app = new Hono<{ Bindings: WorkerBindings; Variables: Variables }>();

// Public-facing Admin Login & Logout Endpoints (Rate-limited + Same-Origin CSRF Checked)
app.post('/api/admin/login', async (c) => {
  if (!isLocalhostRequest(c.req.url) && !checkSameOrigin(c.req.raw)) {
    return c.json({ ok: false, error: 'Forbidden cross-origin login attempt' }, 403);
  }

  const secret = c.env.ADMIN_SECRET?.trim();
  if (!secret) {
    return c.json({ ok: false, error: '服务端尚未配置 ADMIN_SECRET' }, 503);
  }

  const clientIp = c.req.header('CF-Connecting-IP') || 'unknown';
  const ipHash = bytesToHex(await sha256Bytes(`login-rl:${clientIp}`)).slice(0, 16);
  const now = Date.now();
  const record = failedLoginMap.get(ipHash);

  if (record && record.resetAt > now && record.count >= MAX_FAILED_ATTEMPTS) {
    const waitMin = Math.ceil((record.resetAt - now) / 60000);
    return c.json(
      { ok: false, error: `密码连续错误次数过多，请 ${waitMin} 分钟后再试` },
      429
    );
  }

  let password = '';
  try {
    const body = (await c.req.json()) as { password?: string };
    password = (body?.password || '').trim();
  } catch {
    return c.json({ ok: false, error: 'Invalid request body' }, 400);
  }

  if (!password || !(await timingSafeSecretMatch(password, secret))) {
    const prevCount = record && record.resetAt > now ? record.count : 0;
    failedLoginMap.set(ipHash, {
      count: prevCount + 1,
      resetAt: now + LOCKOUT_WINDOW_MS,
    });
    return c.json({ ok: false, error: '管理口令不正确' }, 401);
  }

  failedLoginMap.delete(ipHash);
  const token = await createSessionToken(secret);
  const isSecure = new URL(c.req.url).protocol === 'https:';
  const cookieName = isSecure ? SESSION_COOKIE_NAME : 'aib_admin_local';
  const cookieAttrs = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_TTL_SEC}`,
    'HttpOnly',
    'SameSite=Strict',
    ...(isSecure ? ['Secure'] : []),
  ].join('; ');

  return c.json(
    { ok: true },
    200,
    {
      'Set-Cookie': cookieAttrs,
      'Cache-Control': 'private, no-store',
    }
  );
});

app.post('/api/admin/logout', (c) => {
  const isSecure = new URL(c.req.url).protocol === 'https:';
  const cookieName = isSecure ? SESSION_COOKIE_NAME : 'aib_admin_local';
  const clearCookie = [
    `${cookieName}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Strict',
    ...(isSecure ? ['Secure'] : []),
  ].join('; ');
  return c.json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
});

// Fail-closed Auth Middleware (Supports BOTH Zero-Card ADMIN_SECRET Cookie AND Cloudflare Access JWT)
const requireAdminAuth = async (c: any, next: () => Promise<void>) => {
  if (c.req.path === '/api/admin/login' || c.req.path === '/api/admin/logout') {
    await next();
    return;
  }

  const isApi = c.req.path.startsWith('/api/');

  // Enforce Same-Origin CSRF defense on state-mutating POST endpoints
  if (isApi && c.req.method === 'POST' && !isLocalhostRequest(c.req.url)) {
    if (!checkSameOrigin(c.req.raw)) {
      return c.json({ ok: false, error: 'Cross-origin request rejected' }, 403);
    }
  }

  // 1. Localhost preview bypass (wrangler dev)
  if (isLocalhostRequest(c.req.url) && !c.env.ADMIN_SECRET?.trim()) {
    c.set('authMethod', 'localhost');
    c.set('accessEmail', 'localhost-preview');
    await next();
    return;
  }

  // 2. Check Zero-Card ADMIN_SECRET HMAC Session Cookie
  const adminSecret = c.env.ADMIN_SECRET?.trim();
  if (adminSecret) {
    const isSecure = new URL(c.req.url).protocol === 'https:';
    const cookieName = isSecure ? SESSION_COOKIE_NAME : 'aib_admin_local';
    const cookieVal = parseCookieHeader(c.req.header('Cookie'), cookieName);
    if (cookieVal && (await verifySessionToken(cookieVal, adminSecret))) {
      c.set('authMethod', 'secret-cookie');
      c.set('accessEmail', 'owner (HMAC Cookie)');
      await next();
      return;
    }
  }

  // 3. Fallback / Optional: Check Cloudflare Zero Trust Access JWT if configured
  const teamDomain = c.env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const aud = c.env.CF_ACCESS_AUD?.trim();
  const jwt = c.req.header('Cf-Access-Jwt-Assertion');
  if (teamDomain && aud && jwt) {
    const verified = await verifyCloudflareAccessJwt(jwt, teamDomain, aud);
    if (verified.valid) {
      c.set('authMethod', 'cf-access');
      c.set('accessEmail', verified.email || 'verified-access');
      await next();
      return;
    }
  }

  // 4. Unauthenticated -> Render clean Geist Login Screen (for HTML) or 401 JSON (for API)
  if (isApi) {
    return c.json({ ok: false, error: '未登录或会话已过期，请刷新页面重新输入管理口令' }, 401);
  }

  return c.html(renderGeistLoginPage(Boolean(adminSecret)), 401, {
    'X-Robots-Tag': 'noindex, nofollow',
    'Cache-Control': 'private, no-store',
  });
};

app.use('/admin', requireAdminAuth);
app.use('/admin/*', requireAdminAuth);
app.use('/api/admin/*', requireAdminAuth);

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
      authMethod: c.get('authMethod'),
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
    const refRes = await fetch(
      `https://api.github.com/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
      { headers, signal: AbortSignal.timeout(8_000) }
    );
    if (!refRes.ok) {
      throw new Error(`读取分支 HEAD 失败 (HTTP ${refRes.status})`);
    }
    const refJson = (await refRes.json()) as { object: { sha: string } };
    const latestCommitSha = refJson.object.sha;

    const commitRes = await fetch(
      `https://api.github.com/repos/${repo}/git/commits/${latestCommitSha}`,
      { headers, signal: AbortSignal.timeout(8_000) }
    );
    if (!commitRes.ok) {
      throw new Error(`读取 Base Commit 失败 (HTTP ${commitRes.status})`);
    }
    const commitJson = (await commitRes.json()) as { tree: { sha: string } };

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

// Serve Static Admin Shell via ASSETS binding after passing Auth middleware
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

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
