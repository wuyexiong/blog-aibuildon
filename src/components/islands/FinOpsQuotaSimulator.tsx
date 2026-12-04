import { useState } from 'preact/hooks';

interface Props {
  locale?: 'zh' | 'en';
}

export default function FinOpsQuotaSimulator({ locale = 'zh' }: Props) {
  const [dailyPv, setDailyPv] = useState(50000);
  const [arch, setArch] = useState<'static' | 'ssr'>('static');

  const isZh = locale === 'zh';
  const workerRequests = arch === 'static' ? 0 : dailyPv * 2;
  const workerQuotaPct = Math.min(999, Math.round((workerRequests / 100000) * 100));
  const monthlyUsd =
    arch === 'static'
      ? 0
      : dailyPv <= 25000
        ? 20
        : 20 + Math.ceil((dailyPv - 25000) / 10000) * 6;

  return (
    <div class="my-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 not-prose">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--border-subtle)]">
        <div>
          <span class="mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Interactive Preact Island · 0 Backend Calls
          </span>
          <h4 class="text-sm font-semibold text-[var(--text-primary)] mt-0.5">
            {isZh
              ? '流量激增模拟：纯静态边缘架构 vs 传统动态 SSR 账单对比'
              : 'Traffic Spike Simulator: Static Edge vs Dynamic SSR Monthly Bill'}
          </h4>
        </div>
        <div class="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setArch('static')}
            class={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
              arch === 'static'
                ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {isZh ? 'Astro 静态 + Pagefind + Giscus' : 'Astro Static + Pagefind'}
          </button>
          <button
            type="button"
            onClick={() => setArch('ssr')}
            class={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
              arch === 'ssr'
                ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {isZh ? '常规全动态 SSR + DB' : 'Full Dynamic SSR + DB'}
          </button>
        </div>
      </div>

      <div class="mb-4">
        <div class="flex justify-between text-xs mb-1.5">
          <span class="text-[var(--text-secondary)]">
            {isZh ? '日均访问量 (Daily Pageviews)' : 'Simulated Daily Pageviews'}
          </span>
          <strong class="mono tabular-nums text-[var(--text-primary)]">
            {dailyPv.toLocaleString()} PV / day
          </strong>
        </div>
        <input
          type="range"
          min={5000}
          max={250000}
          step={5000}
          value={dailyPv}
          onInput={(e) => setDailyPv(Number((e.target as HTMLInputElement).value))}
          class="w-full accent-[var(--text-primary)] cursor-pointer"
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
        <div class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
          <div class="text-[11px] text-[var(--text-muted)]">
            {isZh ? '动态 Worker 每日配额占用' : 'Daily Worker Quota Used'}
          </div>
          <div
            class={`mono tabular-nums text-base font-bold mt-1 ${
              arch === 'static' ? 'text-emerald-500' : 'text-amber-500'
            }`}
          >
            {workerRequests.toLocaleString()} ({workerQuotaPct}%)
          </div>
        </div>

        <div class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
          <div class="text-[11px] text-[var(--text-muted)]">
            {isZh ? '搜索与评论数据库开销' : 'Search & Comment DB Reads'}
          </div>
          <div class="mono tabular-nums text-base font-bold mt-1 text-[var(--text-primary)]">
            {arch === 'static' ? '0 rows (GitHub + Static)' : `${(dailyPv * 3).toLocaleString()} rows`}
          </div>
        </div>

        <div class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
          <div class="text-[11px] text-[var(--text-muted)]">
            {isZh ? '预估月度服务器账单' : 'Estimated Monthly Bill'}
          </div>
          <div
            class={`mono tabular-nums text-base font-bold mt-1 ${
              monthlyUsd === 0 ? 'text-emerald-500' : 'text-rose-500'
            }`}
          >
            ${monthlyUsd.toFixed(2)} / mo
          </div>
        </div>
      </div>
    </div>
  );
}
