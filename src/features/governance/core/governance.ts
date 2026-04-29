import { randomUUID } from "node:crypto";
import type { PolicyAdapter, PolicyContext, PolicyDecision, ToolCall } from "../../../types.js";

export type ApprovalRisk = "low" | "medium" | "high";
export type ApprovalStatus = "pending" | "approved" | "denied";

export interface ApprovalRequest {
  id: string;
  subject: string;
  action: string;
  risk: ApprovalRisk;
  reason: string;
  requestedAt: string;
  decidedAt?: string | undefined;
  decidedBy?: string | undefined;
  status: ApprovalStatus;
}

export interface CreateApprovalRequest {
  subject: string;
  action: string;
  risk: ApprovalRisk;
  reason: string;
}

export class ApprovalQueue {
  private readonly requests = new Map<string, ApprovalRequest>();

  async request(input: CreateApprovalRequest): Promise<ApprovalRequest> {
    const request: ApprovalRequest = {
      ...input,
      id: randomUUID(),
      requestedAt: new Date().toISOString(),
      status: "pending"
    };
    this.requests.set(request.id, request);
    return request;
  }

  pending(): ApprovalRequest[] {
    return [...this.requests.values()].filter((request) => request.status === "pending");
  }

  async approve(id: string, actor: string): Promise<ApprovalRequest> {
    return this.decide(id, "approved", actor);
  }

  async deny(id: string, actor: string): Promise<ApprovalRequest> {
    return this.decide(id, "denied", actor);
  }

  async decisionFor(id: string): Promise<PolicyDecision & { status: ApprovalStatus }> {
    const request = this.require(id);
    return {
      allowed: request.status === "approved",
      reason: request.status === "denied" ? request.reason : undefined,
      status: request.status
    };
  }

  decisionForSubject(subject: string): PolicyDecision & { status: ApprovalStatus } {
    const request = [...this.requests.values()].find((item) => item.subject === subject);
    if (!request) {
      return { allowed: false, status: "pending", reason: `Approval pending for ${subject}` };
    }
    return {
      allowed: request.status === "approved",
      reason: request.status === "approved" ? undefined : `Approval ${request.status} for ${subject}`,
      status: request.status
    };
  }

  private decide(id: string, status: ApprovalStatus, actor: string): ApprovalRequest {
    const request = this.require(id);
    const updated: ApprovalRequest = {
      ...request,
      status,
      decidedBy: actor,
      decidedAt: new Date().toISOString()
    };
    this.requests.set(id, updated);
    return updated;
  }

  private require(id: string): ApprovalRequest {
    const request = this.requests.get(id);
    if (!request) throw new Error(`Approval request not found: ${id}`);
    return request;
  }
}

export class ApprovalPolicyAdapter implements PolicyAdapter {
  constructor(private readonly approvals: ApprovalQueue) {}

  async checkTool(call: ToolCall, _: PolicyContext): Promise<PolicyDecision> {
    const decision = this.approvals.decisionForSubject(`tool:${call.tool}`);
    return {
      allowed: decision.allowed,
      reason: decision.allowed ? undefined : decision.reason ?? `Approval ${decision.status} for tool:${call.tool}`
    };
  }
}
