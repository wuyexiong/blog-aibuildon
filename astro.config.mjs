import { defineConfig } from 'astro/config';
import expressiveCode from 'astro-expressive-code';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { viteDevAdminPlugin } from './src/lib/vite-dev-admin';

export default defineConfig({
  site: 'https://blog.aibuildon.com',
  output: 'static',
  trailingSlash: 'never',
  // $0 FinOps Rule #2: Disable viewport auto-prefetching
  prefetch: false,
  integrations: [
    expressiveCode({
      emitExternalStylesheet: false,
      themes: ['github-light-default', 'github-dark-default'],
      useDarkModeMediaQuery: false,
      themeCssSelector: (theme) => (theme.type === 'dark' ? '.dark' : false),
      styleOverrides: {
        borderRadius: '8px',
        borderWidth: '1px',
        borderColor: ({ theme }) => (theme.type === 'dark' ? '#27272a' : '#e4e4e7'),
        codeBackground: ({ theme }) => (theme.type === 'dark' ? '#111113' : '#fafafa'),
        frames: {
          editorActiveTabBackground: ({ theme }) =>
            theme.type === 'dark' ? '#111113' : '#fafafa',
          editorTabBarBackground: ({ theme }) =>
            theme.type === 'dark' ? '#18181b' : '#f4f4f5',
          editorTabBarBorderBottomColor: ({ theme }) =>
            theme.type === 'dark' ? '#27272a' : '#e4e4e7',
          frameBoxShadowCssValue: 'none',
        },
        codeFontFamily:
          'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
        codeFontSize: '0.845rem',
        uiFontFamily:
          '"Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif',
      },
    }),
    mdx(),
    preact(),
    sitemap({
      filter: (page) => !page.endsWith('.md') && !page.includes('/admin'),
      i18n: {
        defaultLocale: 'zh',
        locales: {
          zh: 'zh-CN',
          en: 'en-US',
        },
      },
    }),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
  },
  i18n: {
    defaultLocale: 'zh',
    locales: ['zh', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  vite: {
    plugins: [tailwindcss(), viteDevAdminPlugin()],
  },
});
