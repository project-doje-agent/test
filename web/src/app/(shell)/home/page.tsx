"use client";

import Link from "next/link";
import { useAppState, useHydrated, actions } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const hydrated = useHydrated();
  const router = useRouter();
  const recent = useAppState((s) => [...s.artifacts].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6));
  const runs = useAppState((s) => [...s.runs].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5));
  const inbox = useAppState((s) => s.inbox.filter((i) => i.status === "new"));
  const failing = useAppState((s) => s.runs.filter((r) => r.status === "failed"));
  const approvals = useAppState((s) => s.approvals.filter((a) => a.status === "pending"));

  return (
    <>
      <PageHeader
        title="Home"
        subtitle="Today at a glance"
        actions={
          <>
            <button className="btn primary" onClick={() => {
              const id = actions.createArtifact("doc", "Untitled doc"); router.push(`/docs/${id}` as any);
            }}>New Doc</button>
            <button className="btn" onClick={() => {
              const id = actions.createArtifact("deck", "Untitled deck"); router.push(`/decks/${id}` as any);
            }}>New Deck</button>
          </>
        }
      />
      {!hydrated ? <div className="muted">Loading…</div> : (
        <div className="home-grid">
          <Card title="Recent">
            {recent.length === 0 ? <Empty msg="Nothing yet" /> : (
              <ul className="link-list">
                {recent.map((a) => (
                  <li key={a.id}>
                    <Link href={(a.kind === "doc" ? `/docs/${a.id}` : a.kind === "deck" ? `/decks/${a.id}` : `/boards/${a.id}`) as any}>
                      <span className="kind-badge">{a.kind}</span>
                      <span>{a.title}</span>
                    </Link>
                    <time>{new Date(a.updatedAt).toLocaleTimeString()}</time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Continue">
            {recent[0] ? (
              <Link className="continue" href={(recent[0].kind === "doc" ? `/docs/${recent[0].id}` : `/decks/${recent[0].id}`) as any}>
                <div className="continue-title">{recent[0].title}</div>
                <div className="continue-sub">last edited {new Date(recent[0].updatedAt).toLocaleString()}</div>
              </Link>
            ) : <Empty msg="No artifacts yet" />}
          </Card>
          <Card title={`Inbox · ${inbox.length}`}>
            {inbox.length === 0 ? <Empty msg="Inbox zero" /> : (
              <ul className="link-list">
                {inbox.slice(0, 5).map((i) => (
                  <li key={i.id}><Link href="/inbox"><span>{i.subject}</span></Link><time>{i.from}</time></li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={`Approvals · ${approvals.length}`}>
            {approvals.length === 0 ? <Empty msg="No approvals pending" /> : (
              <ul className="approval-list">
                {approvals.map((a) => (
                  <li key={a.id} className="approval-row">
                    <div className="approval-meta">
                      <div className="approval-scope">{a.scope}</div>
                      <div className="approval-title">{a.artifactTitle ?? "—"}</div>
                      <div className="approval-reason">{a.reason}</div>
                    </div>
                    <div className="approval-controls">
                      <button className="btn primary xs" onClick={() => actions.decideApproval(a.id, "approved")}>Approve</button>
                      <button className="btn ghost xs" onClick={() => actions.decideApproval(a.id, "denied")}>Deny</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={`Failing · ${failing.length}`}>
            {failing.length === 0 ? <Empty msg="All green" /> : (
              <ul className="link-list">
                {failing.map((r) => (
                  <li key={r.id}><Link href={`/runs/${r.id}` as any}><span>{r.goal}</span></Link><time>{r.agent}</time></li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Recent runs">
            {runs.length === 0 ? <Empty msg="No runs yet" /> : (
              <ul className="link-list">
                {runs.map((r) => (
                  <li key={r.id}>
                    <Link href={`/runs/${r.id}` as any}>
                      <span className={`status-pill ${r.status}`}>{r.status}</span>
                      <span>{r.goal}</span>
                    </Link>
                    <time>{r.agent}</time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <header className="card-head">{title}</header>
      <div className="card-body">{children}</div>
    </section>
  );
}
function Empty({ msg }: { msg: string }) { return <div className="muted">{msg}</div>; }
