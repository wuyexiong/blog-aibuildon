import type { Locale } from './config';

export interface UiMessages {
  siteName: string;
  defaultTitle: string;
  defaultDesc: string;
  navPosts: string;
  navLab: string;
  navNotes: string;
  navRss: string;
  searchPlaceholder: string;
  searchTriggerLabel: string;
  searchEmptyHint: string;
  searchNoResults: string;
  searchDevHint: string;
  themeToggleTitle: string;
  featuredResearch: string;
  activeBuilds: string;
  viewAllLab: string;
  viewAllPosts: string;
  viewAllNotes: string;
  readEssay: string;
  latestWritings: string;
  fieldNotes: string;
  infraBillLabel: string;
  infraBillValue: string;
  minReadUnit: string;
  authorPrefix: string;
  updatedPrefix: string;
  onThisPage: string;
  copyMarkdown: string;
  copiedMarkdown: string;
  rawMarkdownLink: string;
  switchLangRead: string;
  backToPosts: string;
  backToNotes: string;
  allTags: string;
  commentsTitle: string;
  commentsSubtitle: string;
  commentsSetupTitle: string;
  commentsSetupHint: string;
  labHeroTitle: string;
  labHeroDesc: string;
  postsHeroTitle: string;
  postsHeroDesc: string;
  notesHeroTitle: string;
  notesHeroDesc: string;
  statusLive: string;
  statusOss: string;
  statusExp: string;
  visitLive: string;
  sourceCode: string;
  notFoundTitle: string;
  notFoundDesc: string;
  backHome: string;
  footerTagline: string;
}

const MESSAGES: Record<Locale, UiMessages> = {
  zh: {
    siteName: 'AI Build On · Lab',
    defaultTitle: 'AI Build On · Lab — 哈哈熊仔的 AI 研究与独立作品实验室',
    defaultDesc:
      '记录哈哈熊仔在 AI Agent 架构、本地大模型蒸馏、自动化视频工程与 $0 独立开发中的深度研究、实验笔记与线上作品。',
    navPosts: '文章',
    navLab: '作品台',
    navNotes: '随手记',
    navRss: 'RSS',
    searchPlaceholder: '搜索 AI 文章、架构方案、代码块或随手记…',
    searchTriggerLabel: '搜索',
    searchEmptyHint: '输入关键词全文检索中英文内容（由 Pagefind 静态分片索引驱动）',
    searchNoResults: '未找到匹配内容，换个关键词试试',
    searchDevHint: '提示：开发模式下首次搜索请先运行一次 npm run build 生成 dist/pagefind 静态索引。',
    themeToggleTitle: '切换亮色 / 暗黑模式',
    featuredResearch: 'FEATURED RESEARCH · 置顶研究',
    activeBuilds: 'ACTIVE AI BUILDS · 线上作品',
    viewAllLab: '查看全部作品 →',
    viewAllPosts: '全部文章 →',
    viewAllNotes: '全部笔记 →',
    readEssay: '阅读全文 →',
    latestWritings: 'LATEST WRITINGS · 深度文章',
    fieldNotes: 'FIELD NOTES · 近期随手记',
    infraBillLabel: 'Monthly Infra Cost',
    infraBillValue: '$0.00 / mo (Static Edge)',
    minReadUnit: '分钟阅读',
    authorPrefix: '作者：',
    updatedPrefix: '更新于 ',
    onThisPage: '目录导航 · ON THIS PAGE',
    copyMarkdown: '复制 Markdown',
    copiedMarkdown: '已复制 .md 原文',
    rawMarkdownLink: '.md 纯文本',
    switchLangRead: 'Read in English',
    backToPosts: '← 返回全部文章',
    backToNotes: '← 返回随手记',
    allTags: '全部主题',
    commentsTitle: '评论与技术交流',
    commentsSubtitle: '由 GitHub Discussions (Giscus) 驱动 · 0 数据库成本 · 支持 Markdown 与代码高亮',
    commentsSetupTitle: 'Giscus 评论待激活（仅需 1 分钟）',
    commentsSetupHint:
      '请在 GitHub 公开仓库开启 Discussions 并安装 Giscus App，然后将生成的 repoId 和 categoryId 填入 src/config/site.ts 即可自动加载评论区。',
    labHeroTitle: 'AI 作品与实验台 (Lab)',
    labHeroDesc: '平时折腾并跑在生产环境里的独立站点、开源脚本、Skills 与交互实验。全部遵循 $0 运维原则构建。',
    postsHeroTitle: '深度研究与工程拆解 (Posts)',
    postsHeroDesc: '系统整理的 AI 架构实战、Multi-Agent 工作流、论文精读与出海独立开发复盘。',
    notesHeroTitle: '随手记与踩坑速查 (Notes)',
    notesHeroDesc: '日常调模型、配环境、写脚本时发现的高价值细节与反直觉结论，三五百字快速归档。',
    statusLive: '线上运行',
    statusOss: '开源工具',
    statusExp: '实验原型',
    visitLive: '访问站点',
    sourceCode: '源码仓库',
    notFoundTitle: '404 — 页面未找到',
    notFoundDesc: '你访问的链接不存在或已迁移，可以按 ⌘K 搜索关键词或返回首页。',
    backHome: '返回博客首页 →',
    footerTagline: '专注 AI 应用工程、Agent 工具链与 $0 FinOps 独立开发实验。',
  },
  en: {
    siteName: 'AI Build On · Lab',
    defaultTitle: 'AI Build On · Lab — AI Research, Agents & $0 Indie Engineering by Hahaxiong',
    defaultDesc:
      'Deep-dive essays, field notes, and live AI products by Hahaxiong covering Multi-Agent workflows, local LLM distillation, and zero-cost Cloudflare architectures.',
    navPosts: 'Posts',
    navLab: 'Lab',
    navNotes: 'Notes',
    navRss: 'RSS',
    searchPlaceholder: 'Search essays, architectures, code snippets, or notes…',
    searchTriggerLabel: 'Search',
    searchEmptyHint: 'Type keywords to search across all static content (powered by Pagefind)',
    searchNoResults: 'No matching results found. Try another keyword.',
    searchDevHint: 'Note: Run `npm run build` once to generate `dist/pagefind` static search shards for local preview.',
    themeToggleTitle: 'Toggle Light / Dark theme',
    featuredResearch: 'FEATURED RESEARCH',
    activeBuilds: 'ACTIVE AI BUILDS (LIVE)',
    viewAllLab: 'Explore Lab →',
    viewAllPosts: 'All Posts →',
    viewAllNotes: 'All Notes →',
    readEssay: 'Read Essay →',
    latestWritings: 'LATEST WRITINGS & DEEP DIVES',
    fieldNotes: 'RECENT FIELD NOTES (TIL)',
    infraBillLabel: 'Monthly Infra Cost',
    infraBillValue: '$0.00 / mo (Static Edge)',
    minReadUnit: 'min read',
    authorPrefix: 'By ',
    updatedPrefix: 'Updated ',
    onThisPage: 'ON THIS PAGE',
    copyMarkdown: 'Copy Markdown',
    copiedMarkdown: 'Copied .md',
    rawMarkdownLink: 'Raw .md',
    switchLangRead: '阅读中文原版',
    backToPosts: '← All Posts',
    backToNotes: '← All Notes',
    allTags: 'All Topics',
    commentsTitle: 'Discussion & Comments',
    commentsSubtitle: 'Powered by GitHub Discussions (Giscus) · Zero DB Overhead · Markdown Supported',
    commentsSetupTitle: 'Giscus Comments Ready to Activate',
    commentsSetupHint:
      'Enable GitHub Discussions on your public repo, install the Giscus GitHub App, and paste `repoId` + `categoryId` into `src/config/site.ts`.',
    labHeroTitle: 'AI Builds & Experiments (Lab)',
    labHeroDesc: 'Production Micro-SaaS sites, open-source developer tools, Skills, and interactive AI experiments engineered on a $0/month budget.',
    postsHeroTitle: 'Essays & Architecture Deep Dives',
    postsHeroDesc: 'Long-form engineering breakdowns on AI Agents, LLM pipelines, programmatic video, and zero-cost cloud operations.',
    notesHeroTitle: 'Field Notes & TILs',
    notesHeroDesc: 'Short, high-signal observations from building with LLMs, Cloudflare Workers, and local Apple Silicon inference.',
    statusLive: 'Live Product',
    statusOss: 'Open Source',
    statusExp: 'Experiment',
    visitLive: 'Visit Live',
    sourceCode: 'Source',
    notFoundTitle: '404 — Page Not Found',
    notFoundDesc: 'The page you requested could not be found. Press ⌘K to search or head back home.',
    backHome: 'Back to Home →',
    footerTagline: 'Engineering notes and live experiments on AI Agents, LLM tooling, and $0 FinOps.',
  },
};

export function getMessages(locale: Locale): UiMessages {
  return MESSAGES[locale] ?? MESSAGES.zh;
}
