# AgentFlow AWS-Style Architecture

This diagram presents AgentFlow in the same deployment-oriented shape as a
cloud architecture diagram: user traffic enters a public edge, crosses an API
gateway, then runs agents, tools, workers, state, and AI provider integrations
inside controlled private zones.

Rendered SVG: [`docs/architecture-aws-style.svg`](./architecture-aws-style.svg)

## Overall Architecture

```mermaid
flowchart TB
  User["User / Admin / Developer"]:::actor
  Local["Local SDK / CLI<br/>project-local agent execution"]:::external
  Partner["External Webhooks<br/>Slack / Discord / Telegram / Email"]:::external

  User -->|"HTTPS / WebSocket / SSE"| Edge
  Partner -->|"Webhook ingress"| Edge
  Local <-->|"in-process calls / local replay"| Kernel

  subgraph Cloud["Deployable Cloud Boundary"]
    Edge["CDN / Edge<br/>static web console + TLS"]:::edge

    subgraph VPC["Application VPC"]
      subgraph DMZ["Public / DMZ Subnet"]
        ALB["Load Balancer<br/>REST / SSE / WebSocket"]:::network
        NAT["NAT Gateway<br/>egress for approved APIs"]:::network
      end

      subgraph PrivateZone["Private Subnet Zone"]
        subgraph AppSubnet["App Subnet"]
          Gateway["AgentFlow Gateway<br/>Node.js API server"]:::service
          Kernel["AgentFlow Kernel<br/>runtime coordinator"]:::core
          Runtime["Agent Runtime<br/>multi-turn loop + workflows"]:::core
          Workers["Worker Pool<br/>leased jobs + retries"]:::service
        end

        subgraph ApiSubnet["Policy / Adapter Subnet"]
          Auth["Auth Adapter<br/>API key / JWT / OAuth"]:::policy
          Policy["Security + Governance<br/>approval gates + fail-closed tools"]:::policy
          Router["Model Router<br/>provider / task / fallback policy"]:::core
          Tools["Tool Registry<br/>filesystem / shell / HTTP / MCP"]:::service
          Sandbox["Sandbox Adapter<br/>restricted shell / dry-run / Docker"]:::policy
        end

        subgraph DbSubnet["Storage Subnet"]
          State["State Store<br/>memory / JSON / SQLite"]:::data
          Memory["Memory Store<br/>user / agent / session / project / skill"]:::data
          Replay["Replay Store<br/>deterministic traces"]:::data
          Telemetry["Telemetry Sink<br/>events / traces / OTEL shape"]:::data
        end
      end
    end
  end

  subgraph AI["AI / External Provider Boundary"]
    OpenAI["OpenAI-compatible HTTP"]:::external
    Anthropic["Anthropic-compatible HTTP"]:::external
    LocalModels["Ollama / vLLM / Custom HTTP"]:::external
    Codex["Codex Host Adapter"]:::external
    ClaudeCode["Claude Code Host Adapter"]:::external
    OpenCode["OpenCode Host Adapter"]:::external
    MCP["MCP Servers"]:::external
    ThirdParty["Third-party APIs"]:::external
  end

  Edge --> ALB
  ALB --> Gateway
  Gateway --> Auth
  Auth --> Kernel
  Kernel --> Runtime
  Runtime --> Router
  Runtime --> Tools
  Runtime --> Policy
  Runtime --> State
  Runtime --> Memory
  Runtime --> Replay
  Runtime --> Telemetry
  Runtime --> Workers
  Workers --> Runtime

  Policy --> Tools
  Policy --> Sandbox
  Tools --> Sandbox
  Tools --> MCP
  Tools --> ThirdParty

  Router --> OpenAI
  Router --> Anthropic
  Router --> LocalModels
  Router --> Codex
  Router --> ClaudeCode
  Router --> OpenCode

  NAT --> OpenAI
  NAT --> Anthropic
  NAT --> ThirdParty
  NAT --> MCP

  classDef actor fill:#2f80ed,color:#fff,stroke:#1b4f9c,stroke-width:1px;
  classDef edge fill:#ff8a00,color:#111,stroke:#b85f00,stroke-width:1px;
  classDef network fill:#f3a536,color:#111,stroke:#9c6500,stroke-width:1px;
  classDef core fill:#2563eb,color:#fff,stroke:#153e91,stroke-width:1px;
  classDef service fill:#0f9f6e,color:#fff,stroke:#0b684a,stroke-width:1px;
  classDef policy fill:#7c3aed,color:#fff,stroke:#4c1d95,stroke-width:1px;
  classDef data fill:#f9fafb,color:#111,stroke:#64748b,stroke-width:1px;
  classDef external fill:#ffffff,color:#111,stroke:#64748b,stroke-width:1px;

  style Cloud fill:#ffffff,stroke:#cbd5e1,stroke-width:2px
  style VPC fill:#ffffff,stroke:#94a3b8,stroke-width:2px
  style DMZ fill:#ffffff,stroke:#cbd5e1,stroke-width:1px
  style PrivateZone fill:#fff,stroke:#dc2626,stroke-width:2px,stroke-dasharray: 8 6
  style AppSubnet fill:#ffffff,stroke:#cbd5e1,stroke-width:1px
  style ApiSubnet fill:#ffffff,stroke:#cbd5e1,stroke-width:1px
  style DbSubnet fill:#ffffff,stroke:#cbd5e1,stroke-width:1px
  style AI fill:#ffffff,stroke:#94a3b8,stroke-width:2px,stroke-dasharray: 4 4
```

## Component Roles

| Component | Responsibility |
| --- | --- |
| Web Console / CDN Edge | Serves the AgentFlow web console and terminates public HTTPS traffic before it reaches the API layer. |
| Load Balancer | Routes REST, SSE, and WebSocket traffic to the AgentFlow Gateway. |
| AgentFlow Gateway | Normalizes inbound REST, channel, and webhook requests into framework run requests. |
| Auth Adapter | Verifies API key, JWT, or OAuth identities before a run can enter the kernel. |
| AgentFlow Kernel | Coordinates runtime, workflows, tools, model routing, state, replay, telemetry, and policies. |
| Agent Runtime | Executes the multi-turn agent loop, including model calls, tool calls, cancellation, budgets, and trace snapshots. |
| Worker Pool | Handles queued jobs with leases, retries, visibility timeout, and dead-letter behavior. |
| Security + Governance | Blocks unsafe tools by default, checks prompt-injection/secret requests, and applies approval decisions. |
| Model Router | Selects OpenAI-compatible, Anthropic-compatible, local, Codex, Claude Code, OpenCode, mock, or replay models by policy. |
| Tool Registry | Owns safe filesystem, shell, HTTP fetch, text search, JSON transform, and MCP bridge tools. |
| Sandbox Adapter | Runs shell/tool execution through local restricted, dry-run, or Docker-based sandboxes. |
| State Store | Persists run state, workflow state, and framework state through memory, JSON file, or SQLite adapters. |
| Memory Store | Stores user, agent, session, project, and skill memory namespaces. |
| Replay Store | Records deterministic replay artifacts: messages, model outputs, tool calls, tool results, policy decisions, and events. |
| Telemetry Sink | Emits run lifecycle, model, tool, policy, sandbox, memory, scheduler, and channel events. |
| AI Provider Boundary | Keeps external AI APIs and local AI hosts outside the core through framework-owned adapters. |
| NAT Gateway | Allows private services to reach approved external APIs without exposing private services directly. |

## Request Flow

1. A user opens the web console or an external service sends a webhook.
2. Traffic enters the CDN/edge layer and is forwarded to the load balancer.
3. The load balancer routes REST, SSE, or WebSocket traffic to the AgentFlow Gateway.
4. The Gateway normalizes the request and calls the Auth Adapter.
5. The Auth Adapter validates identity and passes an authorized request to the Kernel.
6. The Kernel starts an Agent Runtime or Team Workflow run.
7. The Runtime asks the Model Router to choose the right AI backend.
8. If the model requests a tool, Security + Governance checks the tool call before execution.
9. Approved tool calls run through the Tool Registry and, when needed, the Sandbox Adapter.
10. State, memory, replay artifacts, and telemetry events are written during the run.
11. The final result returns over REST, while live progress streams over SSE or WebSocket.

## Data Flow

| Data | Source | Destination | Notes |
| --- | --- | --- | --- |
| User prompt | Web Console / CLI / Webhook | Agent Runtime | Normalized by Gateway or SDK entrypoint. |
| Auth context | Auth Adapter | Kernel / Policy | Used for role, workspace, and tool permission decisions. |
| Model request | Agent Runtime | Model Router / AI providers | Provider-neutral request shape. |
| Tool call | Agent Runtime | Policy / Tool Registry / Sandbox | Blocked unless explicitly allowed. |
| Memory read/write | Agent Runtime | Memory Store | Namespaced by user, agent, session, project, and skill. |
| Replay artifact | Runtime / Tools / Policy | Replay Store | Enables deterministic reproduction without live model/tool calls. |
| Events | Gateway / Runtime / Tools / Workers | Telemetry Sink / Web Console | Drives observability and live UI updates. |

## Improvement Points

| Area | Recommendation |
| --- | --- |
| Network isolation | Keep all model/tool execution inside the private zone and use NAT allowlists for outbound APIs. |
| Runtime safety | Default every tool to blocked until a trust profile or approval decision allows it. |
| Provider operations | Separate cloud AI adapters from local host adapters so Codex/Claude/OpenCode cannot bypass policy. |
| Replay quality | Store policy decisions and model routing decisions alongside tool events to make replay truly deterministic. |
| Scaling | Run Gateway and Worker Pool independently so long-running agent jobs do not exhaust request handlers. |
| Observability | Treat the telemetry event schema as a product API shared by tests, UI, and OTEL exporters. |
