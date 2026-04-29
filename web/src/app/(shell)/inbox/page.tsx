"use client";

import { useRouter } from "next/navigation";
import { useAppState, useHydrated, actions } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { useAiAssist } from "@/components/AiAssist";

export default function InboxPage() {
  const hydrated = useHydrated();
  const router = useRouter();
  const ai = useAiAssist();
  const items = useAppState((s) => [...s.inbox].sort((a, b) => b.receivedAt - a.receivedAt));

  const makeDoc = (item: { id: string; subject: string; from: string }) => {
    const docId = actions.createArtifact("doc", item.subject || `From ${item.from}`);
    actions.triageInbox(item.id, "triaged");
    router.push(`/docs/${docId}` as any);
    setTimeout(() => {
      ai.open({
        artifactId: docId,
        artifactTitle: item.subject,
        artifactKind: "doc",
        defaultPrompt: `Draft a doc that captures and structures this inbox item.\n\nFrom: ${item.from}\nSubject: ${item.subject}\n\nProduce: TL;DR, key points, suggested next actions.`
      });
    }, 50);
  };
  return (
    <>
      <PageHeader title="Inbox" subtitle="Email · Webhook · Form · File drops" />
      {!hydrated ? <div className="muted">Loading…</div> : (
        <table className="data-table">
          <thead>
            <tr><th>From</th><th>Subject</th><th>Channel</th><th>Status</th><th>When</th><th></th></tr>
          </thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={6} className="muted">Inbox empty</td></tr>}
            {items.map((i) => (
              <tr key={i.id}>
                <td>{i.from}</td>
                <td>{i.subject}</td>
                <td><span className="chan-badge">{i.channel}</span></td>
                <td><span className={`status-pill ${i.status}`}>{i.status}</span></td>
                <td>{new Date(i.receivedAt).toLocaleString()}</td>
                <td className="row-actions">
                  <button className="btn xs" onClick={() => makeDoc(i)}>Make Doc</button>
                  <button className="btn ghost xs" onClick={() => actions.triageInbox(i.id, "triaged")}>Triage</button>
                  <button className="btn ghost xs" onClick={() => actions.triageInbox(i.id, "done")}>Done</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
