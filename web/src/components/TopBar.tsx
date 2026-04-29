"use client";

import { actions, useAppState } from "@/lib/store";
import { evaluatePolicy } from "@/lib/policy";
import { usePalette } from "./CommandPalette";

export function TopBar() {
  const project = useAppState((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const pending = useAppState((s) => s.approvals.filter((a) => a.status === "pending").length);
  const palette = usePalette();

  const onShare = () => {
    const d = evaluatePolicy("share.public", {});
    if (d.requiresApproval) {
      actions.requestApproval({ scope: "share.public", reason: d.reason, artifactTitle: project?.name });
      alert(`Approval requested. See Home › Approvals (${pending + 1} pending).`);
    } else {
      alert(`Allowed: ${d.reason}`);
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="topbar-project">
          <span className="topbar-project-mark">◆</span>
          <span>{project?.name ?? "—"}</span>
        </div>
      </div>
      <div className="topbar-center">
        <button
          type="button"
          className="topbar-search"
          onClick={() => palette.open()}
          aria-label="Search and commands"
        >
          <span>Search or run a command…</span>
          <kbd>⌘K</kbd>
        </button>
      </div>
      <div className="topbar-right">
        <button className="topbar-btn" type="button" onClick={onShare}>Share</button>
        <button className="topbar-btn ghost" type="button" aria-label="Notifications">
          🔔{pending > 0 && <span className="topbar-badge">{pending}</span>}
        </button>
        <div className="topbar-avatar" aria-label="You">Y</div>
      </div>
    </header>
  );
}
