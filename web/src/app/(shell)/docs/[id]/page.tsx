"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { actions, useAppState, useHydrated } from "@/lib/store";
import { useInspector } from "@/components/Inspector";
import { PageHeader } from "@/components/PageHeader";
import { AiAssistButton, useAiAssist } from "@/components/AiAssist";
import { evaluatePolicy } from "@/lib/policy";

export default function DocEditor() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const hydrated = useHydrated();
  const doc = useAppState((s) => s.artifacts.find((a) => a.id === id && a.kind === "doc"));
  const { setTarget } = useInspector();
  const ai = useAiAssist();

  useEffect(() => {
    if (!doc) return;
    setTarget({
      kind: "doc",
      id: doc.id,
      title: doc.title,
      meta: { status: doc.status, owner: doc.ownerId, blocks: doc.blocks.length },
      history: [
        { ts: doc.createdAt, label: "created" },
        { ts: doc.updatedAt, label: "updated" }
      ],
      sources: [],
      permissions: [{ principal: doc.ownerId, level: "owner" }],
      comments: [],
      actions: [
        { label: "✦ Summarize", onRun: () => ai.open({
          artifactId: doc.id, artifactTitle: doc.title, artifactKind: "doc",
          defaultPrompt: `Summarize the doc titled "${doc.title}" in 5 bullet points.`,
          autorun: true
        }) },
        { label: "✦ Continue writing", onRun: () => ai.open({
          artifactId: doc.id, artifactTitle: doc.title, artifactKind: "doc",
          defaultPrompt: `Continue the doc titled "${doc.title}" with the next paragraph.`
        }) },
        { label: "Convert to deck", onRun: () => {
          const newId = actions.createArtifact("deck", `${doc.title} — deck`);
          router.push(`/decks/${newId}` as any);
        } },
        { label: "Share publicly (gated)", onRun: () => {
          const d = evaluatePolicy("share.public", { artifactKind: "doc" });
          if (d.requiresApproval) {
            const aid = actions.requestApproval({ scope: "share.public", reason: d.reason, artifactId: doc.id, artifactTitle: doc.title });
            alert(`Approval requested (${aid}). See Home › Approvals.`);
          } else {
            alert(`Allowed: ${d.reason}`);
          }
        } },
        { label: "Export PDF (gated)", onRun: () => {
          const d = evaluatePolicy("export.pdf", { artifactKind: "doc" });
          alert(d.requiresApproval ? `Requires approval: ${d.reason}` : `Allowed: ${d.reason}`);
        } },
        { label: "Delete", onRun: () => { if (confirm("Delete this doc?")) { actions.deleteArtifact(doc.id); router.push("/docs" as any); } } }
      ],
      audit: [{ ts: doc.createdAt, actor: "you", event: "doc.created" }]
    });
    return () => setTarget(null);
  }, [doc, router, setTarget, ai]);

  if (!hydrated) return <div className="muted">Loading…</div>;
  if (!doc) return <div className="muted">Doc not found.</div>;

  return (
    <>
      <PageHeader
        title={doc.title}
        subtitle={`Doc · ${doc.status} · updated ${new Date(doc.updatedAt).toLocaleString()}`}
        actions={
          <AiAssistButton
            artifactId={doc.id}
            artifactTitle={doc.title}
            artifactKind="doc"
            defaultPrompt={`Continue the doc titled "${doc.title}".`}
          />
        }
      />
      <div className="doc-editor">
        <input
          className="doc-title-input"
          value={doc.title}
          onChange={(e) => actions.updateArtifact(doc.id, { title: e.target.value })}
        />
        {doc.blocks.map((b, i) => (
          <textarea
            key={i}
            className={`doc-block ${b.type}`}
            value={b.text ?? ""}
            placeholder={b.type === "h1" ? "Heading" : "Write something…"}
            onChange={(e) => {
              const next = doc.blocks.slice();
              next[i] = { ...b, text: e.target.value };
              actions.updateArtifact(doc.id, { blocks: next });
            }}
          />
        ))}
        <button
          className="btn ghost"
          onClick={() => actions.updateArtifact(doc.id, { blocks: [...doc.blocks, { type: "p", text: "" }] })}
        >+ Block</button>
      </div>
    </>
  );
}
