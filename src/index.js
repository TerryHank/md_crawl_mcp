#!/usr/bin/env node
import { randomUUID } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { detectMdSiteAtUrl, crawlMdSiteToLocal } from "./lib/crawler.js";

const TRANSPORT = (process.env.MCP_TRANSPORT ?? "stdio").trim().toLowerCase();
const MCP_HOST = process.env.MCP_HOST ?? "0.0.0.0";
const MCP_PORT = Number(process.env.MCP_PORT ?? "8766");
const MCP_PATH = process.env.MCP_PATH ?? "/mcp";
const MCP_BEARER_TOKEN = process.env.MCP_BEARER_TOKEN?.trim() || "";

function asResult(title, payload) {
  return {
    content: [
      { type: "text", text: `${title}\n\n${JSON.stringify(payload, null, 2)}` },
    ],
    structuredContent: payload,
  };
}

function asError(error) {
  return {
    content: [
      {
        type: "text",
        text: `md crawl failed: ${error instanceof Error ? error.message : String(error)}`,
      },
    ],
    isError: true,
  };
}

function buildServer() {
  const server = new McpServer({
    name: "md-crawl-mcp",
    version: "0.1.0",
  });

  server.tool(
    "detect_md_site",
    "Detect whether a site is Docsify-style or exposes markdown sources directly in the frontend.",
    {
      url: z.string().url().describe("The site entry URL."),
      timeoutMs: z
        .number()
        .int()
        .min(1000)
        .max(60000)
        .optional()
        .describe("Fetch timeout in milliseconds."),
    },
    async ({ url, timeoutMs }) => {
      try {
        const result = await detectMdSiteAtUrl({ url, timeoutMs });
        return asResult("Detected md site", result);
      } catch (error) {
        return asError(error);
      }
    },
  );

  server.tool(
    "crawl_md_site_to_local",
    "Crawl a Docsify-first markdown site and save all discovered markdown files to a local directory.",
    {
      url: z.string().url().describe("The site entry URL."),
      outputDir: z
        .string()
        .min(1)
        .describe("Absolute or relative local directory to save markdown files into."),
      maxFiles: z
        .number()
        .int()
        .min(1)
        .max(2000)
        .optional()
        .describe("Maximum number of markdown files to save."),
      timeoutMs: z
        .number()
        .int()
        .min(1000)
        .max(60000)
        .optional()
        .describe("Fetch timeout in milliseconds."),
    },
    async ({ url, outputDir, maxFiles, timeoutMs }) => {
      try {
        const result = await crawlMdSiteToLocal({
          url,
          outputDir,
          maxFiles,
          timeoutMs,
        });
        return asResult("Crawled md site", result);
      } catch (error) {
        return asError(error);
      }
    },
  );

  return server;
}

function requireBearer(req, res, next) {
  if (!MCP_BEARER_TOKEN) {
    res.status(500).json({ error: "MCP_BEARER_TOKEN is not configured" });
    return;
  }
  const expected = `Bearer ${MCP_BEARER_TOKEN}`;
  if ((req.headers.authorization || "") !== expected) {
    res.setHeader("WWW-Authenticate", 'Bearer realm="md-crawl-mcp"');
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

async function startStdio() {
  const server = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("md-crawl-mcp listening on stdio");
}

async function startHttp() {
  const app = createMcpExpressApp({ host: MCP_HOST });
  const transports = {};

  app.get("/healthz", (_req, res) => {
    res.status(200).json({
      ok: true,
      transport: "http",
      path: MCP_PATH,
      server: "md-crawl-mcp",
    });
  });

  const handlePost = async (req, res) => {
    try {
      const sessionId = req.headers["mcp-session-id"];
      let transport = sessionId ? transports[sessionId] : undefined;

      if (!transport) {
        if (!isInitializeRequest(req.body)) {
          res.status(400).json({
            jsonrpc: "2.0",
            error: {
              code: -32000,
              message: "Bad Request: No valid session ID provided",
            },
            id: null,
          });
          return;
        }

        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: newSessionId => {
            transports[newSessionId] = transport;
          },
        });
        transport.onclose = () => {
          if (transport.sessionId) delete transports[transport.sessionId];
        };
        transport.onerror = error =>
          console.error("MCP transport error:", error);
        const server = buildServer();
        await server.connect(transport);
      }

      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("Error handling MCP POST:", error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  };

  const handleGet = async (req, res) => {
    const sessionId = req.headers["mcp-session-id"];
    if (!sessionId || !transports[sessionId]) {
      res.status(400).send("Invalid or missing session ID");
      return;
    }
    await transports[sessionId].handleRequest(req, res);
  };

  const handleDelete = async (req, res) => {
    const sessionId = req.headers["mcp-session-id"];
    if (!sessionId || !transports[sessionId]) {
      res.status(400).send("Invalid or missing session ID");
      return;
    }
    await transports[sessionId].handleRequest(req, res);
  };

  app.post(MCP_PATH, requireBearer, handlePost);
  app.get(MCP_PATH, requireBearer, handleGet);
  app.delete(MCP_PATH, requireBearer, handleDelete);

  app.listen(MCP_PORT, MCP_HOST, () => {
    console.error(
      `md-crawl-mcp http listening on http://${MCP_HOST}:${MCP_PORT}${MCP_PATH}`,
    );
  });
}

if (TRANSPORT === "http") {
  startHttp().catch(error => {
    console.error("Fatal error starting md-crawl-mcp http:", error);
    process.exit(1);
  });
} else {
  startStdio().catch(error => {
    console.error("Fatal error starting md-crawl-mcp stdio:", error);
    process.exit(1);
  });
}
