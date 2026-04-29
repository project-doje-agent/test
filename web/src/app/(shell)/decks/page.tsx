"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppState, useHydrated, actions } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";

export default function DecksPage() {
  const hydrated = useHydrated();
  const router = useRouter();
  const decks = useAppState((s) => s.artifacts.filter((a) => a.kind === "deck"));
  return (
    <>
      <PageHeader
        title="Decks"
        subtitle={`${decks.length} deck${decks.length === 1 ? "" : "s"}`}
        actions={
          <button className="btn primary" onClick={() => {
            const id = actions.createArtifact("deck", "Untitled deck");
            router.push(`/decks/${id}` as any);
          }}>New Deck</button>
        }
      />
      {!hydrated ? <div className="muted">Loading…</div> : (
        <div className="card-grid">
          {decks.length === 0 && <div className="muted">No decks yet</div>}
          {decks.map((d) => (
            <Link key={d.id} href={`/decks/${d.id}` as any} className="thumb-card">
              <div className="thumb-preview">▥</div>
              <div className="thumb-meta">
                <div className="thumb-title">{d.title}</div>
                <div className="thumb-sub">{d.blocks.length} slides · {new Date(d.updatedAt).toLocaleDateString()}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
