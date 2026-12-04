import { useEffect, useRef, useState } from 'preact/hooks';
import { Globe, Moon, Search, Sun, X } from 'lucide-preact';
import type { Locale } from '../i18n/config';

interface SearchResultItem {
  url: string;
  title: string;
  excerpt: string;
}

interface Props {
  locale: Locale;
  alternateHref: string;
  alternateShortLabel: string;
  labels: {
    searchTrigger: string;
    searchPlaceholder: string;
    searchEmptyHint: string;
    searchNoResults: string;
    searchDevHint: string;
    themeToggleTitle: string;
  };
}

export default function HeaderControls({
  alternateHref,
  alternateShortLabel,
  labels,
}: Props) {
  const [isDark, setIsDark] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [pagefindUnavailable, setPagefindUnavailable] = useState(false);
  const pagefindRef = useRef<any>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    setTimeout(() => inputRef.current?.focus(), 30);

    if (!pagefindRef.current && !pagefindUnavailable) {
      const loadPagefind = new Function('return import("/pagefind/pagefind.js")');
      loadPagefind()
        .then(async (pf: any) => {
          await pf.init?.();
          pagefindRef.current = pf;
        })
        .catch(() => {
          setPagefindUnavailable(true);
        });
    }
  }, [searchOpen, pagefindUnavailable]);

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    if (!pagefindRef.current) return;

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const search = await pagefindRef.current.search(trimmed);
        const top = await Promise.all(
          (search?.results || []).slice(0, 8).map((r: any) => r.data())
        );
        if (!cancelled) {
          setResults(
            top.map((item: any) => ({
              url: item.url,
              title: item.meta?.title || item.url,
              excerpt: item.excerpt || '',
            }))
          );
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 140);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, searchOpen]);

  const toggleTheme = () => {
    const next = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', next);
    setIsDark(next);
    try {
      localStorage.setItem('aib-theme', next ? 'dark' : 'light');
    } catch {}
    window.dispatchEvent(
      new CustomEvent('aib-theme-change', { detail: { theme: next ? 'dark' : 'light' } })
    );
  };

  return (
    <div class="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        class="inline-flex items-center gap-2 h-8 px-2.5 rounded-md text-xs border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer"
        aria-label={labels.searchTrigger}
      >
        <Search size={13} strokeWidth={1.9} />
        <span class="hidden sm:inline">{labels.searchTrigger}</span>
        <kbd class="mono text-[10.5px] px-1 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]">
          ⌘K
        </kbd>
      </button>

      <a
        href={alternateHref}
        class="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition"
      >
        <Globe size={13} strokeWidth={1.85} />
        <span class="mono">{alternateShortLabel}</span>
      </a>

      <button
        type="button"
        onClick={toggleTheme}
        title={labels.themeToggleTitle}
        aria-label={labels.themeToggleTitle}
        class="inline-flex items-center justify-center w-8 h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer"
      >
        {isDark ? <Sun size={14} strokeWidth={1.9} /> : <Moon size={14} strokeWidth={1.9} />}
      </button>

      {searchOpen && (
        <div
          class="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/55 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div class="w-full max-w-xl rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl overflow-hidden">
            <div class="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
              <Search size={16} class="text-[var(--text-muted)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
                placeholder={labels.searchPlaceholder}
                class="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                class="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div class="max-h-[58vh] overflow-y-auto p-3">
              {pagefindUnavailable ? (
                <p class="text-xs text-[var(--text-muted)] px-2 py-4 mono">
                  {labels.searchDevHint}
                </p>
              ) : !query.trim() ? (
                <p class="text-xs text-[var(--text-muted)] px-2 py-4">{labels.searchEmptyHint}</p>
              ) : loading ? (
                <p class="text-xs text-[var(--text-muted)] px-2 py-4 mono">Searching…</p>
              ) : results.length === 0 ? (
                <p class="text-xs text-[var(--text-muted)] px-2 py-4">{labels.searchNoResults}</p>
              ) : (
                <ul class="flex flex-col gap-1">
                  {results.map((item) => (
                    <li key={item.url}>
                      <a
                        href={item.url}
                        class="block px-3 py-2.5 rounded-lg hover:bg-[var(--bg-subtle)] transition"
                      >
                        <div class="text-sm font-semibold text-[var(--text-primary)]">
                          {item.title}
                        </div>
                        <div
                          class="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2"
                          dangerouslySetInnerHTML={{ __html: item.excerpt }}
                        />
                      </a>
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
