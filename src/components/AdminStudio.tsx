import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  Check,
  Code2,
  Eye,
  FilePlus2,
  FolderOpen,
  Globe,
  Loader2,
  LogOut,
  PenLine,
  Send,
  Sparkles,
  X,
} from 'lucide-preact';
import {
  slugifyInput,
  VALID_CATEGORIES,
  type AdminContentType,
  type AdminListItem,
  type PostCategory,
} from '../lib/admin-markdown';

interface AdminStatus {
  mode: 'local' | 'github';
  authMethod?: 'localhost' | 'secret-cookie' | 'cf-access';
  userEmail: string;
  repo: string;
  branch: string;
  hasWriteAccess: boolean;
  hasAiKey: boolean;
}

interface DraftState {
  type: AdminContentType;
  slug: string;
  slugManuallyEdited: boolean;
  ext: 'md' | 'mdx';
  pubDate: string;
  tagsInput: string;
  category: PostCategory;
  featured: boolean;
  draft: boolean;
  zhTitle: string;
  zhDesc: string;
  zhBody: string;
  enEnabled: boolean;
  enTitle: string;
  enDesc: string;
  enBody: string;
}

const STORAGE_KEY = 'aib-admin-draft-v1';

function makeDefaultSlug(type: AdminContentType): string {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const hm = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  return `${type}-${ymd}-${hm}`;
}

function createInitialDraft(type: AdminContentType = 'note'): DraftState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    type,
    slug: makeDefaultSlug(type),
    slugManuallyEdited: false,
    ext: type === 'post' ? 'mdx' : 'md',
    pubDate: today,
    tagsInput: type === 'post' ? 'ai, agent' : 'ai',
    category: 'research',
    featured: false,
    draft: false,
    zhTitle: '',
    zhDesc: '',
    zhBody: '',
    enEnabled: false,
    enTitle: '',
    enDesc: '',
    enBody: '',
  };
}

function renderLightweightPreviewHtml(md: string): string {
  const escaped = md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return escaped
    .replace(
      /```([a-zA-Z0-9_-]*)(?:[^\n]*)\n([\s\S]*?)```/g,
      (_m, lang, code) =>
        `<div class="my-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] overflow-hidden"><div class="mono text-[11px] px-3 py-1.5 border-b border-[var(--border-subtle)] text-[var(--text-muted)]">${
          lang || 'code'
        }</div><pre class="p-3.5 text-xs mono overflow-x-auto text-[var(--text-primary)]"><code>${code.trim()}</code></pre></div>`
    )
    .replace(/^###\s+(.+)$/gm, '<h3>$1</h3>')
    .replace(/^##\s+(.+)$/gm, '<h2>$1</h2>')
    .replace(/^#\s+(.+)$/gm, '<h2>$1</h2>')
    .replace(/^&gt;\s+(.+)$/gm, '<blockquote><p>$1</p></blockquote>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/\n{2,}/g, '</p><p>')
    .replace(/^/, '<p>')
    .replace(/$/, '</p>');
}

export default function AdminStudio() {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [form, setForm] = useState<DraftState>(() => createInitialDraft('note'));
  const [activeLangTab, setActiveLangTab] = useState<'zh' | 'en'>('zh');
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [existingItems, setExistingItems] = useState<AdminListItem[]>([]);

  const [translating, setTranslating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{
    tone: 'ok' | 'err' | 'info';
    message: string;
    linkUrl?: string;
    linkText?: string;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Restore saved local draft & fetch runtime mode status
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<DraftState>;
        if (parsed && (parsed.zhTitle || parsed.zhBody)) {
          setForm((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {}

    fetch('/api/admin/status')
      .then((r) => r.json() as Promise<({ ok?: boolean } & AdminStatus) | null>)
      .then((data) => {
        if (data?.ok) setStatus(data);
      })
      .catch(() => {});
  }, []);

  // Persist local draft automatically
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    } catch {}
  }, [form]);

  const updateField = <K extends keyof DraftState>(key: K, val: DraftState[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSwitchType = (nextType: AdminContentType) => {
    setForm((prev) => {
      const nextExt = nextType === 'post' ? 'mdx' : 'md';
      const nextSlug = prev.slugManuallyEdited ? prev.slug : makeDefaultSlug(nextType);
      return {
        ...prev,
        type: nextType,
        ext: nextExt,
        slug: nextSlug,
      };
    });
  };

  const handleTitleInput = (val: string) => {
    setForm((prev) => {
      let nextSlug = prev.slug;
      if (!prev.slugManuallyEdited) {
        const ascii = slugifyInput(val);
        if (ascii.length >= 3) {
          nextSlug = ascii;
        }
      }
      return { ...prev, zhTitle: val, slug: nextSlug };
    });
  };

  const handleNewBlank = () => {
    const fresh = createInitialDraft(form.type);
    setForm(fresh);
    setActiveLangTab('zh');
    setBanner(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  const openItemsDrawer = async () => {
    setDrawerOpen(true);
    setItemsLoading(true);
    try {
      const res = await fetch('/api/admin/items');
      const data = (await res.json()) as { ok?: boolean; items?: AdminListItem[]; error?: string };
      if (data?.ok) {
        setExistingItems(data.items || []);
      } else {
        setBanner({ tone: 'err', message: data?.error || '读取已有内容列表失败' });
      }
    } catch (err: any) {
      setBanner({ tone: 'err', message: err?.message || '网络请求异常' });
    } finally {
      setItemsLoading(false);
    }
  };

  const loadExistingItem = async (item: AdminListItem) => {
    setBanner({ tone: 'info', message: `正在加载 ${item.slug}…` });
    try {
      const res = await fetch(
        `/api/admin/item?type=${encodeURIComponent(item.type)}&slug=${encodeURIComponent(
          item.slug
        )}`
      );
      const data = (await res.json()) as { ok?: boolean; item?: any; error?: string };
      if (!data?.ok || !data.item) {
        setBanner({ tone: 'err', message: data?.error || '加载文章失败' });
        return;
      }
      const d = data.item;
      setForm({
        type: d.type,
        slug: d.slug,
        slugManuallyEdited: true,
        ext: d.ext,
        pubDate: d.pubDate,
        tagsInput: (d.tags || []).join(', '),
        category: d.category || 'research',
        featured: Boolean(d.featured),
        draft: Boolean(d.draft),
        zhTitle: d.zh.title || '',
        zhDesc: d.zh.description || '',
        zhBody: d.zh.body || '',
        enEnabled: Boolean(d.en?.enabled),
        enTitle: d.en?.title || '',
        enDesc: d.en?.description || '',
        enBody: d.en?.body || '',
      });
      setDrawerOpen(false);
      setActiveLangTab('zh');
      setBanner({ tone: 'ok', message: `已加载「${d.zh.title || d.slug}」，修改后点击保存即可更新。` });
    } catch (err: any) {
      setBanner({ tone: 'err', message: err?.message || '加载失败' });
    }
  };

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    const isEn = activeLangTab === 'en';
    const currentBody = isEn ? form.enBody : form.zhBody;

    if (!el) {
      updateField(isEn ? 'enBody' : 'zhBody', `${currentBody}\n${snippet}\n`);
      return;
    }

    const start = el.selectionStart ?? currentBody.length;
    const end = el.selectionEnd ?? currentBody.length;
    const next = `${currentBody.slice(0, start)}${snippet}${currentBody.slice(end)}`;
    updateField(isEn ? 'enBody' : 'zhBody', next);
    setTimeout(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    }, 20);
  };

  const handleAiTranslate = async () => {
    if (!form.zhTitle.trim() || !form.zhBody.trim()) {
      setBanner({ tone: 'err', message: '请先填写中文标题和正文内容，再点击 AI 翻译。' });
      return;
    }
    setTranslating(true);
    setBanner({ tone: 'info', message: '✨ 正在调用 AI 生成地道英文技术译稿（保留代码块与公式）…' });
    try {
      const res = await fetch('/api/admin/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: form.type,
          title: form.zhTitle,
          description: form.type === 'post' ? form.zhDesc : '',
          body: form.zhBody,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        result?: { title: string; description: string; body: string; provider: string };
      };
      if (!res.ok || !data?.ok || !data.result) {
        setBanner({ tone: 'err', message: data?.error || 'AI 翻译调用失败' });
        return;
      }

      const r = data.result;
      setForm((prev) => ({
        ...prev,
        enEnabled: true,
        enTitle: r.title || prev.enTitle,
        enDesc: r.description || prev.enDesc,
        enBody: r.body || prev.enBody,
      }));
      setActiveLangTab('en');
      setBanner({
        tone: 'ok',
        message: `✅ 已完成英文翻译 (${r.provider})！已为你切到 English 标签页，可直接检查微调并一键同步发布。`,
      });
    } catch (err: any) {
      setBanner({ tone: 'err', message: err?.message || '翻译请求异常' });
    } finally {
      setTranslating(false);
    }
  };

  const handleSavePublish = async () => {
    const cleanSlug = slugifyInput(form.slug);
    if (!cleanSlug || cleanSlug.length < 2) {
      setBanner({ tone: 'err', message: '请填写有效的英文短横线 Slug（例如 agent-memory-notes）' });
      return;
    }
    if (!form.zhTitle.trim() || !form.zhBody.trim()) {
      setBanner({ tone: 'err', message: '中文标题和正文不能为空' });
      return;
    }

    setSaving(true);
    setBanner({
      tone: 'info',
      message:
        status?.mode === 'github'
          ? '🚀 正在原子提交至 GitHub 主分支并触发自动构建…'
          : '💾 正在写入本地 src/content/ 目录…',
    });

    const tags = form.tagsInput
      .split(/[,，]/)
      .map((t) => t.trim().replace(/^#+/, ''))
      .filter(Boolean);

    try {
      const res = await fetch('/api/admin/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: form.type,
          slug: cleanSlug,
          ext: form.ext,
          pubDate: form.pubDate,
          tags,
          category: form.category,
          featured: form.featured,
          draft: form.draft,
          zh: {
            title: form.zhTitle,
            description: form.type === 'post' ? form.zhDesc || form.zhTitle : undefined,
            body: form.zhBody,
          },
          en: form.enEnabled
            ? {
                enabled: true,
                title: form.enTitle || form.zhTitle,
                description:
                  form.type === 'post' ? form.enDesc || form.enTitle || form.zhTitle : undefined,
                body: form.enBody,
              }
            : { enabled: false, title: '', body: '' },
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        mode?: 'local' | 'github';
        commitSha?: string;
        commitUrl?: string;
        files?: string[];
      };
      if (!res.ok || !data?.ok) {
        setBanner({ tone: 'err', message: data?.error || '保存失败' });
        return;
      }

      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}

      const savedFiles = data.files || [];
      if (data.mode === 'github') {
        setBanner({
          tone: 'ok',
          message: `🎉 已成功提交至 GitHub (${data.commitSha || ''})！共写入 ${savedFiles.length} 个文件，GitHub Actions 正在自动构建上线（约 40 秒生效）。`,
          linkUrl: data.commitUrl,
          linkText: '查看 GitHub Commit ↗',
        });
      } else {
        const targetRoute = form.type === 'post' ? `/posts/${cleanSlug}` : `/notes/${cleanSlug}`;
        setBanner({
          tone: 'ok',
          message: `✅ 已直接写入本机文件：${savedFiles.join(' , ')}`,
          linkUrl: targetRoute,
          linkText: '打开本地预览页 ↗',
        });
      }
    } catch (err: any) {
      setBanner({ tone: 'err', message: err?.message || '保存网络异常' });
    } finally {
      setSaving(false);
    }
  };

  const activeTitle = activeLangTab === 'zh' ? form.zhTitle : form.enTitle;
  const activeDesc = activeLangTab === 'zh' ? form.zhDesc : form.enDesc;
  const activeBody = activeLangTab === 'zh' ? form.zhBody : form.enBody;

  const previewHtml = useMemo(() => renderLightweightPreviewHtml(activeBody), [activeBody]);

  return (
    <div class="max-w-6xl mx-auto px-3 sm:px-6 py-5">
      {/* Top Studio Bar */}
      <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 sm:p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => handleSwitchType('note')}
              class={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                form.type === 'note'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              ⚡ 写随手小记 (Note)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchType('post')}
              class={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                form.type === 'post'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              📝 写深度文章 (Post)
            </button>
          </div>

          {status && (
            <span class="mono text-[11px] px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] inline-flex items-center gap-1.5">
              <span class="live-dot" />
              <span>
                {status.mode === 'local'
                  ? '本地磁盘直写 (src/content)'
                  : `线上 GitHub (${status.repo}@${status.branch})`}
              </span>
            </span>
          )}
        </div>

        <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={openItemsDrawer}
            class="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer"
          >
            <FolderOpen size={13} />
            <span>已有内容</span>
          </button>

          <button
            type="button"
            onClick={handleNewBlank}
            class="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer"
          >
            <FilePlus2 size={13} />
            <span>新建</span>
          </button>

          <button
            type="button"
            disabled={translating}
            onClick={handleAiTranslate}
            class="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 transition cursor-pointer"
          >
            {translating ? (
              <Loader2 size={13} class="animate-spin" />
            ) : (
              <Sparkles size={13} class="text-amber-500" />
            )}
            <span>✨ 一键 AI 翻译英文版</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSavePublish}
            class="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
          >
            {saving ? <Loader2 size={13} class="animate-spin" /> : <Send size={13} />}
            <span>{form.draft ? '保存草稿' : '发布上线'}</span>
          </button>

          {status?.authMethod === 'secret-cookie' && (
            <button
              type="button"
              title="退出当前设备登录态"
              onClick={async () => {
                await fetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
                window.location.reload();
              }}
              class="inline-flex items-center justify-center w-8 h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer"
            >
              <LogOut size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Status / Result Banner */}
      {banner && (
        <div
          class={`mb-4 rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
            banner.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-[var(--text-primary)]'
              : banner.tone === 'err'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          <span>{banner.message}</span>
          <div class="flex items-center gap-3">
            {banner.linkUrl && (
              <a
                href={banner.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="font-semibold underline underline-offset-4"
              >
                {banner.linkText || '查看详情 ↗'}
              </a>
            )}
            <button
              type="button"
              onClick={() => setBanner(null)}
              class="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Metadata Form Card */}
      <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 mb-4">
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div class="sm:col-span-5">
            <label class="block mono text-[11px] text-[var(--text-muted)] mb-1">
              URL Slug（文件名，仅小写英文与 -）
            </label>
            <input
              type="text"
              value={form.slug}
              onInput={(e) => {
                setForm((prev) => ({
                  ...prev,
                  slug: (e.target as HTMLInputElement).value,
                  slugManuallyEdited: true,
                }));
              }}
              placeholder="my-ai-experiment"
              class="w-full h-9 px-3 rounded-md mono text-xs border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div class="sm:col-span-3">
            <label class="block mono text-[11px] text-[var(--text-muted)] mb-1">
              日期 (pubDate)
            </label>
            <input
              type="date"
              value={form.pubDate}
              onInput={(e) => updateField('pubDate', (e.target as HTMLInputElement).value)}
              class="w-full h-9 px-3 rounded-md mono text-xs border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div class="sm:col-span-4">
            <label class="block mono text-[11px] text-[var(--text-muted)] mb-1">
              标签 Tags（逗号分隔）
            </label>
            <input
              type="text"
              value={form.tagsInput}
              onInput={(e) => updateField('tagsInput', (e.target as HTMLInputElement).value)}
              placeholder="agents, cloudflare, llm"
              class="w-full h-9 px-3 rounded-md mono text-xs border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>
        </div>

        <div class="mt-3 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex flex-wrap items-center gap-4">
            {form.type === 'post' && (
              <label class="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                <span class="mono text-[11px] text-[var(--text-muted)]">分类:</span>
                <select
                  value={form.category}
                  onChange={(e) =>
                    updateField('category', (e.target as HTMLSelectElement).value as PostCategory)
                  }
                  class="h-7 px-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] mono text-xs"
                >
                  {VALID_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {form.type === 'post' && (
              <label class="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => updateField('featured', (e.target as HTMLInputElement).checked)}
                  class="accent-[var(--text-primary)]"
                />
                <span>📌 首页置顶 (Featured)</span>
              </label>
            )}

            <label class="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={form.draft}
                onChange={(e) => updateField('draft', (e.target as HTMLInputElement).checked)}
                class="accent-[var(--text-primary)]"
              />
              <span>🔒 仅存草稿 (Draft 隐藏)</span>
            </label>
          </div>

          <label class="inline-flex items-center gap-1.5 cursor-pointer font-medium text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={form.enEnabled}
              onChange={(e) => updateField('enEnabled', (e.target as HTMLInputElement).checked)}
              class="accent-[var(--text-primary)]"
            />
            <Globe size={13} />
            <span>同步提交英文版 (/en/)</span>
          </label>
        </div>
      </div>

      {/* Language Switcher + Mobile Edit/Preview Tabs */}
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div class="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5">
          <button
            type="button"
            onClick={() => setActiveLangTab('zh')}
            class={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
              activeLangTab === 'zh'
                ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            🇨🇳 中文原文 (zh)
          </button>
          <button
            type="button"
            onClick={() => setActiveLangTab('en')}
            class={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
              activeLangTab === 'en'
                ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>🌐 English 译稿 (en)</span>
            {form.enEnabled && <Check size={12} class="text-emerald-500" />}
          </button>
        </div>

        {/* Mobile-only Edit vs Preview toggle */}
        <div class="lg:hidden inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5">
          <button
            type="button"
            onClick={() => setMobileView('edit')}
            class={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
              mobileView === 'edit'
                ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <PenLine size={12} />
            <span>编辑</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileView('preview')}
            class={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
              mobileView === 'preview'
                ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Eye size={12} />
            <span>预览</span>
          </button>
        </div>
      </div>

      {/* Main Split Studio: Editor (Left) + Live Preview (Right) */}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* LEFT: EDITOR */}
        <div
          class={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-col overflow-hidden ${
            mobileView === 'preview' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div class="p-4 border-b border-[var(--border-subtle)] flex flex-col gap-2.5">
            <input
              type="text"
              value={activeTitle}
              onInput={(e) => {
                const v = (e.target as HTMLInputElement).value;
                if (activeLangTab === 'zh') handleTitleInput(v);
                else updateField('enTitle', v);
              }}
              placeholder={
                activeLangTab === 'zh'
                  ? form.type === 'note'
                    ? '输入随手小记标题…'
                    : '输入深度文章标题…'
                  : 'English Title…'
              }
              class="w-full text-lg font-bold bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />

            {form.type === 'post' && (
              <input
                type="text"
                value={activeDesc}
                onInput={(e) =>
                  updateField(
                    activeLangTab === 'zh' ? 'zhDesc' : 'enDesc',
                    (e.target as HTMLInputElement).value
                  )
                }
                placeholder={
                  activeLangTab === 'zh'
                    ? '一句话文章摘要（用于首页列表与 SEO 描述）…'
                    : 'One-sentence English summary for SEO & cards…'
                }
                class="w-full text-xs bg-transparent text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            )}
          </div>

          {/* Quick Markdown Toolbar */}
          <div class="px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center gap-1.5 overflow-x-auto mono text-[11px]">
            <button
              type="button"
              onClick={() => insertSnippet('\n## 小节标题\n')}
              class="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] cursor-pointer shrink-0"
            >
              H2
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('**重点内容**')}
              class="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] cursor-pointer shrink-0"
            >
              Bold
            </button>
            <button
              type="button"
              onClick={() =>
                insertSnippet('\n```ts title="example.ts"\nexport const ready = true;\n```\n')
              }
              class="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] cursor-pointer shrink-0"
            >
              <Code2 size={11} />
              <span>代码块</span>
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('\n$$\nL = \\sum_{i=1}^{N} x_i\n$$\n')}
              class="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] cursor-pointer shrink-0"
            >
              $$ 公式
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('\n> 核心结论：在这里写高亮引言\n')}
              class="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] cursor-pointer shrink-0"
            >
              &gt; 引用
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('[链接文字](https://)')}
              class="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] cursor-pointer shrink-0"
            >
              Link
            </button>
          </div>

          <textarea
            ref={textareaRef}
            value={activeBody}
            onInput={(e) =>
              updateField(
                activeLangTab === 'zh' ? 'zhBody' : 'enBody',
                (e.target as HTMLTextAreaElement).value
              )
            }
            placeholder={
              activeLangTab === 'zh'
                ? '在这里用 Markdown 自由写作（自动保存本地草稿，不怕刷新丢失）…'
                : 'Click "✨ 一键 AI 翻译英文版" above or write English Markdown directly…'
            }
            class="w-full min-h-[440px] flex-1 p-4 bg-transparent mono text-[13.5px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-y focus:outline-none"
          />
        </div>

        {/* RIGHT: LIVE PREVIEW */}
        <div
          class={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:p-6 overflow-y-auto max-h-[640px] ${
            mobileView === 'edit' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div class="mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] pb-3 mb-4 border-b border-[var(--border-subtle)] flex justify-between">
            <span>LIVE PREVIEW · {activeLangTab.toUpperCase()}</span>
            <span>
              /{form.type === 'post' ? 'posts' : 'notes'}/{slugifyInput(form.slug) || '...'}
            </span>
          </div>

          <h1 class="text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-snug">
            {activeTitle || '（未填写标题）'}
          </h1>

          {form.type === 'post' && activeDesc && (
            <p class="mt-2 text-xs sm:text-sm text-[var(--text-secondary)]">{activeDesc}</p>
          )}

          <div
            class="geist-prose mt-5 text-sm"
            dangerouslySetInnerHTML={{
              __html: activeBody.trim()
                ? previewHtml
                : '<p style="color:var(--text-muted)">正文实时预览区…</p>',
            }}
          />
        </div>
      </div>

      {/* Existing Content Drawer Modal */}
      {drawerOpen && (
        <div
          class="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div class="w-full max-w-md bg-[var(--bg-card)] border-l border-[var(--border-subtle)] h-full flex flex-col">
            <div class="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <strong class="text-sm font-semibold text-[var(--text-primary)]">
                📂 已有文章与随手小记 ({existingItems.length})
              </strong>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                class="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div class="flex-1 overflow-y-auto p-3">
              {itemsLoading ? (
                <div class="p-6 text-center text-xs mono text-[var(--text-muted)]">Loading…</div>
              ) : existingItems.length === 0 ? (
                <div class="p-6 text-center text-xs text-[var(--text-muted)]">暂无内容</div>
              ) : (
                <ul class="flex flex-col gap-1.5">
                  {existingItems.map((item) => (
                    <li key={`${item.type}:${item.slug}`}>
                      <button
                        type="button"
                        onClick={() => loadExistingItem(item)}
                        class="w-full text-left px-3.5 py-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] transition cursor-pointer"
                      >
                        <div class="flex items-center justify-between gap-2 mono text-[11px] text-[var(--text-muted)] mb-1">
                          <span>
                            {item.type === 'post' ? '📝 POST' : '⚡ NOTE'} · {item.slug}
                          </span>
                          <span class={item.hasEn ? 'text-emerald-500' : ''}>
                            {item.hasEn ? 'ZH + EN' : 'ZH only'}
                          </span>
                        </div>
                        <div class="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {item.title}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
