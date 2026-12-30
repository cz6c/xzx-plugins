# e-dingtalk

钉钉文档链接内容读取 MCP。不依赖企业管理员权限、不创建钉钉应用、不保存应用密钥，复用用户本人在浏览器里的登录态。

## 原理

1. 调用 `dingtalk_doc_read(url)` 时启动一个带独立 `--user-data-dir` 的可见 Chrome，打开目标链接。
2. 首次（或登录态过期）请用户在弹出的窗口扫码登录公司钉钉文档。
3. 登录态持久化到专用 profile，读取完成后关闭 Chrome。
4. 下次调用复用同一 profile，通常无需再次登录。

专用 profile 默认位于 `C:\Users\chenzhibin\.workbuddy\e-dingtalk-profile`（仓库外，不进 git），可通过环境变量 `DINGTALK_PROFILE_DIR` 覆盖。

## 工具

| 工具 | 说明 |
| --- | --- |
| `dingtalk_doc_read(url, waitLoginSeconds?, maxChars?)` | 读取正文，返回 AI 可直接理解的 Markdown（标题层级、段落、列表、表格、代码块；剔除工具栏噪声） |
| `dingtalk_doc_status()` | 查看专用 profile 与登录态缓存元信息，不输出凭证 |
| `dingtalk_doc_probe(url, waitLoginSeconds?)` | 诊断页面 DOM 结构与候选正文容器，排查读取失败 |

## 当前限制

- 读取需要本机 Chrome / Edge 与用户本人对目标文档的访问权限；登录态过期时需再扫码一次。
- 正文抽取面向「AI 阅读与理解」，不追求像素级还原；复杂嵌套块/图片以文字标注代替。
- 仅只读，不提供任何写入、导出或修改能力。

## 自动化须知

部分站点对浏览器自动化操作检测严格，存在账号封禁风险；已尽量避免高频与异常交互，但仍无法完全排除。
