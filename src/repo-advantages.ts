export interface RepoAdvantage {
  name: string;
  folder: string;
  advantages: string[];
  agentFlowFeatures: string[];
  implementedBy?: Array<{
    feature: string;
    api: string[];
    tests: string[];
  }>;
}

export const RepoAdvantageCatalog: RepoAdvantage[] = [
  {
    name: "openclaw",
    folder: "openclaw/",
    advantages: [
      "multi-channel personal assistant gateway",
      "plugin and skill ecosystem",
      "memory extensions",
      "provider and sandbox integration points"
    ],
    agentFlowFeatures: [
      "channels-and-gateway",
      "skills-and-plugins",
      "memory",
      "sandboxing",
      "providers",
      "configuration"
    ]
  },
  {
    name: "hermes-agent",
    folder: "hermes-agent/",
    advantages: [
      "self-improving skills and memory loop",
      "scheduled automations",
      "remote and local execution environments",
      "cross-channel gateway continuity"
    ],
    agentFlowFeatures: [
      "skills-and-plugins",
      "memory",
      "scheduling",
      "sandboxing",
      "channels-and-gateway",
      "workers",
      "configuration"
    ]
  },
  {
    name: "QwenPaw",
    folder: "QwenPaw/",
    advantages: [
      "provider-flexible personal assistant",
      "multi-agent collaboration",
      "tool guard and layered security",
      "local/cloud deployment posture"
    ],
    agentFlowFeatures: ["providers", "agent-runtime", "security", "channels-and-gateway", "governance", "configuration"]
  },
  {
    name: "nanoclaw",
    folder: "nanoclaw/",
    advantages: [
      "container isolation by default",
      "per-agent workspaces",
      "skill-installed channels and providers",
      "simple host-to-container message routing"
    ],
    agentFlowFeatures: ["sandboxing", "channels-and-gateway", "skills-and-plugins", "providers", "workers", "configuration"]
  },
  {
    name: "hiclaw",
    folder: "hiclaw/",
    advantages: [
      "manager/worker split",
      "Kubernetes-style control plane concepts",
      "team and worker resource modeling"
    ],
    agentFlowFeatures: ["agent-runtime", "channels-and-gateway", "interop", "workers"]
  },
  {
    name: "OpenHarness",
    folder: "OpenHarness/",
    advantages: [
      "streaming tool-call loop",
      "toolkit and MCP harness",
      "permissions and hooks",
      "memory and multi-agent coordination"
    ],
    agentFlowFeatures: [
      "agent-runtime",
      "tools-and-mcp",
      "skills-and-plugins",
      "memory",
      "observability",
      "governance"
    ]
  },
  {
    name: "hermesclaw",
    folder: "hermesclaw/",
    advantages: [
      "single external poller with multiple local agent backends",
      "routing between independent assistant brains",
      "proxy-compatible gateway pattern"
    ],
    agentFlowFeatures: ["channels-and-gateway", "interop"]
  },
  {
    name: "clawsec",
    folder: "clawsec/",
    advantages: [
      "security advisory model",
      "integrity verification",
      "prompt-injection and drift detection",
      "security skills packaging"
    ],
    agentFlowFeatures: ["security", "skills-and-plugins", "observability", "governance"]
  },
  {
    name: "gstack",
    folder: "gstack/",
    advantages: [
      "role-based engineering workflows",
      "browser and QA tooling",
      "review, ship, and planning skills",
      "host adapter pattern"
    ],
    agentFlowFeatures: ["skills-and-plugins", "tools-and-mcp", "testing-and-replay", "interop", "evaluations"]
  },
  {
    name: "claude-code-go",
    folder: "claude-code-go/",
    advantages: [
      "programmatic CLI SDK shape",
      "subagents, retries, plugins, budget tracking",
      "MCP and permission controls",
      "demo-driven testing surface"
    ],
    agentFlowFeatures: [
      "agent-runtime",
      "tools-and-mcp",
      "observability",
      "testing-and-replay",
      "evaluations",
      "governance"
    ]
  },
  {
    name: "claude-code-rust",
    folder: "claude-code-rust/",
    advantages: [
      "native terminal wrapper packaging",
      "SDK distribution boundary",
      "CLI-oriented install flow"
    ],
    agentFlowFeatures: ["interop", "agent-runtime"]
  },
  {
    name: "claude-code",
    folder: "claude-code/",
    advantages: [
      "terminal coding-agent workflow references",
      "spec and Rust implementation notes",
      "developer tool ergonomics"
    ],
    agentFlowFeatures: ["agent-runtime", "tools-and-mcp", "interop"]
  },
  {
    name: "claurst",
    folder: "claurst/",
    advantages: [
      "Rust-first agent shell ideas",
      "desktop/public packaging references",
      "low-level runtime separation"
    ],
    agentFlowFeatures: ["agent-runtime", "interop"]
  },
  {
    name: "claw-code-parity",
    folder: "claw-code-parity/",
    advantages: [
      "parity inventory and subsystem mapping",
      "command/tool surface audits",
      "event-driven orchestration notes"
    ],
    agentFlowFeatures: ["agent-runtime", "tools-and-mcp", "testing-and-replay", "observability"]
  }
];

export interface RepoAdvantageByFeature {
  repo: string;
  advantage: string;
}

export function repoAdvantagesByFeature(): Record<string, RepoAdvantageByFeature[]> {
  const grouped: Record<string, RepoAdvantageByFeature[]> = {};
  for (const repo of RepoAdvantageCatalog) {
    for (const feature of repo.agentFlowFeatures) {
      grouped[feature] ??= [];
      grouped[feature].push({
        repo: repo.name,
        advantage: repo.advantages.join("; ")
      });
    }
  }
  return grouped;
}

for (const repo of RepoAdvantageCatalog) {
  repo.implementedBy = repo.agentFlowFeatures.map((feature) => ({
    feature,
    api: apiForFeature(feature),
    tests: [`test/${feature}.behavior`, "test/critical-refactor.test.ts"]
  }));
}

function apiForFeature(feature: string): string[] {
  const map: Record<string, string[]> = {
    "agent-runtime": ["Agent", "Workflow", "TeamWorkflow"],
    providers: ["ModelRouter", "OpenAICompatibleModel", "OllamaModel"],
    "tools-and-mcp": ["createTool", "createBuiltinTools", "createMcpTool"],
    "skills-and-plugins": ["InMemorySkillRegistry", "PluginRegistry", "HookBus"],
    memory: ["InMemoryMemoryStore", "InMemoryVectorStore", "SqliteStateStore"],
    "channels-and-gateway": ["AgentFlowServer", "ChannelRouter", "WebhookTransport"],
    sandboxing: ["LocalSandbox", "DockerSandbox", "DryRunSandbox"],
    security: ["SecurityPolicy"],
    scheduling: ["Scheduler"],
    observability: ["InMemoryTelemetry", "ConsoleJsonTelemetry", "BudgetTracker"],
    "testing-and-replay": ["ReplayRecorder", "ReplayRunner", "mockModel"],
    interop: ["AgentFlowKernel", "Registry", "RepoAdvantageCatalog"],
    governance: ["ApprovalQueue", "ApprovalPolicyAdapter"],
    workers: ["WorkQueue"],
    configuration: ["ConfigLoader", "MigrationRunner"],
    evaluations: ["EvalHarness"]
  };
  return map[feature] ?? [feature];
}
