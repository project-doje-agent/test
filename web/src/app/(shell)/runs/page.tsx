"use client";

import Link from "next/link";
import { useAppState, useHydrated } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";

export default function RunsPage() {
  const hydrated = useHydrated();
  const runs = useAppState((s) => [...s.runs].sort((a, b) => b.createdAt - a.createdAt));
  return (
    <>
      <PageHeader title="Runs" subtitle="Result-first view of every agent execution" />
      {!hydrated ? <div className="muted">Loading…</div> : (
        <table className="data-table">
          <thead>
            <tr><th>Goal</th><th>Agent</th><th>Status</th><th>Cost</th><th>When</th></tr>
          </thead>
          <tbody>
            {runs.length === 0 && <tr><td colSpan={5} className="muted">No runs yet</td></tr>}
            {runs.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/runs/${r.id}` as any}>{r.goal}</Link></td>
                <td>{r.agent}</td>
                <td><span className={`status-pill ${r.status}`}>{r.status}</span></td>
                <td>{r.cost ? `$${r.cost.toFixed(3)}` : "—"}</td>
                <td>{new Date(r.createdAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
