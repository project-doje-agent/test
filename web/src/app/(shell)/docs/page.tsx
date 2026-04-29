"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppState, useHydrated, actions } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";

export default function DocsPage() {
  const hydrated = useHydrated();
  const router = useRouter();
  const docs = useAppState((s) => s.artifacts.filter((a) => a.kind === "doc"));
  return (
    <>
      <PageHeader
        title="Docs"
        subtitle={`${docs.length} document${docs.length === 1 ? "" : "s"}`}
        actions={
          <button className="btn primary" onClick={() => {
            const id = actions.createArtifact("doc", "Untitled doc");
            router.push(`/docs/${id}` as any);
          }}>New Doc</button>
        }
      />
      {!hydrated ? <div className="muted">Loading…</div> : (
        <table className="data-table">
          <thead>
            <tr><th>Title</th><th>Status</th><th>Owner</th><th>Updated</th></tr>
          </thead>
          <tbody>
            {docs.length === 0 && <tr><td colSpan={4} className="muted">No docs yet</td></tr>}
            {docs.map((d) => (
              <tr key={d.id}>
                <td><Link href={`/docs/${d.id}` as any}>{d.title}</Link></td>
                <td><span className={`status-pill ${d.status}`}>{d.status}</span></td>
                <td>{d.ownerId}</td>
                <td>{new Date(d.updatedAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
