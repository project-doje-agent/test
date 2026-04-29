"use client";

import { useAppState, useHydrated } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";

export default function AssetsPage() {
  const hydrated = useHydrated();
  const assets = useAppState((s) => s.assets);
  return (
    <>
      <PageHeader title="Assets" subtitle="Images · Icons · Brandkits · Templates · Datasets · PDFs" />
      {!hydrated ? <div className="muted">Loading…</div> : (
        <div className="card-grid">
          {assets.length === 0 && <div className="muted">No assets uploaded yet</div>}
          {assets.map((a) => (
            <div key={a.id} className="thumb-card">
              <div className="thumb-preview">{a.type === "image" ? "▣" : a.type === "icon" ? "✦" : "◳"}</div>
              <div className="thumb-meta">
                <div className="thumb-title">{a.name}</div>
                <div className="thumb-sub">{a.type} · {Math.round(a.size / 1024)} KB</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
