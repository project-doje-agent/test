"use client";

import { useState } from "react";
import { actions } from "@/lib/store";
import { evaluatePolicy, type PolicyScope } from "@/lib/policy";

interface Props {
  scope: PolicyScope;
  label: string;
  artifactId?: string;
  artifactTitle?: string;
  className?: string;
  onApproved?: () => void;
}

export function ApprovalButton({ scope, label, artifactId, artifactTitle, className, onApproved }: Props) {
  const [feedback, setFeedback] = useState<string | null>(null);

  const onClick = () => {
    const decision = evaluatePolicy(scope, { artifactKind: undefined });
    if (!decision.allowed) {
      setFeedback(`Blocked: ${decision.reason}`);
      return;
    }
    if (decision.requiresApproval) {
      const id = actions.requestApproval({
        scope, reason: decision.reason, artifactId, artifactTitle
      });
      setFeedback(`Approval requested (${id.slice(0, 8)}…) — see Home › Approvals`);
      return;
    }
    setFeedback(`Allowed: ${decision.reason}`);
    onApproved?.();
  };

  return (
    <span className="approval-wrap">
      <button className={className ?? "btn"} onClick={onClick}>{label}</button>
      {feedback && <span className="approval-feedback">{feedback}</span>}
    </span>
  );
}
