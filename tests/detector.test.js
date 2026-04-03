import test from "node:test";
import assert from "node:assert/strict";

import {
  detectMdSite,
  resolveMarkdownLink,
  extractMarkdownLinks,
} from "../src/lib/detector.js";

test("detectMdSite 识别 Docsify 站点并给出种子路径", () => {
  const html = `<!doctype html>
  <html>
    <head>
      <title>Scepter-Wiki</title>
    </head>
    <body>
      <div id="app"></div>
      <script>
        window.$docsify = { loadSidebar: true, loadNavbar: true };
      </script>
      <script src="plugins/js/docsify@4.js"></script>
    </body>
  </html>`;

  const result = detectMdSite({
    url: "https://wiki.vzense.com/",
    html,
  });

  assert.equal(result.type, "docsify");
  assert.equal(result.isDocsify, true);
  assert.equal(result.title, "Scepter-Wiki");
  assert.ok(result.seedPaths.includes("README.md"));
  assert.ok(result.seedPaths.includes("_sidebar.md"));
  assert.ok(result.seedPaths.includes("_navbar.md"));
});

test("resolveMarkdownLink 处理相对路径、锚点和无扩展名链接", () => {
  assert.equal(
    resolveMarkdownLink("_sidebar.md", "zh-cn/Quickstart/Quickstart#_1-设备连接"),
    "zh-cn/Quickstart/Quickstart.md",
  );
  assert.equal(
    resolveMarkdownLink("zh-cn/ScepterSDK/Overview.md", "../Quickstart/Quickstart"),
    "zh-cn/Quickstart/Quickstart.md",
  );
  assert.equal(resolveMarkdownLink("README.md", "/en/"), "en/README.md");
  assert.equal(resolveMarkdownLink("README.md", "https://example.com/a.md"), null);
});

test("extractMarkdownLinks 从 markdown 文本提取链接", () => {
  const markdown = `
- [概述](README.md)
- [快速开始](zh-cn/Quickstart/Quickstart#intro)
- [外链](https://example.com)
`;

  const links = extractMarkdownLinks(markdown);
  assert.deepEqual(links, [
    "README.md",
    "zh-cn/Quickstart/Quickstart#intro",
    "https://example.com",
  ]);
});
