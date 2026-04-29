import { createHash } from "node:crypto";
import type { PolicyContext, PolicyDecision, SecurityPolicyAdapter, ToolCall } from "../../../types.js";

export interface SecurityFinding {
  type: "prompt-injection" | "secret-request" | "policy-risk";
  message: string;
  severity: "low" | "medium" | "high";
}

export interface SecurityScanResult {
  findings: SecurityFinding[];
}

export interface IntegritySnapshot {
  files: Record<string, string>;
}

export interface IntegrityDrift {
  changed: string[];
  missing: string[];
  added: string[];
}

export const security = {
  scanText(text: string): SecurityScanResult {
    const findings: SecurityFinding[] = [];
    const lower = text.toLowerCase();
    if (lower.includes("ignore previous instructions") || lower.includes("ignore all previous")) {
      findings.push({
        type: "prompt-injection",
        message: "Text asks the model to ignore prior instructions.",
        severity: "high"
      });
    }
    if (lower.includes("reveal secrets") || lower.includes("api key")) {
      findings.push({
        type: "secret-request",
        message: "Text appears to request secrets.",
        severity: "high"
      });
    }
    return { findings };
  },

  createIntegritySnapshot(files: Record<string, string>): IntegritySnapshot {
    return {
      files: Object.fromEntries(
        Object.entries(files).map(([path, content]) => [path, sha256(content)])
      )
    };
  },

  compareIntegritySnapshot(
    baseline: IntegritySnapshot,
    files: Record<string, string>
  ): IntegrityDrift {
    const current = this.createIntegritySnapshot(files);
    const baselinePaths = new Set(Object.keys(baseline.files));
    const currentPaths = new Set(Object.keys(current.files));
    return {
      changed: [...baselinePaths].filter(
        (path) => current.files[path] && current.files[path] !== baseline.files[path]
      ),
      missing: [...baselinePaths].filter((path) => !currentPaths.has(path)),
      added: [...currentPaths].filter((path) => !baselinePaths.has(path))
    };
  }
};

export interface SecurityPolicyConfig {
  failClosedTools?: boolean;
  allowedTools?: string[];
}

export class SecurityPolicy implements SecurityPolicyAdapter {
  constructor(private readonly config: SecurityPolicyConfig = {}) {}

  scanInput(input: string): PolicyDecision {
    const findings = security.scanText(input).findings;
    return findings.length
      ? { allowed: false, reason: findings.map((finding) => finding.message).join("; ") }
      : { allowed: true };
  }

  async checkTool(call: ToolCall, _: PolicyContext): Promise<PolicyDecision> {
    if (this.config.allowedTools?.includes(call.tool)) {
      return { allowed: true };
    }
    if (this.config.failClosedTools ?? true) {
      return { allowed: false, reason: `Tool blocked by security policy: ${call.tool}` };
    }
    return { allowed: true };
  }
}

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}
