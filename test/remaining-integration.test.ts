import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  AgentFlowError,
  AgentFlowServer,
  BudgetTracker,
  FileReplayStore,
  HookBus,
  InMemoryChannel,
  InMemoryVectorStore,
  ReplayRecorder,
  SecurityPolicy,
  SessionManager,
  SqliteStateStore,
  createTool,
  defineAgent,
  mockModel
} from "../src/index.js";

const tempDirs: string[] = [];
const servers: AgentFlowServer[] = [];

afterEach(async () => {
  await Promise.all(servers.map((server) => server.close()));
  servers.length = 0;
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("remaining production integration", () => {
  test("agent emits lifecycle hooks and budget usage around model and tools", async () => {
    const hooks = new HookBus();
    const seen: string[] = [];
    hooks.on("preModel", async ({ agentName }) => seen.push(`preModel:${agentName}`));
    hooks.on("postModel", async ({ agentName }) => seen.push(`postModel:${agentName}`));
    hooks.on("preToolUse", async ({ toolName }) => seen.push(`preTool:${toolName}`));
    hooks.on("postToolUse", async ({ toolName }) => seen.push(`postTool:${toolName}`));
    hooks.on("onRunComplete", async ({ agentName }) => seen.push(`complete:${agentName}`));

    const budget = new BudgetTracker({ maxModelCalls: 2, maxToolCalls: 1 });
    const tool = createTool({
      name: "echo",
      description: "Echo.",
      inputSchema: { type: "object" },
      execute: async (input) => input
    });
    const agent = defineAgent({
      name: "hooked",
      model: mockModel([{ tool: "echo", input: "ok" }, "done"]),
      tools: [tool],
      policy: new SecurityPolicy({ failClosedTools: false }),
      hooks,
      budget
    });

    await expect(agent.run("go")).resolves.toMatchObject({ output: "done" });
    expect(seen).toEqual([
      "preModel:hooked",
      "postModel:hooked",
      "preTool:echo",
      "postTool:echo",
      "preModel:hooked",
      "postModel:hooked",
      "complete:hooked"
    ]);
    expect(budget.snapshot()).toMatchObject({ modelCalls: 2, toolCalls: 1 });
  });

  test("budget exhaustion throws a structured AgentFlowError", async () => {
    const agent = defineAgent({
      name: "budgeted",
      model: mockModel("never"),
      budget: new BudgetTracker({ maxModelCalls: 0 })
    });

    await expect(agent.run("go")).rejects.toMatchObject({
      code: "BUDGET_EXCEEDED",
      name: "AgentFlowError"
    });
  });

  test("structured errors include code, phase, retryability, and cause", () => {
    const cause = new Error("low-level");
    const error = new AgentFlowError("TOOL_FAILED", "tool exploded", {
      phase: "tool",
      retryable: true,
      cause
    });

    expect(error.toJSON()).toMatchObject({
      code: "TOOL_FAILED",
      message: "tool exploded",
      phase: "tool",
      retryable: true
    });
  });

  test("file replay store persists artifacts as jsonl", async () => {
    const dir = await mkdtemp(join(tmpdir(), "agentflow-replay-"));
    tempDirs.push(dir);
    const store = new FileReplayStore(join(dir, "runs.jsonl"));
    const recorder = new ReplayRecorder([store]);
    const agent = defineAgent({
      name: "persist-replay",
      model: mockModel("saved"),
      replay: recorder
    });

    await agent.run("hello");

    const content = await readFile(join(dir, "runs.jsonl"), "utf8");
    expect(JSON.parse(content.trim())).toMatchObject({ agentName: "persist-replay", output: "saved" });
  });

  test("sqlite state store creates a queryable sqlite database when node sqlite is available", async () => {
    const dir = await mkdtemp(join(tmpdir(), "agentflow-sqlite-"));
    tempDirs.push(dir);
    const file = join(dir, "state.sqlite");
    const store = new SqliteStateStore(file);

    await store.set({
      runId: "r1",
      agentName: "agent",
      status: "completed",
      input: "in",
      output: "out",
      updatedAt: "now"
    });

    expect((await store.get("r1"))?.output).toBe("out");
    expect(await store.backend()).toBe("sqlite");
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
    const db = new DatabaseSync(file);
    try {
      expect(db.prepare("select output from run_states where run_id = ?").get("r1")).toMatchObject({
        output: "out"
      });
    } finally {
      db.close();
    }
  });

  test("in-memory vector store returns nearest records", async () => {
    const store = new InMemoryVectorStore<{ id: string; vector: number[]; text: string }>();
    await store.upsert({ id: "a", vector: [1, 0], text: "alpha" });
    await store.upsert({ id: "b", vector: [0, 1], text: "beta" });

    const results = await store.query([0.9, 0.1], 1);

    expect(results).toEqual([{ id: "a", vector: [1, 0], text: "alpha" }]);
  });

  test("server webhook endpoint normalizes inbound payloads and delivers channel replies", async () => {
    const channel = new InMemoryChannel("slack");
    const sessions = new SessionManager().bindChannel("slack", "C1", {
      agentName: "assistant",
      threadId: "t1"
    });
    const agent = defineAgent({ name: "assistant", model: mockModel("reply") });
    const server = new AgentFlowServer({ agents: [agent], channels: [channel], sessions });
    servers.push(server);
    const address = await server.listen(0);

    const response = await fetch(`${address.url}/webhooks/slack`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: { channel: "C1", user: "U1", text: "hello" } })
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ delivered: true, output: "reply" });
    expect(channel.sent).toEqual([{ channel: "slack", conversationId: "C1", text: "reply" }]);
  });
});
