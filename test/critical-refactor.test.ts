import { readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import {
  AgentFlowKernel,
  ApprovalPolicyAdapter,
  ApprovalQueue,
  ConfigLoader,
  EvalHarness,
  FeatureCatalog,
  PluginRegistry,
  RepoAdvantageCatalog,
  SecurityPolicy,
  WorkQueue,
  createTool,
  defineAgent,
  mockModel
} from "../src/index.js";

const rootCompatibilityFiles = [
  "adapters",
  "agent",
  "budget",
  "builtin-tools",
  "channel",
  "configuration",
  "evaluations",
  "governance",
  "hooks",
  "mcp",
  "memory",
  "models",
  "providers",
  "replay",
  "sandbox",
  "scheduler",
  "security",
  "server",
  "session",
  "skills",
  "state-stores",
  "team",
  "telemetry",
  "tool",
  "transport",
  "workers",
  "workflow"
];

describe("critical ownership refactor", () => {
  test("root implementation files are compatibility barrels only", async () => {
    for (const file of rootCompatibilityFiles) {
      const source = await readFile(`src/${file}.ts`, "utf8");
      const meaningful = source
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith("//"));

      expect(meaningful.every((line) => line.startsWith("export "))).toBe(true);
      expect(source).not.toContain("class ");
      expect(source).not.toContain("function ");
    }
  });

  test("feature modules own real implementation files below their layers", async () => {
    const agentSource = await readFile("src/features/agent-runtime/core/agent.ts", "utf8");
    const serverSource = await readFile("src/features/channels-and-gateway/core/server.ts", "utf8");
    const securitySource = await readFile("src/features/security/core/security.ts", "utf8");

    expect(agentSource).toContain("export class Agent");
    expect(serverSource).toContain("export class AgentFlowServer");
    expect(securitySource).toContain("export class SecurityPolicy");
  });

  test("repo advantages point to implemented APIs and tests", () => {
    for (const repo of RepoAdvantageCatalog) {
      expect(repo.implementedBy.length).toBeGreaterThan(0);
      for (const item of repo.implementedBy) {
        expect(item.feature).toBeTruthy();
        expect(item.api.length).toBeGreaterThan(0);
        expect(item.tests.length).toBeGreaterThan(0);
      }
    }
  });

  test("approval policy adapter gates tool execution through approval decisions", async () => {
    const approvals = new ApprovalQueue();
    const request = await approvals.request({
      subject: "tool:deploy",
      action: "execute",
      risk: "high",
      reason: "Deployment needs approval"
    });
    const tool = createTool({
      name: "deploy",
      description: "Deploy.",
      inputSchema: { type: "object" },
      execute: async () => "deployed"
    });
    const agent = defineAgent({
      name: "release",
      model: mockModel([{ tool: "deploy", input: {} }, "ok"]),
      tools: [tool],
      policy: new ApprovalPolicyAdapter(approvals)
    });

    await expect(agent.run("ship")).rejects.toThrow("pending");

    await approvals.approve(request.id, "operator");
    await expect(agent.run("ship")).resolves.toMatchObject({ output: "ok" });
  });

  test("worker leases expire, reclaim, retry, and dead-letter failed work", async () => {
    const queue = new WorkQueue({ visibilityTimeoutMs: 10, maxAttempts: 2 });
    await queue.enqueue({ type: "fail", payload: {} });

    const first = await queue.claim("worker-a");
    expect(first?.lease?.workerId).toBe("worker-a");

    await new Promise((resolve) => setTimeout(resolve, 15));
    const reclaimed = await queue.claim("worker-b");
    expect(reclaimed?.lease?.workerId).toBe("worker-b");

    await queue.fail(reclaimed!.id, new Error("boom"));
    const retry = await queue.claim("worker-c");
    await queue.fail(retry!.id, new Error("boom again"));

    expect(queue.deadLetter()).toHaveLength(1);
  });

  test("config schema validates typed feature configuration", () => {
    const loader = new ConfigLoader({
      defaults: { provider: "mock", localOnly: false },
      schema: {
        provider: "string",
        localOnly: "boolean",
        budget: { maxModelCalls: "number" }
      }
    });

    expect(loader.load({ budget: { maxModelCalls: 3 } })).toMatchObject({
      provider: "mock",
      localOnly: false,
      budget: { maxModelCalls: 3 }
    });
    expect(() => loader.load({ localOnly: "nope" })).toThrow("Invalid config");
  });

  test("eval harness can run an agent scenario and include trace plus replay metadata", async () => {
    const agent = defineAgent({
      name: "eval-agent",
      model: mockModel("expected")
    });
    const harness = new EvalHarness();
    const report = await harness.runAgentScenarios([
      { id: "scenario-1", input: "go", expected: "expected", agent }
    ]);

    expect(report.passed).toBe(1);
    expect(report.cases[0]).toMatchObject({
      id: "scenario-1",
      actual: "expected",
      replayable: true
    });
    expect(report.cases[0]?.traceEvents.length).toBeGreaterThan(0);
  });

  test("plugin registry drives skill lifecycle hooks", async () => {
    const events: string[] = [];
    const registry = new PluginRegistry();
    registry.register({
      name: "audit",
      onLoad: async () => events.push("load"),
      onSkillInstall: async ({ skillName }) => events.push(`install:${skillName}`),
      onRun: async ({ input }) => events.push(`run:${input}`)
    });

    await registry.loadAll();
    await registry.installSkill({ skillName: "summarize" });
    await registry.run({ input: "hello" });

    expect(events).toEqual(["load", "install:summarize", "run:hello"]);
  });

  test("kernel exposes expanded feature subsystems", () => {
    const kernel = new AgentFlowKernel();

    expect(kernel.approvals).toBeInstanceOf(ApprovalQueue);
    expect(kernel.workers).toBeInstanceOf(WorkQueue);
    expect(kernel.plugins).toBeInstanceOf(PluginRegistry);
    expect(FeatureCatalog.groups.map((group) => group.id)).toContain("governance");
  });
});
