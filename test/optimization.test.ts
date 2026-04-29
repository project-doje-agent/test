import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  InMemoryMemoryStore,
  JsonFileStateStore,
  SqliteStateStore,
  WorkQueue,
  createTool,
  defineAgent,
  mockModel
} from "../src/index.js";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("optimization contracts", () => {
  test("agent indexes tools once and exposes lookup stats for regression checks", async () => {
    const agent = defineAgent({
      name: "indexed",
      model: mockModel([{ tool: "t99", input: {} }, "ok"]),
      tools: Array.from({ length: 100 }, (_, index) =>
        createTool({
          name: `t${index}`,
          description: "tool",
          inputSchema: { type: "object" },
          execute: async () => index
        })
      ),
      policy: { async checkTool() { return { allowed: true }; } }
    });

    await expect(agent.run("go")).resolves.toMatchObject({ output: "ok" });
    expect(agent.diagnostics().toolCount).toBe(100);
    expect(agent.diagnostics().toolLookupMode).toBe("map");
  });

  test("memory store keeps normalized records and namespace/tag indexes", async () => {
    const memory = new InMemoryMemoryStore();
    await memory.put({ namespace: "user", text: "Local Models Matter", tags: ["privacy"] });
    await memory.put({ namespace: "project", text: "Remote endpoint", tags: ["network"] });

    expect(await memory.search("local", { namespace: "user", tags: ["privacy"] })).toHaveLength(1);
    expect(memory.diagnostics()).toMatchObject({
      records: 2,
      namespaceIndexes: 2,
      tagIndexes: 2
    });
  });

  test("json state store batches writes until flush", async () => {
    const dir = await mkdtemp(join(tmpdir(), "agentflow-json-opt-"));
    tempDirs.push(dir);
    const store = new JsonFileStateStore(join(dir, "state.json"), { autoFlush: false });

    await store.set({
      runId: "r1",
      agentName: "a",
      status: "completed",
      input: "in",
      output: "out",
      updatedAt: "now"
    });

    expect(store.diagnostics().dirty).toBe(true);
    expect((await store.get("r1"))?.output).toBe("out");
    await store.flush();
    expect(store.diagnostics().dirty).toBe(false);
  });

  test("sqlite state store reuses one open connection and closes explicitly", async () => {
    const dir = await mkdtemp(join(tmpdir(), "agentflow-sqlite-opt-"));
    tempDirs.push(dir);
    const store = new SqliteStateStore(join(dir, "state.sqlite"));

    await store.set({
      runId: "r1",
      agentName: "a",
      status: "completed",
      input: "in",
      output: "out",
      updatedAt: "now"
    });
    await store.get("r1");

    expect(store.diagnostics().openCount).toBe(1);
    store.close();
    expect(store.diagnostics().closed).toBe(true);
  });

  test("work queue tracks queued ids without scanning all completed jobs", async () => {
    const queue = new WorkQueue();
    for (let index = 0; index < 20; index += 1) {
      await queue.enqueue({ type: "ok", payload: index });
    }
    for (let index = 0; index < 10; index += 1) {
      const item = await queue.claim("worker");
      await queue.complete(item!.id, "ok");
    }

    expect(queue.queued()).toHaveLength(10);
    expect(queue.diagnostics()).toMatchObject({
      total: 20,
      queued: 10,
      completed: 10
    });
  });
});
