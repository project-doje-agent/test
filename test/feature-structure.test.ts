import { describe, expect, test } from "vitest";
import {
  FeatureCatalog,
  RepoAdvantageCatalog,
  featureModules,
  repoAdvantagesByFeature
} from "../src/index.js";
import * as agentRuntime from "../src/features/agent-runtime/index.js";
import * as channels from "../src/features/channels-and-gateway/index.js";
import * as memory from "../src/features/memory/index.js";
import * as observability from "../src/features/observability/index.js";
import * as providers from "../src/features/providers/index.js";
import * as sandboxing from "../src/features/sandboxing/index.js";
import * as security from "../src/features/security/index.js";
import * as skills from "../src/features/skills-and-plugins/index.js";
import * as testingReplay from "../src/features/testing-and-replay/index.js";
import * as tools from "../src/features/tools-and-mcp/index.js";

describe("feature-based structure", () => {
  test("exposes one module per merged AgentFlow capability group", () => {
    expect(featureModules.map((module) => module.id)).toEqual(
      FeatureCatalog.groups.map((group) => group.id)
    );
  });

  test("maps every reference repo or folder to concrete AgentFlow advantages", () => {
    expect(RepoAdvantageCatalog.map((repo) => repo.name)).toEqual([
      "openclaw",
      "hermes-agent",
      "QwenPaw",
      "nanoclaw",
      "hiclaw",
      "OpenHarness",
      "hermesclaw",
      "clawsec",
      "gstack",
      "claude-code-go",
      "claude-code-rust",
      "claude-code",
      "claurst",
      "claw-code-parity"
    ]);

    for (const repo of RepoAdvantageCatalog) {
      expect(repo.advantages.length).toBeGreaterThan(0);
      expect(repo.agentFlowFeatures.length).toBeGreaterThan(0);
    }
  });

  test("groups repo advantages by feature id", () => {
    const grouped = repoAdvantagesByFeature();

    expect(grouped["channels-and-gateway"]?.map((item) => item.repo)).toContain("openclaw");
    expect(grouped.security?.map((item) => item.repo)).toContain("clawsec");
    expect(grouped.sandboxing?.map((item) => item.repo)).toContain("nanoclaw");
    expect(grouped["testing-and-replay"]?.map((item) => item.repo)).toContain("claude-code-go");
  });

  test("feature modules re-export the implementation surface by concern", () => {
    expect(agentRuntime.Agent).toBeTypeOf("function");
    expect(agentRuntime.TeamWorkflow).toBeTypeOf("function");
    expect(providers.OpenAICompatibleModel).toBeTypeOf("function");
    expect(tools.createBuiltinTools).toBeTypeOf("function");
    expect(tools.createMcpTool).toBeTypeOf("function");
    expect(skills.InMemorySkillRegistry).toBeTypeOf("function");
    expect(memory.InMemoryVectorStore).toBeTypeOf("function");
    expect(channels.AgentFlowServer).toBeTypeOf("function");
    expect(sandboxing.DockerSandbox).toBeTypeOf("function");
    expect(security.SecurityPolicy).toBeTypeOf("function");
    expect(observability.ConsoleJsonTelemetry).toBeTypeOf("function");
    expect(testingReplay.ReplayRunner).toBeTypeOf("function");
  });
});
