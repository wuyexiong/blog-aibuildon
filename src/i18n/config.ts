export const LOCALES = ['zh', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'zh';

export const LOCALE_META: Record<
  Locale,
  {
    bcp47: string;
    ogLocale: string;
    label: string;
    shortLabel: string;
    giscusLang: string;
  }
> = {
  zh: {
    bcp47: 'zh-CN',
    ogLocale: 'zh_CN',
    label: '简体中文',
    shortLabel: '中文',
    giscusLang: 'zh-CN',
  },
  en: {
    bcp47: 'en-US',
    ogLocale: 'en_US',
    label: 'English',
    shortLabel: 'EN',
    giscusLang: 'en',
  },
};

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export function stripLocalePrefix(pathname: string): string {
  const clean = normalizePathname(pathname);
  if (clean === '/en') return '/';
  if (clean.startsWith('/en/')) return clean.slice(3);
  return clean;
}

export function localePath(locale: Locale, path: string): string {
  const clean = normalizePathname(path.startsWith('/') ? path : `/${path}`);
  if (locale === DEFAULT_LOCALE) return clean;
  return clean === '/' ? `/${locale}` : `/${locale}${clean}`;
}

export function switchLocalePath(currentPathname: string, targetLocale: Locale): string {
  const base = stripLocalePrefix(currentPathname);
  return localePath(targetLocale, base);
}

export function allLocaleAlternates(pathname: string, siteOrigin: string) {
  const links = LOCALES.map((loc) => {
    const path = switchLocalePath(pathname, loc);
    return {
      locale: loc,
      hreflang: LOCALE_META[loc].bcp47,
      path,
      href: new URL(path, siteOrigin).toString(),
      label: LOCALE_META[loc].label,
      shortLabel: LOCALE_META[loc].shortLabel,
    };
  });
  const enAlt = links.find((l) => l.locale === 'en')!;
  return {
    links,
    xDefaultHref: enAlt.href,
  };
}
