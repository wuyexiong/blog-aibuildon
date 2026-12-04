# AI Build On · Lab & Blog (`blog.aibuildon.com`)

**哈哈熊仔 (Hahaxiong)** 的个人 AI 研究、Agent 实验与零成本独立开发实验室——与 [`radar.aibuildon.com`](https://radar.aibuildon.com)、[`vps.aibuildon.com`](https://vps.aibuildon.com) 同属一套 **$0/月 FinOps** 视觉与基建体系（见 [`AGENTS.md`](./AGENTS.md)）。

---

## 一、 技术栈与 $0 免费架构

| 模块 | 技术选型 | 成本与免费层边界 |
| :--- | :--- | :--- |
| **静态框架** | **Astro 6 (`output: "static"`) + TypeScript** | 构建期全静态预渲染，**0 Worker CPU / 0 动态请求消耗** |
| **AI 写作四件套** | **MDX + Expressive Code + KaTeX + Mermaid** | 支持文章内嵌 Preact 交互组件、代码块标题/行高亮/一键复制、离线数学公式与架构图 |
| **视觉风格** | **01 · Geist Monochrome Lab (Tailwind CSS v4)** | 与 `vps.aibuildon.com` 统一的黑白灰极客设计系统，共享亮/暗黑模式偏好 (`aib-theme`) |
| **全文检索** | **Pagefind** | `npm run build` 自动生成中英静态分片索引，页面按 `⌘K` 秒搜全文，0 后端依赖 |
| **评论系统** | **Giscus (GitHub Discussions)** | 滚动到底部懒加载（`IntersectionObserver`），亮暗主题实时同步，0 数据库行读消耗 |
| **AI 友好输出** | **`.md` 原文镜像 + `llms.txt` + 双语 RSS** | 每篇文章自带一键「复制 Markdown」、`/posts/<slug>.md` 直链与 `/llms-full.txt` 语料 |
| **边缘托管** | **Cloudflare Workers Static Assets** | 绑定 `blog.aibuildon.com`，全球 CDN 直出（单项目免费上限 20,000 个静态文件） |

---

## 二、 常用命令速查表

| 命令 | 作用说明 |
| :--- | :--- |
| `npm run dev` | 启动本地热更新开发服（`http://localhost:4321`） |
| `npm run new:post <slug> "标题"` | 一键在 `src/content/posts/zh/` 生成带当天日期的 `.mdx` 深度文章草稿 |
| `npm run new:note <slug> "标题"` | 一键在 `src/content/notes/zh/` 生成带当天日期的 `.md` 随手小记草稿 |
| `npm run i18n:check` | 基于 SHA-256 哈希检查哪些中文文章/小记尚未翻译或原文有更新 |
| `npm run i18n:stamp` | 英文版翻译完成后，将中文原文最新哈希写入 `en/` 对应文件的 `sourceHash` |
| `npm run typecheck` | 运行 `astro check` + `tsc --noEmit` 强类型与 Frontmatter 校验 |
| `npm run build` | 生成生产静态包 `dist/` 并自动运行 `pagefind` 构建双语搜索索引 |
| `npm run preview` | 本地完整构建并通过 Wrangler 模拟 Cloudflare 边缘静态托管（`http://localhost:8788`） |
| `npm run deploy` | 本地一键构建并发布到 `blog.aibuildon.com` |

---

## 三、 日常创作与发布指南

### 1. 编辑与发布「深度文章 (`Posts`)」

#### 第一步：创建草稿
```bash
npm run new:post my-agent-workflow "我的 Multi-Agent 状态机实战"
```
自动生成文件：`src/content/posts/zh/my-agent-workflow.mdx`。

#### 第二步：Frontmatter 字段说明
```yaml
---
title: "我的 Multi-Agent 状态机实战"
description: "一两句话概括核心结论（用于首页列表、SEO 与 RSS 摘要）。"
pubDate: 2026-12-05
updatedDate: 2026-12-06     # 可选：更新日期
tags: ["agents", "llm"]     # 标签（文章列表页会自动生成标签筛选按钮）
category: "agent"           # 枚举值：architecture | agent | indie | research | tooling
featured: false             # 设为 true 会置顶到博客首页左上角「置顶研究」大卡片
draft: false                # 没写完时设为 true，构建与列表会自动隐藏
readingMinutes: 8           # 可选：不填则按中英文字数自动估算阅读分钟数
---
```

#### 第三步：正文增强语法速查（MDX 四件套）
* **带文件名、行高亮与增删标记的代码块（Expressive Code）**：
  ````markdown
  ```ts title="src/agent/runner.ts" {2,4-5} ins={6} del={3}
  export async function run() {
    const mode = "deterministic";
    const retries = 0;
    const maxRetries = 2;
    return { mode, maxRetries };
    // 新增行示例
  }
  ```
  ````
* **数学公式（KaTeX 离线静态渲染）**：
  * 行内公式：`$R_{\text{worker}} = 0$`
  * 独立公式块：
    ```markdown
    $$
    \text{Attention}(Q, K, V) = \text{softmax}\left(\frac{QK^T}{\sqrt{d_k}}\right)V
    $$
    ```
* **Mermaid 流程图 / 架构图（自动跟随亮/暗黑模式）**：
  ```mdx
  import MermaidDiagram from '../../../components/MermaidDiagram.astro';

  <MermaidDiagram
    chart={`flowchart LR
      A["输入信号"] --> B["确定性校验"] --> C["静态发布"]`}
    caption="图 1：架构流程示意"
  />
  ```
* **内嵌可交互 Preact 组件（Islands）**：
  在 `src/components/islands/` 下写好 `.tsx` 组件，直接在 `.mdx` 顶部 `import` 并加上 `client:visible` 即可挂载（参考 [`src/content/posts/zh/zero-cost-cloudflare-finops.mdx`](./src/content/posts/zh/zero-cost-cloudflare-finops.mdx)）。

---

### 2. 编辑与发布「随手小记 (`Notes`)」

适合日常调模型、试新工具、记一条三五百字的踩坑结论，无需写摘要或复杂排版：

```bash
npm run new:note prompt-json-tip "降低小模型 JSON 格式幻觉的一个小技巧"
```
打开生成的 `src/content/notes/zh/prompt-json-tip.md` 写完保存即可（同样支持代码块、公式和 `draft: true` 草稿开关）。

---

### 3. 新增或修改「AI 作品台 (`Lab`)」

在 `src/content/lab/` 目录下新建一个 `.json` 文件（按 `order` 数字从小到大排序）：

```json
{
  "slug": "my-new-ai-tool",
  "status": "live",
  "featured": true,
  "order": 4,
  "url": "https://tool.aibuildon.com",
  "repoUrl": "https://github.com/wuyexiong/my-new-ai-tool",
  "domain": "tool.aibuildon.com",
  "stack": ["Astro 6", "Preact", "Cloudflare Workers"],
  "metrics": {
    "zh": "核心亮点指标（中文）",
    "en": "Key highlight metric (English)"
  },
  "title": {
    "zh": "新作品名称",
    "en": "New Project Title"
  },
  "summary": {
    "zh": "一句话介绍这个 AI 工具解决什么问题。",
    "en": "One-sentence summary of what this AI build solves."
  }
}
```
* `status` 可选：`"live"`（带绿色呼吸灯“线上运行”）、`"oss"`（开源工具）、`"experiment"`（实验原型）。
* `featured: true` 时最多取前 3 个显示在博客首页右侧「ACTIVE AI BUILDS」栏。

---

### 4. 中 -> 英双语同步工作流

1. **平时只管写中文**：即使 `src/content/posts/en/` 下还没有对应英文文件，网站也完全正常构建运行（中文页会自动隐藏“Read in English”按钮）。
2. **检查待翻译条目**：
   ```bash
   npm run i18n:check
   ```
   输出 `[MISSING EN]` 表示缺英文版，输出 `[STALE EN]` 表示你改过中文原文但英文版还没同步。
3. **AI 一键补齐英文版**：直接对当前工作区的 AI 助手说：*“帮我把待同步的中文文章/小记翻译到 `en/` 目录并更新哈希”*，最后执行 `npm run i18n:stamp` 即可全部变为 `[OK]`。

---

## 四、 站点配置、评论激活与上线部署

### 1. 全局配置中心（[`src/config/site.ts`](./src/config/site.ts)）
作者署名（`哈哈熊仔` / `Hahaxiong`）、GitHub 链接、兄弟站点外链、Giscus 参数与 Cloudflare Web Analytics Token 均集中在此文件维护。

### 2. 激活 Giscus 零成本评论（1 分钟）
1. 确保承载评论的 GitHub 仓库为 **Public**（若博客源码仓库设为 Private，可单独建一个公开空仓库如 `blog-comments` 专门开 Discussions）。
2. 在该公开仓库 `Settings -> Features` 勾选 **Discussions**，并安装 [Giscus GitHub App](https://github.com/apps/giscus)。
3. 打开 [giscus.app/zh-CN](https://giscus.app/zh-CN) 输入仓库名，复制生成的 `data-repo-id` 与 `data-category-id` 填入 [`src/config/site.ts`](./src/config/site.ts) 的 `giscus.repoId` 和 `giscus.categoryId`。

### 3. 部署上线（两种方式任选）
* **方式 A · 本地直接发布**：
  ```bash
  npm run deploy
  ```
  Wrangler 会读取 [`wrangler.jsonc`](./wrangler.jsonc) 自动将静态产物发布并绑定到 `blog.aibuildon.com`。
* **方式 B · GitHub Actions 自动发布**：
  仓库已内置 [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)。在 GitHub 仓库 `Settings -> Secrets and variables -> Actions` 中添加：
  * `CLOUDFLARE_API_TOKEN`
  * `CLOUDFLARE_ACCOUNT_ID`
  此后每次往 `main` 分支 `git push` 文章或小记，都会自动完成类型检查、静态构建、Pagefind 搜索索引生成与全球边缘部署。

### 4. 大体积图片 / 演示视频存放建议
* 普通文章配图、架构 SVG 直接放在 `public/` 或仓库内即可。
* 如果有几 MB ~ 几十 MB 的 AI 演示录屏（`.mp4` / `.webm`），建议上传至 **Cloudflare R2**（免费 10GB 存储 + **$0 流量出口费**），通过自定义域名外链引入，避免撑大 Git 仓库体积。

---

## 五、 `/admin` 手机/电脑双模写作台与 AI 翻译配置

博客内置了自适应手机与桌面的 **`/admin` 写作工作台**（支持写随手小记、写深度长文、加载修改旧文、草稿自动防丢、以及 **「✨ 一键 AI 翻译生成英文版」** 原子双语提交）。

### 1. 本地模式（零配置开箱即用）
启动 `npm run dev` 后直接打开 `http://localhost:4321/admin`：
* 点击「发布上线 / 保存草稿」会**直接写入本机 `src/content/` 目录**，与本地命令行/编辑器 100% 互通。
* 如需在本地使用「✨ 一键 AI 翻译英文版」，复制 [`.env.example`](./.env.example) 为 `.dev.vars`，填入 `GEMINI_API_KEY`（或 `LLM_API_KEY`）即可。

### 2. 线上模式（手机随时随地发文 · 零信任门禁保护）
所有公开页面（`/`、`/posts/*`、`/notes/*`）依然 **100% 走 Static Assets 免配额直出**；仅 `/admin*` 与 `/api/admin/*` 经过 Hono Worker 零信任网关。只需一次性配置以下 Worker 密钥：

1. **开启 Cloudflare Zero Trust Access 门禁**（复用你现有的 Zero Trust 团队域名）：
   * 在 Cloudflare Zero Trust -> **Access -> Applications** 新建 **Self-hosted** 应用，保护路径填：
     * Domain: `blog.aibuildon.com`，Path: `admin`（建议同时加一条 Path: `api/admin` 或不填 Path 保护两个路径，Session Duration 建议设为 `1 month` 方便手机免重复验证）。
   * 终端写入门禁密钥（未配置前线上访问 `/admin` 会自动 Fail-Closed 返回 401 拦截）：
     ```bash
     npx wrangler secret put CF_ACCESS_TEAM_DOMAIN
     npx wrangler secret put CF_ACCESS_AUD
     ```
2. **配置 GitHub 仓库写入 Token**：
   * 在 GitHub `Settings -> Developer settings -> Personal access tokens -> Fine-grained tokens` 创建 Token，**Repository access** 仅勾选 `wuyexiong/blog-aibuildon`，**Repository permissions** 将 `Contents` 设为 `Read and write`。
   * 终端写入：
     ```bash
     npx wrangler secret put GITHUB_TOKEN
     ```
3. **配置 AI 翻译密钥（可选，二选一）**：
   ```bash
   # 方案 1：使用 Google AI Studio 免费 Gemini Key
   npx wrangler secret put GEMINI_API_KEY

   # 方案 2：或使用 DeepSeek / OpenAI 兼容接口
   npx wrangler secret put LLM_API_KEY
   ```

> **日常协同小贴士**：如果你白天在外面用手机 `https://blog.aibuildon.com/admin` 发了随手小记（已自动 Commit 到 GitHub `main` 并触发 Actions 部署），晚上回到电脑前本地写文章前顺手执行一次 `git pull` 即可同步最新文章。

