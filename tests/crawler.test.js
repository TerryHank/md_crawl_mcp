import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";

import { crawlMdSiteToLocal } from "../src/lib/crawler.js";

function startFixtureServer() {
  const pages = new Map([
    [
      "/",
      {
        status: 200,
        body: `<!doctype html><html><head><title>Fixture Docs</title></head><body><div id="app"></div><script>window.$docsify={loadSidebar:true}</script><script src="docsify@4.js"></script></body></html>`,
        type: "text/html; charset=utf-8",
      },
    ],
    [
      "/README.md",
      {
        status: 200,
        body: "# Home\n\n- [Guide](guide/intro)\n",
        type: "text/markdown; charset=utf-8",
      },
    ],
    [
      "/_sidebar.md",
      {
        status: 200,
        body: "- [Guide](guide/intro)\n- [中文](zh-cn/README.md)\n",
        type: "text/markdown; charset=utf-8",
      },
    ],
    [
      "/guide/intro.md",
      {
        status: 200,
        body: "# Intro\n\n- [Nested](nested/next.md)\n",
        type: "text/markdown; charset=utf-8",
      },
    ],
    [
      "/guide/nested/next.md",
      {
        status: 200,
        body: "# Next\n",
        type: "text/markdown; charset=utf-8",
      },
    ],
    [
      "/zh-cn/README.md",
      {
        status: 200,
        body: "# 中文首页\n",
        type: "text/markdown; charset=utf-8",
      },
    ],
  ]);

  const server = createServer((req, res) => {
    const page = pages.get(req.url);
    if (!page) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    res.writeHead(page.status, { "Content-Type": page.type });
    res.end(page.body);
  });

  return new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
    server.on("error", reject);
  });
}

test("crawlMdSiteToLocal 递归抓取 Docsify markdown 并落盘", async () => {
  const server = await startFixtureServer();
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/`;
  const outputDir = await mkdtemp(path.join(tmpdir(), "md-crawl-mcp-"));

  try {
    const result = await crawlMdSiteToLocal({
      url: baseUrl,
      outputDir,
      maxFiles: 20,
    });

    assert.equal(result.detected.type, "docsify");
    assert.equal(result.savedCount, 5);
    assert.ok(result.savedFiles.includes("README.md"));
    assert.ok(result.savedFiles.includes("_sidebar.md"));
    assert.ok(result.savedFiles.includes("guide/intro.md"));
    assert.ok(result.savedFiles.includes("guide/nested/next.md"));
    assert.ok(result.savedFiles.includes("zh-cn/README.md"));

    const readmePath = path.join(outputDir, "README.md");
    const nestedPath = path.join(outputDir, "guide", "nested", "next.md");
    const manifestPath = path.join(outputDir, "_all_md_files.txt");

    assert.equal(existsSync(readmePath), true);
    assert.equal(existsSync(nestedPath), true);
    assert.equal(existsSync(manifestPath), true);

    const nestedContent = await readFile(nestedPath, "utf8");
    assert.match(nestedContent, /# Next/);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
