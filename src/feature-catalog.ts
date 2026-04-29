export interface FeatureGroup {
  id: string;
  title: string;
  sources: string[];
  capabilities: string[];
}

export interface FeatureModuleDescriptor {
  id: string;
  path: string;
  responsibility: string;
}

export const featureModules: FeatureModuleDescriptor[] = [
  {
    id: "agent-runtime",
    path: "src/features/agent-runtime",
    responsibility: "agents, workflows, subagents, budgets, structured runtime errors"
  },
  {
    id: "providers",
    path: "src/features/providers",
    responsibility: "provider-neutral model adapters and routing"
  },
  {
    id: "tools-and-mcp",
    path: "src/features/tools-and-mcp",
    responsibility: "typed tools, built-ins, tool registries, and MCP wrappers"
  },
  {
    id: "skills-and-plugins",
    path: "src/features/skills-and-plugins",
    responsibility: "skills, manifests, plugin hooks, and lifecycle events"
  },
  {
    id: "memory",
    path: "src/features/memory",
    responsibility: "memory, vector stores, state stores, and session state"
  },
  {
    id: "channels-and-gateway",
    path: "src/features/channels-and-gateway",
    responsibility: "channels, delivery, HTTP/SSE/WebSocket, webhook ingress"
  },
  {
    id: "sandboxing",
    path: "src/features/sandboxing",
    responsibility: "local, dry-run, and Docker sandbox adapters"
  },
  {
    id: "security",
    path: "src/features/security",
    responsibility: "security scans, policy gates, advisory and integrity primitives"
  },
  {
    id: "scheduling",
    path: "src/features/scheduling",
    responsibility: "deterministic scheduled jobs"
  },
  {
    id: "observability",
    path: "src/features/observability",
    responsibility: "events, telemetry, traces, and budget accounting"
  },
  {
    id: "testing-and-replay",
    path: "src/features/testing-and-replay",
    responsibility: "mocking, replay, snapshots, and deterministic test helpers"
  },
  {
    id: "interop",
    path: "src/features/interop",
    responsibility: "registries, kernel assembly, low-level escape hatches"
  },
  {
    id: "governance",
    path: "src/features/governance",
    responsibility: "human approvals, risk queues, and policy decisions"
  },
  {
    id: "workers",
    path: "src/features/workers",
    responsibility: "durable work queues and distributed worker handoff"
  },
  {
    id: "configuration",
    path: "src/features/configuration",
    responsibility: "configuration loading, environment overlays, and migrations"
  },
  {
    id: "evaluations",
    path: "src/features/evaluations",
    responsibility: "deterministic scenario evaluation and score reports"
  }
];

export const FeatureCatalog: { groups: FeatureGroup[] } = {
  groups: [
    {
      id: "agent-runtime",
      title: "Agent runtime",
      sources: ["OpenHarness", "claude-code-go", "claw-code-parity"],
      capabilities: ["agent loop", "tool-use cycle", "subagents", "deterministic runs"]
    },
    {
      id: "providers",
      title: "Provider routing",
      sources: ["Hermes Agent", "QwenPaw", "NanoClaw", "OpenClaw"],
      capabilities: ["OpenAI-compatible endpoints", "local models", "Ollama", "vLLM", "mock models"]
    },
    {
      id: "tools-and-mcp",
      title: "Tools and MCP",
      sources: ["OpenHarness", "OpenClaw", "claude-code-go"],
      capabilities: ["typed tools", "MCP wrapper", "permission checks", "tool result capture"]
    },
    {
      id: "skills-and-plugins",
      title: "Skills and plugins",
      sources: ["OpenClaw", "Hermes Agent", "QwenPaw", "gstack"],
      capabilities: ["markdown skills", "plugin lifecycle", "hooks", "vendored local modules"]
    },
    {
      id: "memory",
      title: "Memory",
      sources: ["Hermes Agent", "QwenPaw", "OpenClaw"],
      capabilities: ["persistent memory", "tagged recall", "session context", "search"]
    },
    {
      id: "channels-and-gateway",
      title: "Channels and gateway",
      sources: ["OpenClaw", "Hermes Agent", "QwenPaw", "NanoClaw", "HermesClaw"],
      capabilities: ["multi-channel routing", "per-channel sessions", "HTTP", "SSE", "WebSocket"]
    },
    {
      id: "sandboxing",
      title: "Sandboxing",
      sources: ["NanoClaw", "OpenClaw"],
      capabilities: ["command policy", "container adapter contract", "explicit mounts"]
    },
    {
      id: "security",
      title: "Security",
      sources: ["ClawSec", "NanoClaw", "OpenClaw", "QwenPaw"],
      capabilities: ["prompt-injection scan", "integrity snapshots", "advisory model", "policy gates"]
    },
    {
      id: "scheduling",
      title: "Scheduling",
      sources: ["Hermes Agent", "QwenPaw", "NanoClaw"],
      capabilities: ["cron-like jobs", "deterministic due runs", "agent tasks"]
    },
    {
      id: "observability",
      title: "Observability",
      sources: ["OpenHarness", "claude-code-go", "OpenClaw"],
      capabilities: ["events", "trace", "telemetry adapter", "budget hooks"]
    },
    {
      id: "testing-and-replay",
      title: "Testing and replay",
      sources: ["AgentFlow mission", "OpenHarness", "claude-code-go"],
      capabilities: ["mock models", "snapshots", "state capture", "replay-ready events"]
    },
    {
      id: "interop",
      title: "Interop",
      sources: ["Sharp-style notes", "HermesClaw", "OpenClaw"],
      capabilities: ["adapter registry", "low-level escape hatches", "local vendoring boundary"]
    },
    {
      id: "governance",
      title: "Governance",
      sources: ["OpenHarness", "QwenPaw", "ClawSec", "claude-code-go"],
      capabilities: ["approval queue", "risk decisions", "human-in-the-loop policy", "fail-closed gates"]
    },
    {
      id: "workers",
      title: "Workers",
      sources: ["hiclaw", "Hermes Agent", "NanoClaw", "claw-code-parity"],
      capabilities: ["work queue", "worker claiming", "attempt tracking", "manager/worker separation"]
    },
    {
      id: "configuration",
      title: "Configuration",
      sources: ["OpenClaw", "NanoClaw", "Hermes Agent", "QwenPaw"],
      capabilities: ["defaults", "environment overlays", "explicit overrides", "migrations"]
    },
    {
      id: "evaluations",
      title: "Evaluations",
      sources: ["gstack", "claude-code-go", "OpenHarness"],
      capabilities: ["scenario harness", "deterministic assertions", "pass/fail reports"]
    }
  ]
};
