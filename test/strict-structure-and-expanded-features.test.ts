import { access } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import {
  ApprovalQueue,
  ConfigLoader,
  EvalHarness,
  FeatureCatalog,
  MigrationRunner,
  WorkQueue,
  featureModules
} from "../src/index.js";
import * as configuration from "../src/features/configuration/index.js";
import * as evaluations from "../src/features/evaluations/index.js";
import * as governance from "../src/features/governance/index.js";
import * as workers from "../src/features/workers/index.js";

const strictFeatureIds = [
  "agent-runtime",
  "providers",
  "tools-and-mcp",
  "skills-and-plugins",
  "memory",
  "channels-and-gateway",
  "sandboxing",
  "security",
  "scheduling",
  "observability",
  "testing-and-replay",
  "interop",
  "governance",
  "workers",
  "configuration",
  "evaluations"
];

describe("strict feature structure and expanded capabilities", () => {
  test("feature catalog includes the expanded production feature map", () => {
    expect(FeatureCatalog.groups.map((group) => group.id)).toEqual(strictFeatureIds);
    expect(featureModules.map((module) => module.id)).toEqual(strictFeatureIds);
  });

  test("each feature has contracts, core, adapters, testing, and index layers", async () => {
    for (const id of strictFeatureIds) {
      await expect(access(`src/features/${id}/contracts/index.ts`)).resolves.toBeUndefined();
      await expect(access(`src/features/${id}/core/index.ts`)).resolves.toBeUndefined();
      await expect(access(`src/features/${id}/adapters/index.ts`)).resolves.toBeUndefined();
      await expect(access(`src/features/${id}/testing/index.ts`)).resolves.toBeUndefined();
      await expect(access(`src/features/${id}/index.ts`)).resolves.toBeUndefined();
    }
  });

  test("governance approval queue supports pending, approve, deny, and policy decisions", async () => {
    const queue = new ApprovalQueue();
    const request = await queue.request({
      subject: "tool:shell.exec",
      action: "execute",
      risk: "high",
      reason: "Needs host command access"
    });

    expect(queue.pending()).toHaveLength(1);
    expect(await queue.decisionFor(request.id)).toMatchObject({ allowed: false, status: "pending" });

    await queue.approve(request.id, "operator");

    expect(await queue.decisionFor(request.id)).toMatchObject({ allowed: true, status: "approved" });
  });

  test("worker queue claims jobs, runs handlers, and records attempts", async () => {
    const queue = new WorkQueue();
    const seen: string[] = [];
    await queue.enqueue({ type: "summarize", payload: { text: "hello" } });

    const result = await queue.work("worker-1", {
      summarize: async (payload) => {
        seen.push(String((payload as { text: string }).text));
        return "ok";
      }
    });

    expect(result).toMatchObject({ status: "completed", output: "ok", attempts: 1 });
    expect(seen).toEqual(["hello"]);
  });

  test("config loader merges defaults, environment, and explicit overrides", () => {
    const loader = new ConfigLoader({
      defaults: { provider: "mock", localOnly: false, budget: { maxModelCalls: 4 } },
      envPrefix: "AGENTFLOW_",
      env: { AGENTFLOW_PROVIDER: "ollama", AGENTFLOW_LOCAL_ONLY: "true" }
    });

    expect(loader.load({ budget: { maxToolCalls: 2 } })).toEqual({
      provider: "ollama",
      localOnly: true,
      budget: { maxModelCalls: 4, maxToolCalls: 2 }
    });
  });

  test("migration runner applies pending migrations once", async () => {
    const applied: string[] = [];
    const runner = new MigrationRunner();
    runner.add({ id: "001", apply: async () => applied.push("001") });
    runner.add({ id: "002", apply: async () => applied.push("002") });

    await runner.up();
    await runner.up();

    expect(applied).toEqual(["001", "002"]);
    expect(runner.applied()).toEqual(["001", "002"]);
  });

  test("eval harness scores scenarios with deterministic assertions", async () => {
    const harness = new EvalHarness();
    const report = await harness.run([
      {
        id: "math",
        input: "2+2",
        expected: "4",
        run: async () => "4"
      },
      {
        id: "bad",
        input: "x",
        expected: "y",
        run: async () => "z"
      }
    ]);

    expect(report.total).toBe(2);
    expect(report.passed).toBe(1);
    expect(report.cases.map((item) => item.passed)).toEqual([true, false]);
  });

  test("new feature modules expose their public surfaces", () => {
    expect(governance.ApprovalQueue).toBeTypeOf("function");
    expect(workers.WorkQueue).toBeTypeOf("function");
    expect(configuration.ConfigLoader).toBeTypeOf("function");
    expect(configuration.MigrationRunner).toBeTypeOf("function");
    expect(evaluations.EvalHarness).toBeTypeOf("function");
  });
});
