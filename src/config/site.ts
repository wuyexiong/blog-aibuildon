export const SITE_CONFIG = {
  siteUrl: 'https://blog.aibuildon.com',
  domainLabel: 'blog.aibuildon.com',
  brandName: 'AI Build On · Lab',
  author: {
    zh: '哈哈熊仔',
    en: 'Hahaxiong',
    github: 'https://github.com/wuyexiong',
    email: 'hello@aibuildon.com',
  },
  sisterSites: [
    {
      id: 'radar',
      name: 'AI Founder Radar',
      domain: 'radar.aibuildon.com',
      href: 'https://radar.aibuildon.com',
      badge: { zh: '每日变现情报', en: 'Daily MRR Signals' },
    },
    {
      id: 'vps',
      name: 'Global VPS & GPU',
      domain: 'vps.aibuildon.com',
      href: 'https://vps.aibuildon.com',
      badge: { zh: '主机与纯净 IP', en: 'VPS & Clean IPs' },
    },
  ],
  /**
   * Giscus 零成本评论配置（基于 GitHub Discussions，0 数据库 / 0 Worker 消耗）
   * 开启步骤：
   * 1. 确保评论所在的 GitHub 仓库为 Public 并在 Settings -> Features 开启 Discussions
   * 2. 安装 https://github.com/apps/giscus
   * 3. 在 https://giscus.app/zh-CN 获取 repoId 与 categoryId 填入下方即可自动激活
   */
  giscus: {
    repo: 'wuyexiong/blog-aibuildon' as `${string}/${string}`,
    repoId: 'R_kgDOWHCaEA',
    category: 'Announcements',
    categoryId: 'DIC_kwDOWHCaEM4DMqup',
    mapping: 'pathname',
    reactionsEnabled: '1',
    emitMetadata: '0',
    inputPosition: 'top',
  },
  /** 可选：Cloudflare Web Analytics 免费统计 Token */
  cfAnalyticsToken: '',
} as const;
