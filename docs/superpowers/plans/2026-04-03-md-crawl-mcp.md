# md_crawl_mcp 实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 实现一个 `Docsify-first` 的 MCP 服务器，用于检测“前端直接公开 Markdown 源文件”的文档站，并将其递归抓取到本地目录。

**架构：** 服务器分为两层：一层是纯函数核心库，负责站点检测、链接归一化和 Markdown 递归抓取；另一层是 MCP 入口，暴露 `detect_md_site` 与 `crawl_md_site_to_local` 两个工具，并同时支持 `stdio` 与 `streamable-http`。

**技术栈：** Node.js、`@modelcontextprotocol/sdk`、`express`、`zod`、Node 内置 `node:test`

---

### 任务 1：建立项目骨架与失败测试

**文件：**
- 创建：`package.json`
- 创建：`.gitignore`
- 创建：`tests/detector.test.js`
- 创建：`tests/crawler.test.js`

- [ ] 编写站点检测失败测试
- [ ] 编写递归抓取失败测试
- [ ] 运行 `node --test`，确认因模块缺失或行为缺失而失败

### 任务 2：实现核心库

**文件：**
- 创建：`src/lib/detector.js`
- 创建：`src/lib/crawler.js`

- [ ] 实现 Docsify 检测
- [ ] 实现 Markdown 链接归一化
- [ ] 实现递归抓取与本地落盘
- [ ] 运行 `node --test`，确认核心测试通过

### 任务 3：实现 MCP 入口

**文件：**
- 创建：`src/index.js`

- [ ] 注册 `detect_md_site`
- [ ] 注册 `crawl_md_site_to_local`
- [ ] 增加 `stdio` 与 `HTTP MCP` 双传输支持
- [ ] 运行导入级验证，确认入口可启动

### 任务 4：补文档与交付

**文件：**
- 创建：`README.md`

- [ ] 写清工具能力、启动方式、HTTP 配置和输出目录行为
- [ ] 重新运行测试与入口验证
- [ ] 提交并推送到 `origin/main`
