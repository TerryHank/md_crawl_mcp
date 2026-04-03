# md_crawl_mcp

一个 `Docsify-first` 的 MCP 服务器，用于识别“前端直接公开 Markdown 源文件”的站点，并把这些 `.md` 文件递归保存到本地。

当前版本优先支持：

- `Docsify`
- HTML 中直接暴露 `.md` 链接的轻量文档站

它不尝试覆盖所有文档前端框架，也不做完整浏览器渲染。

## 工具

### `detect_md_site`

检测目标站点是否符合 `Docsify-first` 抓取路径，返回：

- 站点类型
- 检测依据
- 预估入口 Markdown 路径

### `crawl_md_site_to_local`

从入口页面出发，按 `Docsify-first` 规则递归抓取 Markdown 并保存到本地目录。

输出包括：

- 保存目录
- 成功文件数
- 失败文件数
- 已保存文件列表

## 安装

```bash
npm install
```

## 本地运行

### `stdio`

```bash
node src/index.js
```

### `HTTP MCP`

```bash
MCP_TRANSPORT=http \
MCP_HOST=0.0.0.0 \
MCP_PORT=8766 \
MCP_PATH=/mcp \
MCP_BEARER_TOKEN=your-token \
node src/index.js
```

健康检查：

```text
http://<host>:8766/healthz
```

MCP 地址：

```text
http://<host>:8766/mcp
```

## 测试

```bash
npm test
```

## 抓取规则

当前版本的核心规则：

1. 先抓入口 HTML
2. 检测 `window.$docsify`、`docsify@4.js`、`$docsify` 等标志
3. 使用默认种子文件：
   - `README.md`
   - `_sidebar.md`
   - `_navbar.md`
   - `en/README.md`
   - `en/_sidebar.md`
   - `zh-cn/README.md`
   - `zh-cn/_sidebar.md`
4. 从已下载 Markdown 中提取 `[text](path)` 链接
5. 对无扩展名路径补 `.md`
6. 对目录路径补 `README.md`
7. 按原目录结构落盘到本地

## 适用边界

适合：

- Docsify 文档站
- Markdown 源文件可直接从前端公开访问的站点

不适合：

- 完全依赖客户端路由且不暴露 `.md` 源的站点
- 需要登录、鉴权或强反爬的站点
- 需要 Playwright 渲染后才能拿到正文的站点
