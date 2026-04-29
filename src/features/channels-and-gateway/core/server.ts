import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import type { AddressInfo } from "node:net";
import type { Agent } from "../../../agent.js";
import type { AgentEvent } from "../../../types.js";
import type { ChannelAdapter } from "../../../channel.js";
import type { SessionManager } from "../../../session.js";
import { WebhookTransport } from "../../../transport.js";

export interface AgentFlowServerConfig {
  agents: Agent[];
  channels?: ChannelAdapter[];
  sessions?: SessionManager;
  /** Absolute path to a directory served at /ui. Defaults to the bundled web app. */
  uiDir?: string;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_UI_DIR = path.resolve(HERE, "../../../../web");
const UI_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

export interface ListenAddress {
  port: number;
  url: string;
}

export class AgentFlowServer {
  private readonly agents = new Map<string, Agent>();
  private readonly channels = new Map<string, ChannelAdapter>();
  private readonly sessions: SessionManager | undefined;
  private readonly webhooks = new WebhookTransport();
  private readonly uiDir: string;
  private server?: http.Server;
  private ws?: WebSocketServer;

  constructor(config: AgentFlowServerConfig) {
    for (const agent of config.agents) {
      this.agents.set(agent.name, agent);
    }
    for (const channel of config.channels ?? []) {
      this.channels.set(channel.name, channel);
    }
    this.sessions = config.sessions;
    this.uiDir = config.uiDir ?? DEFAULT_UI_DIR;
  }

  async listen(port: number, hostname = "127.0.0.1"): Promise<ListenAddress> {
    this.server = http.createServer((request, response) => {
      void this.handleHttp(request, response);
    });
    this.ws = new WebSocketServer({ noServer: true });
    this.server.on("upgrade", (request, socket, head) => {
      this.ws?.handleUpgrade(request, socket, head, (client) => {
        void this.handleWebSocket(request.url ?? "", client);
      });
    });

    await new Promise<void>((resolve) => {
      this.server?.listen(port, hostname, resolve);
    });

    const address = this.server.address() as AddressInfo;
    return { port: address.port, url: `http://${hostname}:${address.port}` };
  }

  async close(): Promise<void> {
    await Promise.all([
      new Promise<void>((resolve) => {
        if (!this.ws) {
          resolve();
          return;
        }
        this.ws.close(() => resolve());
      }),
      new Promise<void>((resolve, reject) => {
        if (!this.server) {
          resolve();
          return;
        }
        this.server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      })
    ]);
  }

  private async handleHttp(
    request: http.IncomingMessage,
    response: http.ServerResponse
  ): Promise<void> {
    try {
      const url = new URL(request.url ?? "/", "http://agentflow.local");

      if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/ui" || url.pathname.startsWith("/ui/"))) {
        await this.serveUi(url.pathname, response);
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/agents") {
        this.sendJson(response, 200, {
          agents: Array.from(this.agents.values()).map((agent) => ({
            name: agent.name,
            description: (agent as { description?: string }).description ?? null,
            model: (agent as { model?: { name?: string } }).model?.name ?? null
          }))
        });
        return;
      }

      const webhookMatch = url.pathname.match(/^\/webhooks\/([^/]+)$/);
      if (webhookMatch && request.method === "POST") {
        await this.handleWebhook(webhookMatch[1] ?? "generic", request, response);
        return;
      }

      const match = url.pathname.match(/^\/agents\/([^/]+)\/(runs|events)$/);
      if (!match || request.method !== "POST") {
        this.sendJson(response, 404, { error: "Not found" });
        return;
      }

      const agent = this.agents.get(decodeURIComponent(match[1] ?? ""));
      if (!agent) {
        this.sendJson(response, 404, { error: "Agent not found" });
        return;
      }

      const body = await readJson(request);
      const input = typeof body.input === "string" ? body.input : "";
      const threadId = typeof body.threadId === "string" ? body.threadId : undefined;

      if (match[2] === "events") {
        response.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache",
          connection: "close"
        });
        const result = await agent.run(input, {
          threadId,
          onEvent: (event) => {
            response.write(formatSse(event));
          }
        });
        response.write(formatSse({
          type: "run.completed",
          runId: result.runId,
          agentName: agent.name,
          timestamp: new Date().toISOString(),
          data: { output: result.output }
        }));
        response.end();
        return;
      }

      const result = await agent.run(input, { threadId });
      this.sendJson(response, 200, {
        runId: result.runId,
        output: result.output,
        toolResults: result.toolResults,
        trace: result.trace
      });
    } catch (error) {
      this.sendJson(response, 500, {
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  private async handleWebhook(
    kind: string,
    request: http.IncomingMessage,
    response: http.ServerResponse
  ): Promise<void> {
    const body = await readJson(request);
    const channelKind = isKnownWebhookKind(kind) ? kind : "generic";
    const message = this.webhooks.normalize(channelKind, body);
    const binding = this.sessions?.resolve(message.channel, message.conversationId);
    if (!binding) {
      this.sendJson(response, 404, { error: "Session binding not found" });
      return;
    }
    const agent = this.agents.get(binding.agentName);
    if (!agent) {
      this.sendJson(response, 404, { error: "Agent not found" });
      return;
    }
    const result = await agent.run(message.text, { threadId: binding.threadId });
    const channel = this.channels.get(message.channel);
    await channel?.send({
      channel: message.channel,
      conversationId: message.conversationId,
      text: result.output
    });
    this.sendJson(response, 200, { delivered: Boolean(channel), output: result.output });
  }

  private async handleWebSocket(path: string, client: import("ws").WebSocket): Promise<void> {
    const url = new URL(path, "ws://agentflow.local");
    const match = url.pathname.match(/^\/agents\/([^/]+)\/ws$/);
    const agent = match ? this.agents.get(decodeURIComponent(match[1] ?? "")) : undefined;
    if (!agent) {
      client.close(1008, "Agent not found");
      return;
    }

    client.on("message", (data) => {
      void (async () => {
        const body = JSON.parse(data.toString()) as { input?: unknown; threadId?: unknown };
        const input = typeof body.input === "string" ? body.input : "";
        const threadId = typeof body.threadId === "string" ? body.threadId : undefined;
        const result = await agent.run(input, {
          threadId,
          onEvent: (event) => client.send(JSON.stringify({ event }))
        });
        client.send(JSON.stringify({ result }));
      })().catch((error) => {
        client.send(
          JSON.stringify({ error: error instanceof Error ? error.message : String(error) })
        );
      });
    });
  }

  private sendJson(response: http.ServerResponse, status: number, body: unknown): void {
    response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(body));
  }

  private async serveUi(pathname: string, response: http.ServerResponse): Promise<void> {
    const rel = pathname === "/" || pathname === "/ui" || pathname === "/ui/"
      ? "index.html"
      : pathname.replace(/^\/ui\//, "");
    const safeRel = rel.replace(/\.\.\//g, "");
    const fullPath = path.join(this.uiDir, safeRel);
    if (!fullPath.startsWith(this.uiDir)) {
      this.sendJson(response, 403, { error: "Forbidden" });
      return;
    }
    try {
      const data = await fs.readFile(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      response.writeHead(200, {
        "content-type": UI_MIME[ext] ?? "application/octet-stream",
        "cache-control": "no-cache"
      });
      response.end(data);
    } catch {
      this.sendJson(response, 404, { error: "UI asset not found", path: safeRel });
    }
  }
}

async function readJson(request: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) {
    return {};
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

function formatSse(event: AgentEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

function isKnownWebhookKind(value: string): value is "slack" | "discord" | "telegram" | "email" | "generic" {
  return ["slack", "discord", "telegram", "email", "generic"].includes(value);
}
