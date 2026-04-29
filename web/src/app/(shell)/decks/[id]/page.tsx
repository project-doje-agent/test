"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { actions, useAppState, useHydrated } from "@/lib/store";
import { useInspector } from "@/components/Inspector";
import { PageHeader } from "@/components/PageHeader";
import { AiAssistButton, useAiAssist } from "@/components/AiAssist";
import { evaluatePolicy } from "@/lib/policy";

export default function DeckEditor() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const hydrated = useHydrated();
  const deck = useAppState((s) => s.artifacts.find((a) => a.id === id && a.kind === "deck"));
  const { setTarget } = useInspector();
  const ai = useAiAssist();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!deck) return;
    setTarget({
      kind: "deck",
      id: deck.id,
      title: deck.title,
      meta: { slides: deck.blocks.length, status: deck.status },
      history: [
        { ts: deck.createdAt, label: "created" },
        { ts: deck.updatedAt, label: "updated" }
      ],
      actions: [
        { label: "✦ Draft next slide", onRun: () => ai.open({
          artifactId: deck.id, artifactTitle: deck.title, artifactKind: "deck",
          defaultPrompt: `Draft the next slide for the deck "${deck.title}".`,
          autorun: true
        }) },
        { label: "Add blank slide", onRun: () => actions.updateArtifact(deck.id, { blocks: [...deck.blocks, { type: "slide", text: "New slide" }] }) },
        { label: "Export PPTX (gated)", onRun: () => {
          const d = evaluatePolicy("export.pptx", { artifactKind: "deck" });
          if (d.requiresApproval) {
            const aid = actions.requestApproval({ scope: "export.pptx", reason: d.reason, artifactId: deck.id, artifactTitle: deck.title });
            alert(`Approval requested (${aid}). See Home › Approvals.`);
          } else { alert(`Allowed: ${d.reason}`); }
        } },
        { label: "Share publicly (gated)", onRun: () => {
          const d = evaluatePolicy("share.public", { artifactKind: "deck" });
          if (d.requiresApproval) {
            const aid = actions.requestApproval({ scope: "share.public", reason: d.reason, artifactId: deck.id, artifactTitle: deck.title });
            alert(`Approval requested (${aid}). See Home › Approvals.`);
          } else { alert(`Allowed: ${d.reason}`); }
        } },
        { label: "Delete", onRun: () => { if (confirm("Delete this deck?")) { actions.deleteArtifact(deck.id); router.push("/decks" as any); } } }
      ],
      audit: [{ ts: deck.createdAt, actor: "you", event: "deck.created" }]
    });
    return () => setTarget(null);
  }, [deck, router, setTarget, ai]);

  if (!hydrated) return <div className="muted">Loading…</div>;
  if (!deck) return <div className="muted">Deck not found.</div>;
  const slide = deck.blocks[active];

  return (
    <>
      <PageHeader
        title={deck.title}
        subtitle={`Deck · ${deck.blocks.length} slides`}
        actions={
          <AiAssistButton
            artifactId={deck.id}
            artifactTitle={deck.title}
            artifactKind="deck"
            defaultPrompt={`Draft the next slide for "${deck.title}".`}
          />
        }
      />
      <div className="deck-editor">
        <aside className="slide-strip">
          {deck.blocks.map((s, i) => (
            <button
              key={i}
              type="button"
              className={i === active ? "slide-thumb active" : "slide-thumb"}
              onClick={() => setActive(i)}
            >
              <span className="slide-num">{i + 1}</span>
              <span className="slide-snip">{s.text?.slice(0, 30) || "—"}</span>
            </button>
          ))}
          <button
            type="button"
            className="slide-thumb add"
            onClick={() => {
              actions.updateArtifact(deck.id, { blocks: [...deck.blocks, { type: "slide", text: "" }] });
              setActive(deck.blocks.length);
            }}
          >+ Slide</button>
        </aside>
        <div className="slide-stage">
          <div className="slide-canvas">
            <textarea
              className="slide-text"
              value={slide?.text ?? ""}
              placeholder="Slide content"
              onChange={(e) => {
                const next = deck.blocks.slice();
                next[active] = { ...slide, type: "slide", text: e.target.value };
                actions.updateArtifact(deck.id, { blocks: next });
              }}
            />
          </div>
        </div>
      </div>
    </>
  );
}
