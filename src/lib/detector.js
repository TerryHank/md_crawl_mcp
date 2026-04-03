import path from "node:path";

const { posix } = path;

const DEFAULT_SEED_PATHS = [
  "README.md",
  "_sidebar.md",
  "_navbar.md",
  "en/README.md",
  "en/_sidebar.md",
  "zh-cn/README.md",
  "zh-cn/_sidebar.md",
];

export function extractMarkdownLinks(markdown) {
  const matches = markdown.matchAll(/\[[^\]]*\]\(([^)]+)\)/g);
  return Array.from(matches, match => match[1]);
}

export function extractHtmlMarkdownHints(html) {
  const hints = new Set();
  const matches = html.matchAll(/(?:href|src)=["']([^"']+)["']/g);

  for (const match of matches) {
    const value = match[1];
    if (
      value.endsWith(".md") ||
      value === "/en/" ||
      value === "/zh-cn/" ||
      value === "en/" ||
      value === "zh-cn/"
    ) {
      hints.add(value);
    }
  }

  return Array.from(hints);
}

export function resolveMarkdownLink(currentDocPath, href) {
  if (!href || typeof href !== "string") return null;
  const trimmed = href.trim();

  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("javascript:")
  ) {
    return null;
  }

  let normalized = trimmed.replace(/\\/g, "/");
  normalized = normalized.split("#")[0].split("?")[0];

  if (!normalized) return null;

  if (normalized.startsWith("/")) {
    normalized = normalized.slice(1);
  } else {
    const baseDir =
      currentDocPath && currentDocPath.includes("/")
        ? posix.dirname(currentDocPath)
        : "";
    normalized = posix.normalize(posix.join(baseDir, normalized));
  }

  if (!normalized || normalized === ".") {
    normalized = "README.md";
  }

  if (normalized.endsWith("/")) {
    normalized = `${normalized}README.md`;
  }

  if (normalized.startsWith("../") || normalized === "..") {
    return null;
  }

  const ext = posix.extname(normalized);
  if (!ext) {
    normalized = `${normalized}.md`;
  } else if (ext.toLowerCase() !== ".md") {
    return null;
  }

  return posix.normalize(normalized);
}

function extractTitle(html) {
  const match = html.match(/<title>([^<]+)<\/title>/i);
  return match ? match[1].trim() : null;
}

export function detectMdSite({ url, html }) {
  const reasons = [];
  const htmlHints = extractHtmlMarkdownHints(html);
  const docsifyMarkers = [
    /window\.\$docsify/,
    /\$docsify\s*=/,
    /docsify@?\d*/i,
    /loadSidebar\s*:/,
  ];

  const isDocsify = docsifyMarkers.some(pattern => pattern.test(html));
  if (isDocsify) reasons.push("Detected Docsify markers in HTML");
  if (htmlHints.length > 0) reasons.push("Detected markdown-like links in HTML");

  const seeds = new Set(DEFAULT_SEED_PATHS);
  for (const hint of htmlHints) {
    const resolved = resolveMarkdownLink("README.md", hint);
    if (resolved) seeds.add(resolved);
  }

  return {
    url,
    title: extractTitle(html),
    isDocsify,
    type: isDocsify
      ? "docsify"
      : htmlHints.length > 0
        ? "html-markdown-links"
        : "unknown",
    reasons,
    seedPaths: Array.from(seeds),
    htmlHintPaths: htmlHints,
  };
}
