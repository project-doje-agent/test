"use client";

export type PolicyScope =
  | "share.public"
  | "share.workspace"
  | "export.pdf"
  | "export.pptx"
  | "export.docx"
  | "connector.send";

export interface PolicyDecision {
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
}

/**
 * Mocked default-deny-on-external policy. Mirrors the spirit of the backend
 * `PolicyAdapter` described in docs/ia-backend-mapping.md §5.
 */
export function evaluatePolicy(scope: PolicyScope, ctx: { artifactKind?: string }): PolicyDecision {
  if (scope === "share.workspace") {
    return { allowed: true, requiresApproval: false, reason: "workspace-internal sharing is auto-approved" };
  }
  if (scope === "share.public") {
    return { allowed: true, requiresApproval: true, reason: "public links require an approver per default-deny-on-external policy" };
  }
  if (scope === "export.pdf") {
    return { allowed: true, requiresApproval: false, reason: "PDF export is allowed within the workspace" };
  }
  if (scope === "export.pptx" || scope === "export.docx") {
    return { allowed: true, requiresApproval: true, reason: `${scope} extracts content; approval required` };
  }
  if (scope === "connector.send") {
    return { allowed: true, requiresApproval: true, reason: "outbound connector calls require approval" };
  }
  return { allowed: false, requiresApproval: false, reason: "unknown scope" };
}
