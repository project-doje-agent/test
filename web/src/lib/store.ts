"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export type ArtifactKind = "doc" | "deck" | "board";
export type RunStatus = "queued" | "running" | "completed" | "failed";
export type InboxStatus = "new" | "triaged" | "done";

export interface Workspace { id: string; name: string }
export interface Project { id: string; workspaceId: string; name: string }
export interface Artifact {
  id: string; projectId: string; kind: ArtifactKind; title: string;
  updatedAt: number; createdAt: number; ownerId: string;
  status: "draft" | "in_review" | "approved" | "published";
  blocks: Array<{ type: string; text?: string }>;
}
export interface Run {
  id: string; projectId: string; agent: string; goal: string;
  status: RunStatus; createdAt: number; finishedAt?: number;
  artifactId?: string; cost?: number;
}
export interface InboxItem {
  id: string; channel: "email" | "webhook" | "form" | "drop";
  from: string; subject: string; receivedAt: number; status: InboxStatus;
}
export interface AssetRecord {
  id: string; name: string; type: "image" | "icon" | "brandkit" | "template" | "dataset" | "pdf";
  size: number; createdAt: number;
}
export interface Automation {
  id: string; name: string; trigger: "cron" | "webhook" | "inbox"; enabled: boolean;
  lastRun?: number; lastStatus?: RunStatus;
}
export interface Connector {
  id: string;
  name: string;
  kind: "model" | "storage" | "email" | "calendar" | "webhook" | "mcp" | "mock";
  status: "connected" | "disconnected" | "error";
  config?: {
    endpoint?: string;
    model?: string;
    scopes?: string[];
    apiKeyMasked?: string;
  };
  connectedAt?: number;
}

export type ApprovalStatus = "pending" | "approved" | "denied";
export interface Approval {
  id: string;
  scope: string;
  artifactId?: string;
  artifactTitle?: string;
  reason: string;
  requestedBy: string;
  requestedAt: number;
  status: ApprovalStatus;
  decidedAt?: number;
}

export interface AppState {
  workspaces: Workspace[];
  projects: Project[];
  artifacts: Artifact[];
  runs: Run[];
  inbox: InboxItem[];
  assets: AssetRecord[];
  automations: Automation[];
  connectors: Connector[];
  approvals: Approval[];
  activeWorkspaceId: string;
  activeProjectId: string;
}

const KEY = "agentflow.state.v1";

function seed(): AppState {
  const ws: Workspace = { id: "ws_default", name: "Default Workspace" };
  const proj: Project = { id: "proj_default", workspaceId: ws.id, name: "AgentFlow" };
  const now = Date.now();
  return {
    workspaces: [ws],
    projects: [proj],
    activeWorkspaceId: ws.id,
    activeProjectId: proj.id,
    artifacts: [
      {
        id: "art_intro", projectId: proj.id, kind: "doc",
        title: "Welcome to AgentFlow",
        ownerId: "you",
        status: "draft",
        createdAt: now - 86400_000,
        updatedAt: now - 3600_000,
        blocks: [
          { type: "h1", text: "Welcome to AgentFlow" },
          { type: "p", text: "Define agents like normal application code, compose them into workflows, attach tools/adapters, and run them locally or over HTTP/SSE/WebSocket." }
        ]
      },
      {
        id: "art_pitch", projectId: proj.id, kind: "deck",
        title: "AgentFlow — Vision Deck",
        ownerId: "you",
        status: "draft",
        createdAt: now - 7200_000,
        updatedAt: now - 1800_000,
        blocks: [
          { type: "slide", text: "Provider-neutral agent runtime" },
          { type: "slide", text: "One adapter layer · One runtime · One testing story" }
        ]
      }
    ],
    runs: [
      {
        id: "run_001", projectId: proj.id, agent: "drafter",
        goal: "Draft welcome doc",
        status: "completed",
        createdAt: now - 4000_000, finishedAt: now - 3950_000,
        artifactId: "art_intro", cost: 0.012
      }
    ],
    inbox: [
      { id: "in_001", channel: "email", from: "ops@example.com",
        subject: "Weekly status request", receivedAt: now - 1000_000, status: "new" }
    ],
    assets: [
      { id: "as_001", name: "brand-mark.svg", type: "icon", size: 2048, createdAt: now - 50000_000 }
    ],
    automations: [
      { id: "auto_001", name: "Daily inbox triage", trigger: "cron", enabled: true,
        lastRun: now - 86400_000, lastStatus: "completed" }
    ],
    connectors: [
      { id: "conn_mock", name: "Mock (local)", kind: "mock", status: "connected",
        config: { model: "mock-echo", scopes: ["local"] }, connectedAt: now },
      { id: "conn_anthropic", name: "Anthropic", kind: "model", status: "disconnected",
        config: { endpoint: "https://api.anthropic.com/v1/messages", model: "claude-opus-4-7", scopes: ["messages:write"] } },
      { id: "conn_openai", name: "OpenAI", kind: "model", status: "disconnected",
        config: { endpoint: "https://api.openai.com/v1", model: "gpt-4.1", scopes: ["responses:write"] } },
      { id: "conn_drive", name: "Google Drive", kind: "storage", status: "disconnected",
        config: { scopes: ["drive.file", "drive.readonly"] } }
    ],
    approvals: []
  };
}

let _state: AppState | null = null;
const listeners = new Set<() => void>();

function load(): AppState {
  if (_state) return _state;
  if (typeof window === "undefined") { _state = seed(); return _state; }
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      _state = { ...seed(), ...parsed, approvals: parsed.approvals ?? [] };
    } else {
      _state = seed();
    }
  } catch { _state = seed(); }
  return _state!;
}

function persist() {
  if (typeof window === "undefined" || !_state) return;
  try { localStorage.setItem(KEY, JSON.stringify(_state)); } catch {}
}

export function getState(): AppState { return load(); }

export function setState(updater: (s: AppState) => AppState) {
  _state = updater(load());
  persist();
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function useAppState<T>(selector: (s: AppState) => T): T {
  // Cache last (state, value). When the underlying store reference hasn't
  // changed, return the same value reference so selectors that build new
  // arrays/objects (e.g. `[...s.runs].sort(...)`) don't trip
  // useSyncExternalStore into an infinite render loop.
  const cache = useRef<{ s: AppState | null; v: T }>({ s: null, v: undefined as unknown as T });
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const get = () => {
    const s = load();
    if (cache.current.s === s) return cache.current.v;
    const v = selectorRef.current(s);
    cache.current = { s, v };
    return v;
  };
  return useSyncExternalStore(subscribe, get, get);
}

export function useHydrated(): boolean {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}

// ── action helpers ───────────────────────────────────────────────
export const actions = {
  createArtifact(kind: ArtifactKind, title: string): string {
    const id = `art_${Math.random().toString(36).slice(2, 9)}`;
    const now = Date.now();
    setState((s) => ({
      ...s,
      artifacts: [
        {
          id, projectId: s.activeProjectId, kind, title,
          ownerId: "you", status: "draft",
          createdAt: now, updatedAt: now,
          blocks: kind === "deck"
            ? [{ type: "slide", text: title }]
            : [{ type: "h1", text: title }]
        },
        ...s.artifacts
      ]
    }));
    return id;
  },
  updateArtifact(id: string, patch: Partial<Artifact>) {
    setState((s) => ({
      ...s,
      artifacts: s.artifacts.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a))
    }));
  },
  deleteArtifact(id: string) {
    setState((s) => ({ ...s, artifacts: s.artifacts.filter((a) => a.id !== id) }));
  },
  triageInbox(id: string, status: InboxStatus) {
    setState((s) => ({ ...s, inbox: s.inbox.map((i) => (i.id === id ? { ...i, status } : i)) }));
  },
  startRun(input: { agent: string; goal: string; artifactId?: string }): string {
    const id = `run_${Math.random().toString(36).slice(2, 9)}`;
    const now = Date.now();
    setState((s) => ({
      ...s,
      runs: [
        {
          id, projectId: s.activeProjectId,
          agent: input.agent, goal: input.goal,
          status: "running", createdAt: now,
          artifactId: input.artifactId
        },
        ...s.runs
      ]
    }));
    return id;
  },
  finishRun(id: string, patch: { status: RunStatus; cost?: number }) {
    setState((s) => ({
      ...s,
      runs: s.runs.map((r) => (r.id === id ? { ...r, ...patch, finishedAt: Date.now() } : r))
    }));
  },
  appendDocBlock(artifactId: string, text: string) {
    setState((s) => ({
      ...s,
      artifacts: s.artifacts.map((a) =>
        a.id === artifactId
          ? { ...a, blocks: [...a.blocks, { type: "p", text }], updatedAt: Date.now() }
          : a
      )
    }));
  },
  requestApproval(input: { scope: string; reason: string; artifactId?: string; artifactTitle?: string }): string {
    const id = `apr_${Math.random().toString(36).slice(2, 9)}`;
    setState((s) => ({
      ...s,
      approvals: [
        {
          id, scope: input.scope, reason: input.reason,
          artifactId: input.artifactId, artifactTitle: input.artifactTitle,
          requestedBy: "you", requestedAt: Date.now(),
          status: "pending"
        },
        ...s.approvals
      ]
    }));
    return id;
  },
  decideApproval(id: string, status: ApprovalStatus) {
    setState((s) => ({
      ...s,
      approvals: s.approvals.map((a) => (a.id === id ? { ...a, status, decidedAt: Date.now() } : a))
    }));
  },
  upsertConnector(c: Connector) {
    setState((s) => ({
      ...s,
      connectors: s.connectors.some((x) => x.id === c.id)
        ? s.connectors.map((x) => (x.id === c.id ? c : x))
        : [...s.connectors, c]
    }));
  },
  setConnectorStatus(id: string, status: Connector["status"], patch?: Partial<Connector>) {
    setState((s) => ({
      ...s,
      connectors: s.connectors.map((c) =>
        c.id === id
          ? { ...c, ...patch, status, connectedAt: status === "connected" ? Date.now() : c.connectedAt }
          : c
      )
    }));
  },
  appendDeckSlide(artifactId: string, text: string) {
    setState((s) => ({
      ...s,
      artifacts: s.artifacts.map((a) =>
        a.id === artifactId
          ? { ...a, blocks: [...a.blocks, { type: "slide", text }], updatedAt: Date.now() }
          : a
      )
    }));
  }
};
