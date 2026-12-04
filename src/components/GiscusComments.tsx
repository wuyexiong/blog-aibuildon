import { useEffect, useRef, useState } from 'preact/hooks';
import { MessageSquare } from 'lucide-preact';

interface Props {
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
  mapping: string;
  reactionsEnabled: string;
  emitMetadata: string;
  inputPosition: string;
  lang: string;
  labels: {
    title: string;
    subtitle: string;
    setupTitle: string;
    setupHint: string;
  };
}

export default function GiscusComments({
  repo,
  repoId,
  category,
  categoryId,
  mapping,
  reactionsEnabled,
  emitMetadata,
  inputPosition,
  lang,
  labels,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const isConfigured = Boolean(repo && repoId && categoryId);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !isConfigured) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '280px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isConfigured]);

  useEffect(() => {
    if (!visible || !isConfigured || !containerRef.current) return;

    const getTheme = () =>
      document.documentElement.classList.contains('dark') ? 'noborder_dark' : 'light';

    const script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.setAttribute('data-repo', repo);
    script.setAttribute('data-repo-id', repoId);
    script.setAttribute('data-category', category);
    script.setAttribute('data-category-id', categoryId);
    script.setAttribute('data-mapping', mapping);
    script.setAttribute('data-strict', '0');
    script.setAttribute('data-reactions-enabled', reactionsEnabled);
    script.setAttribute('data-emit-metadata', emitMetadata);
    script.setAttribute('data-input-position', inputPosition);
    script.setAttribute('data-theme', getTheme());
    script.setAttribute('data-lang', lang);
    script.setAttribute('data-loading', 'lazy');
    script.crossOrigin = 'anonymous';
    script.async = true;

    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(script);

    const onThemeChange = () => {
      const iframe = document.querySelector<HTMLIFrameElement>('iframe.giscus-frame');
      iframe?.contentWindow?.postMessage(
        { giscus: { setConfig: { theme: getTheme() } } },
        'https://giscus.app'
      );
    };
    window.addEventListener('aib-theme-change', onThemeChange);
    return () => window.removeEventListener('aib-theme-change', onThemeChange);
  }, [
    visible,
    isConfigured,
    repo,
    repoId,
    category,
    categoryId,
    mapping,
    reactionsEnabled,
    emitMetadata,
    inputPosition,
    lang,
  ]);

  return (
    <section class="mt-14 pt-8 border-t border-[var(--border-subtle)]" aria-label={labels.title}>
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div class="flex items-center gap-2">
          <MessageSquare size={16} class="text-[var(--text-primary)]" />
          <h2 class="text-base font-semibold text-[var(--text-primary)] m-0">{labels.title}</h2>
        </div>
        <span class="text-xs text-[var(--text-muted)]">{labels.subtitle}</span>
      </div>

      {isConfigured ? (
        <div ref={containerRef} class="min-h-[140px]" />
      ) : (
        <div class="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-4 text-xs text-[var(--text-secondary)]">
          <div class="font-semibold text-[var(--text-primary)] mb-1">{labels.setupTitle}</div>
          <p class="leading-relaxed">{labels.setupHint}</p>
        </div>
      )}
    </section>
  );
}
