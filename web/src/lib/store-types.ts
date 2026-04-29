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
