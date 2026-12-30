# e-dingtalk

钉钉文档链接内容读取 MCP。不依赖企业管理员权限、不创建钉钉应用、不保存应用密钥，复用用户本人在浏览器里的登录态。

## 原理

1. 调用 `dingtalk_doc_read(url)` 时启动一个带独立 `--user-data-dir` 的可见 Chrome，打开目标链接。
2. 首次（或登录态过期）请用户在弹出的窗口扫码登录公司钉钉文档。
3. 钉钉文档正文是 cangjie 虚拟列表（滚动时才加载，块标识为 `data-block-uuid`，容器 `#layout_body`）。MCP 通过 CDP 自动逐屏滚动、按块 UUID 去重累积，并在到达底部后等待分页加载直至 `scrollHeight` 稳定，从而读全长文档。
4. 输出包含完整度、滚动覆盖率与章节目录；完整读取结果按 `docKey` 缓存到 `cache/`（TTL 24 小时），支持按章节/关键词秒级补读；不完整结果不缓存。
5. 读取完成后关闭 Chrome；下次调用复用同一 profile，通常无需再次登录。

专用 profile 默认位于 `C:\Users\chenzhibin\.workbuddy\e-dingtalk-profile`（仓库外，不进 git），可通过环境变量 `DINGTALK_PROFILE_DIR` 覆盖。

## 工具

| 工具 | 说明 |
| --- | --- |
| `dingtalk_doc_read(url, waitLoginSeconds?, maxChars?, section?, keyword?, refresh?)` | 读取正文，返回 AI 可直接理解的 Markdown（标题层级、段落、列表、表格、代码块；剔除工具栏噪声）；自动滚动读全长文档并附完整度/章节目录；`section` 按章节号切片（如 `3.2.1`），`keyword` 取命中段落及上下文，`refresh: true` 忽略缓存重抓 |
| `dingtalk_doc_status()` | 查看专用 profile 与登录态缓存元信息，不输出凭证 |
| `dingtalk_doc_probe(url, waitLoginSeconds?)` | 诊断页面 DOM 结构与候选正文容器，排查读取失败 |

**完整性约定**：返回「未读到底」时，不得据此断言后文无相关规则；可传 `refresh: true` 重试或提供具体章节补读。

## 当前限制

- 读取需要本机 Chrome / Edge 与用户本人对目标文档的访问权限；登录态过期时需再扫码一次。
- 正文抽取面向「AI 阅读与理解」，不追求像素级还原；复杂嵌套块/图片以文字标注代替。
- 仅只读，不提供任何写入、导出或修改能力。

## 自动化须知

部分站点对浏览器自动化操作检测严格，存在账号封禁风险；已尽量避免高频与异常交互，但仍无法完全排除。
