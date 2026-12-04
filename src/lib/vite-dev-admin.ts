import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import {
  computeSourceHash,
  isValidSlug,
  parseMarkdownFile,
  serializeEnContent,
  serializeZhContent,
  type AdminContentType,
  type AdminListItem,
  type AdminSavePayload,
} from './admin-markdown';
import { translateZhToEn, type AiTranslationEnv } from './admin-ai';

function loadLocalEnvFile(rootDir: string): AiTranslationEnv {
  const merged: Record<string, string | undefined> = { ...process.env };
  for (const fileName of ['.dev.vars', '.env.local', '.env']) {
    const filePath = path.join(rootDir, fileName);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed
        .slice(eq + 1)
        .trim()
        .replace(/^["']|["']$/g, '');
      if (key && !merged[key]) merged[key] = val;
    }
  }
  return {
    GEMINI_API_KEY: merged.GEMINI_API_KEY,
    GEMINI_MODEL: merged.GEMINI_MODEL,
    LLM_API_KEY: merged.LLM_API_KEY,
    LLM_BASE_URL: merged.LLM_BASE_URL,
    LLM_MODEL: merged.LLM_MODEL,
  };
}

function readJsonBody(req: any): Promise<any> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => {
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: any, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function viteDevAdminPlugin(): Plugin {
  return {
    name: 'blog-aibuildon-dev-admin-api',
    apply: 'serve',
    configureServer(server) {
      const rootDir = server.config.root;

      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/admin/')) {
          next();
          return;
        }

        const url = new URL(req.url, 'http://localhost');
        const env = loadLocalEnvFile(rootDir);

        // 1. GET /api/admin/status
        if (req.method === 'GET' && url.pathname === '/api/admin/status') {
          sendJson(res, 200, {
            ok: true,
            mode: 'local',
            userEmail: 'local-disk (src/content)',
            repo: 'local-filesystem',
            branch: 'working-tree',
            hasWriteAccess: true,
            hasAiKey: Boolean(env.GEMINI_API_KEY?.trim() || env.LLM_API_KEY?.trim()),
          });
          return;
        }

        // 2. GET /api/admin/items
        if (req.method === 'GET' && url.pathname === '/api/admin/items') {
          const items: AdminListItem[] = [];
          for (const col of ['posts', 'notes'] as const) {
            const itemType: AdminContentType = col === 'posts' ? 'post' : 'note';
            const zhDir = path.join(rootDir, 'src/content', col, 'zh');
            const enDir = path.join(rootDir, 'src/content', col, 'en');
            if (!fs.existsSync(zhDir)) continue;

            for (const file of fs.readdirSync(zhDir)) {
              const m = file.match(/^(.+)\.(mdx|md)$/);
              if (!m) continue;
              const [, slug, ext] = m;
              const raw = fs.readFileSync(path.join(zhDir, file), 'utf8');
              const parsed = parseMarkdownFile(raw);
              const hasEn =
                fs.existsSync(path.join(enDir, `${slug}.mdx`)) ||
                fs.existsSync(path.join(enDir, `${slug}.md`));
              items.push({
                type: itemType,
                slug,
                ext: ext as 'md' | 'mdx',
                title: parsed.title || slug,
                pubDate: parsed.pubDate,
                draft: parsed.draft,
                featured: parsed.featured,
                category: parsed.category,
                hasEn,
              });
            }
          }
          items.sort((a, b) => (b.pubDate || '').localeCompare(a.pubDate || ''));
          sendJson(res, 200, { ok: true, items });
          return;
        }

        // 3. GET /api/admin/item
        if (req.method === 'GET' && url.pathname === '/api/admin/item') {
          const type = (url.searchParams.get('type') || 'post') as AdminContentType;
          const slug = (url.searchParams.get('slug') || '').trim();
          if ((type !== 'post' && type !== 'note') || !isValidSlug(slug)) {
            sendJson(res, 400, { ok: false, error: 'Invalid type or slug' });
            return;
          }
          const col = type === 'post' ? 'posts' : 'notes';
          const zhDir = path.join(rootDir, 'src/content', col, 'zh');
          const enDir = path.join(rootDir, 'src/content', col, 'en');

          let foundExt: 'mdx' | 'md' = type === 'post' ? 'mdx' : 'md';
          let zhPath = '';
          for (const ext of ['mdx', 'md'] as const) {
            const p = path.join(zhDir, `${slug}.${ext}`);
            if (fs.existsSync(p)) {
              zhPath = p;
              foundExt = ext;
              break;
            }
          }
          if (!zhPath) {
            sendJson(res, 404, { ok: false, error: '未找到本地文件' });
            return;
          }

          const zhParsed = parseMarkdownFile(fs.readFileSync(zhPath, 'utf8'));
          const enCandidates = [
            path.join(enDir, `${slug}.${foundExt}`),
            path.join(enDir, `${slug}.${foundExt === 'mdx' ? 'md' : 'mdx'}`),
          ];
          const enPath = enCandidates.find((p) => fs.existsSync(p));
          const enParsed = enPath ? parseMarkdownFile(fs.readFileSync(enPath, 'utf8')) : null;

          sendJson(res, 200, {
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
                : { enabled: false, title: '', description: '', body: '' },
            },
          });
          return;
        }

        // 4. POST /api/admin/translate
        if (req.method === 'POST' && url.pathname === '/api/admin/translate') {
          try {
            const body = await readJsonBody(req);
            if (!body?.title?.trim() || !body?.body?.trim()) {
              sendJson(res, 400, { ok: false, error: '请先填写中文标题和正文内容后再点击翻译' });
              return;
            }
            const translated = await translateZhToEn(
              {
                type: body.type === 'note' ? 'note' : 'post',
                title: body.title,
                description: body.description,
                body: body.body,
              },
              env
            );
            sendJson(res, 200, { ok: true, result: translated });
          } catch (err: any) {
            sendJson(res, 500, { ok: false, error: err?.message || '翻译失败' });
          }
          return;
        }

        // 5. POST /api/admin/save (Direct Local Disk Write)
        if (req.method === 'POST' && url.pathname === '/api/admin/save') {
          try {
            const payload = (await readJsonBody(req)) as AdminSavePayload;
            if (payload.type !== 'post' && payload.type !== 'note') {
              sendJson(res, 400, { ok: false, error: 'Invalid content type' });
              return;
            }
            if (!isValidSlug(payload.slug)) {
              sendJson(res, 400, {
                ok: false,
                error: 'Slug 格式不合法（仅允许小写字母、数字和短横线，如 my-ai-note）',
              });
              return;
            }
            if (!payload.zh?.title?.trim() || !payload.zh?.body?.trim()) {
              sendJson(res, 400, { ok: false, error: '中文标题与正文不能为空' });
              return;
            }

            const col = payload.type === 'post' ? 'posts' : 'notes';
            const ext = payload.ext || (payload.type === 'post' ? 'mdx' : 'md');
            const zhContent = serializeZhContent(payload);
            const sourceHash = await computeSourceHash(zhContent);

            const writtenFiles: string[] = [];
            const zhRel = `src/content/${col}/zh/${payload.slug}.${ext}`;
            const zhFull = path.join(rootDir, zhRel);
            fs.mkdirSync(path.dirname(zhFull), { recursive: true });
            fs.writeFileSync(zhFull, zhContent, 'utf8');
            writtenFiles.push(zhRel);

            if (payload.en?.enabled && payload.en.title.trim() && payload.en.body.trim()) {
              const enRel = `src/content/${col}/en/${payload.slug}.${ext}`;
              const enFull = path.join(rootDir, enRel);
              fs.mkdirSync(path.dirname(enFull), { recursive: true });
              fs.writeFileSync(enFull, serializeEnContent(payload, sourceHash), 'utf8');
              writtenFiles.push(enRel);
            }

            sendJson(res, 200, {
              ok: true,
              mode: 'local',
              files: writtenFiles,
            });
          } catch (err: any) {
            sendJson(res, 500, { ok: false, error: err?.message || '写入本地文件失败' });
          }
          return;
        }

        next();
      });
    },
  };
}
