"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAppState, useHydrated } from "@/lib/store";
import { useInspector } from "@/components/Inspector";
import { PageHeader } from "@/components/PageHeader";

export default function RunDetail() {
  const { id } = useParams<{ id: string }>();
  const hydrated = useHydrated();
  const run = useAppState((s) => s.runs.find((r) => r.id === id));
  const artifact = useAppState((s) => run?.artifactId ? s.artifacts.find((a) => a.id === run.artifactId) : undefined);
  const { setTarget } = useInspector();

  useEffect(() => {
    if (!run) return;
    setTarget({
      kind: "run",
      id: run.id,
      title: run.goal,
      meta: { agent: run.agent, status: run.status, cost: run.cost ?? 0 },
      history: [
        { ts: run.createdAt, label: "started" },
        ...(run.finishedAt ? [{ ts: run.finishedAt, label: "finished" }] : [])
      ],
      sources: artifact ? [{ title: artifact.title }] : [],
      audit: [{ ts: run.createdAt, actor: run.agent, event: `run.${run.status}` }]
    });
    return () => setTarget(null);
  }, [run, artifact, setTarget]);

  if (!hydrated) return <div className="muted">Loading…</div>;
  if (!run) return <div className="muted">Run not found.</div>;

  return (
    <>
      <PageHeader
        title={run.goal}
        subtitle={`Run · ${run.agent} · ${run.status}`}
      />
      <section className="run-result">
        <h2>Artifact</h2>
        {artifact ? (
          <Link className="run-artifact" href={`/${artifact.kind === "deck" ? "decks" : artifact.kind === "board" ? "boards" : "docs"}/${artifact.id}` as any}>
            <span className="kind-badge">{artifact.kind}</span>
            {artifact.title}
          </Link>
        ) : <div className="muted">No artifact produced</div>}
      </section>
      <details className="run-trace">
        <summary>Trace & events (advanced)</summary>
        <pre>{JSON.stringify(run, null, 2)}</pre>
      </details>
    </>
  );
}
