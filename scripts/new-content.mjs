#!/usr/bin/env node
/**
 * scripts/new-content.mjs
 * Quickly scaffold a new Chinese post (.mdx) or short field note (.md).
 *
 * Usage:
 *   npm run new:post my-agent-idea "文章标题"
 *   npm run new:note quick-tip "随手记标题"
 */
import fs from 'node:fs';
import path from 'node:path';

const type = process.argv[2]; // 'post' | 'note'
const rawSlug = process.argv[3];
const customTitle = process.argv[4];

if (!['post', 'note'].includes(type) || !rawSlug) {
  console.error(
    '用法:\n  npm run new:post <英文短横线slug> ["可选标题"]\n  npm run new:note <英文短横线slug> ["可选标题"]'
  );
  process.exit(1);
}

const slug = rawSlug
  .toLowerCase()
  .replace(/\.(mdx|md)$/, '')
  .replace(/[^a-z0-9-/]/g, '-')
  .replace(/-+/g, '-')
  .replace(/^-|-$/g, '');

const today = new Date().toISOString().slice(0, 10);

if (type === 'post') {
  const target = path.resolve('src/content/posts/zh', `${slug}.mdx`);
  if (fs.existsSync(target)) {
    console.error(`文件已存在: ${target}`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const content = `---
title: "${customTitle || '在此填写文章标题'}"
description: "在此填写一两句话的核心摘要（用于列表页与 SEO 描述）。"
pubDate: ${today}
tags: ["ai", "agent"]
category: "research"
featured: false
draft: false
---

在这里开始写你的 AI 研究或实验复盘……

\`\`\`ts title="example.ts"
export const hello = "AI Build On";
\`\`\`
`;
  fs.writeFileSync(target, content, 'utf8');
  console.log(`✅ 已创建新文章草稿: ${target}`);
} else {
  const target = path.resolve('src/content/notes/zh', `${slug}.md`);
  if (fs.existsSync(target)) {
    console.error(`文件已存在: ${target}`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const content = `---
title: "${customTitle || '在此填写随手记标题'}"
pubDate: ${today}
tags: ["ai"]
draft: false
---

在这里随手记录你的实验发现或踩坑结论……
`;
  fs.writeFileSync(target, content, 'utf8');
  console.log(`✅ 已创建新随手记: ${target}`);
}
