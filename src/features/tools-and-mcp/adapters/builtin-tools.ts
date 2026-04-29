import { readFile, writeFile } from "node:fs/promises";
import { join, normalize, relative } from "node:path";
import { Registry } from "../../../registry.js";
import { createTool } from "../../../tool.js";
import type { SandboxAdapter, ToolDefinition } from "../../../types.js";

export interface BuiltinToolsConfig {
  workspaceRoot: string;
  sandbox: SandboxAdapter;
}

export function createBuiltinTools(config: BuiltinToolsConfig): Registry<ToolDefinition> {
  const registry = new Registry<ToolDefinition>();

  registry.register(createTool({
    name: "fs.read",
    description: "Read a UTF-8 file inside the configured workspace.",
    inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
    execute: async (input: { path: string }) => {
      const path = resolveInside(config.workspaceRoot, input.path);
      return { path: input.path, content: await readFile(path, "utf8") };
    }
  }));

  registry.register(createTool({
    name: "fs.write",
    description: "Write a UTF-8 file inside the configured workspace.",
    inputSchema: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
    execute: async (input: { path: string; content: string }) => {
      const path = resolveInside(config.workspaceRoot, input.path);
      await writeFile(path, input.content);
      return { path: input.path, bytes: Buffer.byteLength(input.content) };
    }
  }));

  registry.register(createTool({
    name: "shell.exec",
    description: "Run a shell command through the configured sandbox.",
    inputSchema: { type: "object", properties: { command: { type: "string" } }, required: ["command"] },
    execute: async (input: { command: string }) => config.sandbox.exec({ command: input.command, cwd: config.workspaceRoot })
  }));

  registry.register(createTool({
    name: "http.fetch",
    description: "Fetch text from a URL.",
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
    execute: async (input: { url: string }) => {
      const response = await fetch(input.url);
      return { status: response.status, body: await response.text() };
    }
  }));

  registry.register(createTool({
    name: "json.transform",
    description: "Parse JSON text.",
    inputSchema: { type: "object", properties: { json: { type: "string" } }, required: ["json"] },
    execute: async (input: { json: string }) => JSON.parse(input.json)
  }));

  registry.register(createTool({
    name: "text.search",
    description: "Search for a substring in text.",
    inputSchema: { type: "object" },
    execute: async (input: { text: string; query: string }) => ({
      found: input.text.includes(input.query),
      index: input.text.indexOf(input.query)
    })
  }));

  return registry;
}

function resolveInside(root: string, path: string): string {
  const resolved = normalize(join(root, path));
  const rel = relative(root, resolved);
  if (rel.startsWith("..") || rel === "..") {
    throw new Error(`Path escapes workspace: ${path}`);
  }
  return resolved;
}
