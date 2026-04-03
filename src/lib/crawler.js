import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";

import {
  detectMdSite,
  extractMarkdownLinks,
  resolveMarkdownLink,
} from "./detector.js";

async function fetchText(url, timeoutMs = 20000, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
  });

  return {
    ok: response.ok,
    status: response.status,
    text: await response.text(),
    url: response.url,
    headers: response.headers,
  };
}

function ensureInsideRoot(rootDir, relPath) {
  const resolvedRoot = path.resolve(rootDir);
  const destination = path.resolve(resolvedRoot, ...relPath.split("/"));
  const relative = path.relative(resolvedRoot, destination);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Refusing to write outside output directory: ${relPath}`);
  }
  return destination;
}

async function saveTextFile(rootDir, relPath, text) {
  const destination = ensureInsideRoot(rootDir, relPath);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, text, "utf8");
  return destination;
}

export async function detectMdSiteAtUrl({
  url,
  timeoutMs = 20000,
  fetchImpl = fetch,
}) {
  const page = await fetchText(url, timeoutMs, fetchImpl);
  if (!page.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${page.status}`);
  }
  return detectMdSite({ url: page.url, html: page.text });
}

export async function crawlMdSiteToLocal({
  url,
  outputDir,
  maxFiles = 200,
  timeoutMs = 20000,
  fetchImpl = fetch,
}) {
  const page = await fetchText(url, timeoutMs, fetchImpl);
  if (!page.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${page.status}`);
  }

  const detected = detectMdSite({ url: page.url, html: page.text });
  const baseUrl = new URL(page.url);
  const queue = [...detected.seedPaths];
  const seen = new Set(queue);
  const savedFiles = [];
  const failedFiles = [];

  while (queue.length > 0 && savedFiles.length < maxFiles) {
    const relPath = queue.shift();
    const absoluteUrl = new URL(relPath, baseUrl).toString();

    try {
      const file = await fetchText(absoluteUrl, timeoutMs, fetchImpl);
      if (!file.ok) {
        failedFiles.push({ path: relPath, status: file.status });
        continue;
      }

      await saveTextFile(outputDir, relPath, file.text);
      savedFiles.push(relPath);

      const links = extractMarkdownLinks(file.text);
      for (const link of links) {
        const resolved = resolveMarkdownLink(relPath, link);
        if (!resolved || seen.has(resolved)) continue;
        seen.add(resolved);
        queue.push(resolved);
      }
    } catch (error) {
      failedFiles.push({
        path: relPath,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const manifestContent = savedFiles.map(file => file).sort().join("\n");
  await saveTextFile(outputDir, "_all_md_files.txt", manifestContent);

  if (failedFiles.length > 0) {
    const failureContent = failedFiles
      .map(item =>
        [item.path, item.status ? `HTTP ${item.status}` : item.error].join("\t"),
      )
      .join("\n");
    await saveTextFile(outputDir, "_failed.txt", failureContent);
  }

  return {
    detected,
    outputDir: path.resolve(outputDir),
    baseUrl: baseUrl.toString(),
    savedCount: savedFiles.length,
    failedCount: failedFiles.length,
    savedFiles,
    failedFiles,
  };
}
