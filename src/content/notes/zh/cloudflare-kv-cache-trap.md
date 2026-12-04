---
title: "为什么千万不要用 Cloudflare Workers KV 缓存 HTML 页面？"
pubDate: 2026-12-03
tags: ["cloudflare", "finops"]
---

很多教程习惯把动态渲染出来的 HTML 往 Workers KV 里塞，但在 **$0 免费层** 下这是一个典型的配额陷阱：

- **Workers KV Free 每日写入上限只有 `1,000` 次**（读取 10 万次/天），一旦爬虫集中扫过几百个多语言路由，当天下午就会直接打满 `KV put()` 配额报错。
- **正确做法**：优先构建期全静态化（**Workers Static Assets**，0 次配额消耗）；确实需要运行时边缘缓存的接口，改用 `caches.default`（Workers Cache API）配合标准 `Cache-Control: public, s-maxage=43200, stale-while-revalidate=86400`，完全不占 KV 写入额度。
