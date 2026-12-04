---
title: "Giscus 评论区的零配额懒加载与亮暗主题无缝同步"
pubDate: 2026-12-05
tags: ["astro", "giscus", "performance"]
---

在静态技术博客里接入评论系统，最舒服的组合是 **`IntersectionObserver` + `postMessage`**：

1. 读者只看文章前半部分时，根本不去加载 `giscus.app/client.js`，保持首屏 **Lighthouse 100 分**。
2. 当滚动条距离文章底部 `280px` 时再动态挂载脚本；点击右上角切换亮色/暗黑模式时，向 `iframe.giscus-frame` 发送 `setConfig` 消息即可无刷新秒切配色。
