# IA → AgentFlow Backend Mapping

This document maps the Manus-style IA (Docs / Decks / Boards / Inbox / Runs / Assets / Automations / Connectors / Admin) onto AgentFlow's existing core types, adapters, and runtime primitives. The goal is a single backend model that powers every IA surface without product-specific side modules.

---

## 1. Object model mapping

| IA object | Backend representation | Source of truth | Notes |
|---|---|---|---|
| `Workspace` | `Workspace` (new aggregate, top-level tenant) | `StateStoreAdapter` | Holds projects, members, policies, brand settings. Scope for all permissions/quotas. |
| `Project` | `Project` (new aggregate inside Workspace) | `StateStoreAdapter` | Container for Docs/Decks/Boards/Runs/Automations. Maps to `runId` / `threadId` namespacing. |
| `Person/Role` | `Principal` + `Role` (new) | `StateStoreAdapter` + `PolicyAdapter` | Used by `PolicyContext.principal`. RBAC enforced via `PolicyAdapter`. |
| `Doc` | `Artifact<kind="doc">` (block JSON) | `StateStoreAdapter` (versioned) + `AssetStoreAdapter` for binaries | Edits are `DocOp` events on `EventBusAdapter`; AI edits run as `Run`s. |
| `Deck` | `Artifact<kind="deck">` (slide tree JSON) | same as Doc | Doc→Deck conversion is a `Workflow` producing a new artifact linked via `derivedFrom`. |
| `Board` | `Artifact<kind="board">` (graph JSON) | same as Doc | Card → object link stored as typed edges in `LinkGraph`. |
| `Asset` | `Asset` record + bytes in `AssetStoreAdapter` | `StateStoreAdapter` (metadata) + blob store | `backlinks` resolved via `LinkGraph`. |
| `InboxItem` | `Channel` message → normalized `InboxItem` | `EventBusAdapter` → `StateStoreAdapter` | Email/Webhook/Form arrive via `TransportAdapter` ingress; PII masking via `governance`. |
| `Run` | `Run` (already in kernel) | `StateStoreAdapter` (run + events) | Every generation/conversion is a Run; result references `Artifact` ids. |
| `Automation` | `Workflow` definition (`workflow.ts`) + `Trigger` (new) | `StateStoreAdapter` | Triggers handled by `scheduler.ts` (cron) and `transport.ts` (webhook/email/inbox). |
| `Connector` | `*Adapter` instance + `ConnectorRegistry` (new, thin) | `StateStoreAdapter` | Wraps `ModelAdapter`, `ToolAdapter`, `MemoryAdapter`, `mcp.ts` clients. Secrets via `security.ts`. |
| `Approval` | `PolicyDecision` with `requiresApproval` + pending queue | `StateStoreAdapter` | Sourced from `PolicyAdapter`; surfaced in Inbox/Approvals widgets. |
| `Comment` | `Annotation` (new) on Artifact | `StateStoreAdapter` | Same model for Docs/Decks/Boards. |

New aggregates to add: `Workspace`, `Project`, `Principal/Role`, `Artifact`, `Asset`, `InboxItem`, `Annotation`, `Trigger`, `LinkGraph`. Everything else reuses existing core (`agent`, `kernel`, `workflow`, `scheduler`, `tool`, `policy`, `governance`, `telemetry`, `replay`, `mcp`, `memory`, `transport`).

---

## 2. Adapter assignment per IA surface

| IA surface | Primary adapters | Notes |
|---|---|---|
| Home (today) | `StateStoreAdapter`, `TelemetryAdapter` | Aggregations: recent artifacts, my assignments, failing runs/automations. |
| Docs editor | `StateStoreAdapter` (block CRDT/OT or versioned snapshots), `EventBusAdapter` (live presence/edits), `ModelAdapter` (inline AI), `ToolAdapter` (export PDF/DOCX), `PolicyAdapter` (publish/share). |
| Decks editor | Same as Docs + `AssetStoreAdapter` (themes, brandkit), `ToolAdapter` (PPTX/PDF render), optional headless renderer worker via `workers.ts`. |
| Boards | Same as Docs; `LinkGraph` for card↔object edges. |
| Inbox | `TransportAdapter` (HTTP/email/webhook ingress), `governance.ts` (PII masking), `PolicyAdapter` (auto-route), `Workflow` (one-click actions). |
| Runs | `kernel.ts` (already produces Run + events), `replay.ts` (deterministic replay/diff), `TelemetryAdapter` (cost/time), artifact backlinks via `LinkGraph`. |
| Assets | `AssetStoreAdapter` (new thin interface around blob store), `StateStoreAdapter` for metadata, `governance.ts` (license/PII), `LinkGraph` for backlinks. |
| Automations | `workflow.ts` (definition), `scheduler.ts` (cron triggers), `transport.ts` (webhook triggers), `EventBusAdapter` (inbox triggers), `kernel.ts` (each step runs as a Run), `PolicyAdapter` (approval gates). |
| Connectors | `ConnectorRegistry` (new) wrapping `ModelAdapter`/`ToolAdapter`/`MemoryAdapter`/`VectorStoreAdapter`/`mcp.ts`. Secrets in `security.ts`; quotas/rate via `budget.ts`. |
| Admin | `PolicyAdapter` (RBAC + guardrails), `governance.ts` (audit log), `TelemetryAdapter` (org metrics), `security.ts` (secrets/rotation). |

`AssetStoreAdapter`, `EventBusAdapter` (presence/live), and `ConnectorRegistry` are the only net-new adapter surfaces required.

---

## 3. Cross-cutting flows

### 3.1 "Create artifact via AI"
1. Client → `TransportAdapter` (HTTP/SSE) submits intent + inputs.
2. Kernel opens a `Run` with `agentName`, attaches `ToolAdapter`s (export, search, brand-apply), records inputs in `StateStore`.
3. Model calls produce content; tool calls (e.g. `pdf.render`, `pptx.write`) are gated by `PolicyAdapter`.
4. On completion, kernel writes a new `Artifact` (Doc/Deck/Board) and `LinkGraph` edges: `Run --produced--> Artifact`, `Artifact --sources--> [Asset|Doc|InboxItem]`.
5. SSE stream emits `model.delta`, `tool.call`, `artifact.updated` events for the editor.

### 3.2 "Inbox → Doc/Deck/Reply"
1. Email/Webhook arrives at `TransportAdapter` ingress endpoint.
2. Normalized to `InboxItem`; `governance.ts` masks PII; stored in `StateStore`; `inbox.received` event emitted.
3. User clicks "Make doc" → triggers a `Workflow` whose steps are Runs producing artifacts, linked back to the `InboxItem`.
4. External replies/sends pass `PolicyAdapter` (default-deny on outbound) → enqueue `Approval` if needed.

### 3.3 "Automation"
1. `Trigger` (cron via `scheduler.ts`, webhook via `transport.ts`, inbox via `EventBus`) fires.
2. Resolves to a `Workflow` definition; each step is a Run with retry/DLQ from `workers.ts`.
3. Step-level inputs/outputs/policy decisions stored; failure surfaces in Runs + Automations views.

### 3.4 "Run comparison & sources"
- `replay.ts` replays a Run with same inputs/seeds → produces a parallel Run.
- Diff is computed at the `Artifact` level (block-level diff for Docs/Decks) plus an inputs/sources diff from `LinkGraph`.

### 3.5 "Share / Export / External send"
- All three are tool calls (`share.create_link`, `export.pdf`, `connector.send`) gated by `PolicyAdapter` with `requiresApproval=true` by default.
- Approvals appear in Home/Approvals widget and Admin audit log via `governance.ts`.

---

## 4. Storage layout (logical)

- `StateStoreAdapter` namespaces: `workspaces/`, `projects/`, `principals/`, `artifacts/{id}/versions/{n}`, `runs/{id}`, `events/{runId}/{seq}`, `inbox/{id}`, `automations/{id}`, `triggers/{id}`, `connectors/{id}`, `approvals/{id}`, `links/{src}->{dst}`, `audit/{ts}`.
- `AssetStoreAdapter`: blob bytes, addressed by content hash; metadata mirrored in `StateStore`.
- `MemoryAdapter` / `VectorStoreAdapter`: per-Project knowledge index used by retrieval tools (sources panel).

---

## 5. Permissions, policy, governance

- `PolicyAdapter.checkTool` already exists; extend `PolicyContext` with `{ workspaceId, projectId, principal, artifactId? }`.
- New policy hooks (still pure adapter calls, no new framework): `checkShare`, `checkExport`, `checkConnectorCall`, `checkPublish`. All default-deny for external scope.
- `governance.ts` writes structured audit entries on every policy decision and every artifact mutation; Admin view reads from there.

---

## 6. Transport / live update semantics

- `TransportAdapter` exposes:
  - REST for CRUD on Artifacts/Assets/Inbox/Automations/Connectors/Approvals.
  - SSE per `Run` (kernel events) and per `Artifact` (collab edits, comments).
  - WebSocket optional for presence/cursors on Docs/Decks/Boards.
- All live updates are `EventBusAdapter` topics; transports are thin fan-out.

---

## 7. Net-new code (minimal)

To support the IA without bloating the core, add only:

1. `src/workspace.ts` — `Workspace`, `Project`, `Principal`, `Role` aggregates + `StateStore` helpers.
2. `src/artifact.ts` — generic `Artifact<kind>` (doc/deck/board), versioning, block ops.
3. `src/asset.ts` + `AssetStoreAdapter` interface (impls live outside core).
4. `src/inbox.ts` — normalization from transports → `InboxItem`.
5. `src/links.ts` — `LinkGraph` for backlinks (Run↔Artifact↔Asset↔InboxItem).
6. `src/connectors.ts` — `ConnectorRegistry` thin wrapper around existing adapters + secrets.
7. `src/triggers.ts` — unified `Trigger` model bridging `scheduler` + `transport` + `EventBus` to `Workflow`.

Everything else is already present in the existing source tree (`kernel`, `agent`, `workflow`, `scheduler`, `workers`, `tool`, `policy/security`, `governance`, `telemetry`, `replay`, `mcp`, `memory`, `models`, `providers`, `transport`, `server`, `session`).

---

## 8. MVP cut (matches IA MVP scope)

Backend modules required for MVP (Docs / Decks / Assets / Share+Permissions / Inbox basic / Runs result-first / safe approvals):

- `workspace.ts`, `artifact.ts`, `asset.ts`, `links.ts`, `inbox.ts` (basic), `connectors.ts` (Drive/Email/Webhook), plus existing `kernel`/`agent`/`tool`/`policy`/`governance`/`transport`/`server`.
- Defer for V1: `triggers.ts` full automation builder, comparison/diff in `replay`, presence WebSocket.
- Defer for V2: dashboards/evals, multi-project templates, brand governance worker.
