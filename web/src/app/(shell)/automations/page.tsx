"use client";

import { useAppState, useHydrated } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";

export default function AutomationsPage() {
  const hydrated = useHydrated();
  const items = useAppState((s) => s.automations);
  return (
    <>
      <PageHeader title="Automations" subtitle="Triggers · Flows · Failure handling" />
      {!hydrated ? <div className="muted">Loading…</div> : (
        <table className="data-table">
          <thead>
            <tr><th>Name</th><th>Trigger</th><th>Enabled</th><th>Last status</th><th>Last run</th></tr>
          </thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={5} className="muted">No automations yet</td></tr>}
            {items.map((a) => (
              <tr key={a.id}>
                <td>{a.name}</td>
                <td>{a.trigger}</td>
                <td>{a.enabled ? "on" : "off"}</td>
                <td>{a.lastStatus ? <span className={`status-pill ${a.lastStatus}`}>{a.lastStatus}</span> : "—"}</td>
                <td>{a.lastRun ? new Date(a.lastRun).toLocaleString() : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
