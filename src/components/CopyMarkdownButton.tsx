import { useState } from 'preact/hooks';
import { Check, Copy, FileText } from 'lucide-preact';

interface Props {
  mdHref: string;
  copyLabel: string;
  copiedLabel: string;
  rawLabel: string;
}

export default function CopyMarkdownButton({
  mdHref,
  copyLabel,
  copiedLabel,
  rawLabel,
}: Props) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      const res = await fetch(mdHref);
      if (!res.ok) throw new Error('Failed to load markdown');
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.open(mdHref, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div class="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleCopy}
        class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer"
      >
        {copied ? <Check size={12} class="text-emerald-500" /> : <Copy size={12} />}
        <span>{copied ? copiedLabel : copyLabel}</span>
      </button>
      <a
        href={mdHref}
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs mono border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition"
      >
        <FileText size={12} />
        <span>{rawLabel}</span>
      </a>
    </div>
  );
}
