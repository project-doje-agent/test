# AgentFlow Feature Structure

AgentFlow is organized by capability, not by the source repository that inspired
the capability. The reference folders remain source material only; AgentFlow is
implemented as one independent TypeScript framework.

## Feature Modules

| Feature module | Responsibility | Inspired by |
| --- | --- | --- |
| `agent-runtime` | Agents, workflows, teams, budgets, structured errors | OpenHarness, QwenPaw, claude-code-go, claw-code-parity |
| `providers` | Provider-neutral model adapters and routing | Hermes Agent, QwenPaw, NanoClaw, OpenClaw |
| `tools-and-mcp` | Typed tools, built-in tools, tool registries, MCP wrappers | OpenHarness, OpenClaw, claude-code-go, gstack |
| `skills-and-plugins` | Markdown skills, manifests, plugin lifecycle hooks | OpenClaw, Hermes Agent, QwenPaw, gstack |
| `memory` | Memory, vector search, state stores, sessions | Hermes Agent, QwenPaw, OpenClaw |
| `channels-and-gateway` | Channel adapters, delivery, webhook ingress, REST/SSE/WebSocket | OpenClaw, Hermes Agent, QwenPaw, NanoClaw, HermesClaw |
| `sandboxing` | Local, dry-run, and Docker execution adapters | NanoClaw, OpenClaw |
| `security` | Prompt-injection checks, policy gates, integrity snapshots | ClawSec, NanoClaw, OpenClaw, QwenPaw |
| `scheduling` | Deterministic recurring jobs | Hermes Agent, QwenPaw, NanoClaw |
| `observability` | Events, traces, telemetry, budget accounting | OpenHarness, claude-code-go, OpenClaw |
| `testing-and-replay` | Mock models, fake adapters, replay, snapshots | claude-code-go, OpenHarness, AgentFlow mission |
| `interop` | Kernel, registries, low-level extension points | Sharp-style notes, HermesClaw, parity repos |
| `governance` | Approval queues, risk decisions, human-in-the-loop gates | OpenHarness, QwenPaw, ClawSec, claude-code-go |
| `workers` | Work queues, worker claiming, manager/worker handoff | hiclaw, Hermes Agent, NanoClaw, claw-code-parity |
| `configuration` | Defaults, env overlays, explicit overrides, migrations | OpenClaw, NanoClaw, Hermes Agent, QwenPaw |
| `evaluations` | Deterministic scenario evaluation and reports | gstack, claude-code-go, OpenHarness |

## Strict Layering

Every feature folder uses the same internal layout. Implementation ownership
lives inside these feature folders; root files in `src/*.ts` are compatibility
barrels for the package API.

| Layer | Purpose |
| --- | --- |
| `contracts/` | Types, interfaces, schemas, public contracts |
| `core/` | Framework-owned behavior and orchestration |
| `adapters/` | Built-in adapters and protocol integrations |
| `testing/` | Fakes, mocks, replay helpers, deterministic fixtures |

This keeps feature ownership clear while preserving the root package exports.
For example, the runtime implementation is under
`src/features/agent-runtime/core/`, server/channel ownership is under
`src/features/channels-and-gateway/`, and security policy ownership is under
`src/features/security/`.

## Import Shape

Use the root package for the whole framework:

```ts
import { defineAgent, createTool, AgentFlowServer } from "agentflow";
```

Use feature modules when building a focused subsystem:

```ts
import { OpenAICompatibleModel, ModelRouter } from "agentflow/features/providers";
import { createBuiltinTools, createMcpTool } from "agentflow/features/tools-and-mcp";
import { SecurityPolicy } from "agentflow/features/security";
```

Layer-specific imports are also available:

```ts
import type { ModelAdapter } from "agentflow/features/providers/contracts";
import { OpenAICompatibleModel } from "agentflow/features/providers/adapters";
import { EvalHarness } from "agentflow/features/evaluations/core";
```

Inside the repository, these map to `src/features/<feature>/index.ts`.

## Reference Repo Advantages

`RepoAdvantageCatalog` records which source folders contributed which product
ideas. This keeps the merger explicit without creating runtime coupling.
Each repo entry also includes `implementedBy`, which points to the AgentFlow
feature/API/test surfaces that implement the imported idea.

The important rule: feature ownership lives in AgentFlow modules, not in copied
repo paths. For example:

- OpenClaw channel breadth becomes `channels-and-gateway`.
- Hermes memory and scheduling become `memory` and `scheduling`.
- NanoClaw isolation becomes `sandboxing`.
- ClawSec advisory and drift ideas become `security`.
- OpenHarness tool loops and permissions become `agent-runtime`, `tools-and-mcp`, and `observability`.
- Claude Code SDK wrapper ideas become `agent-runtime`, `testing-and-replay`, and `tools-and-mcp`.
- hiclaw manager/worker ideas become `workers`.
- QwenPaw/OpenHarness tool guard ideas become `governance`.
- gstack benchmarking and QA ideas become `evaluations`.
