"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { INSPECTOR_TABS, type InspectorTab } from "@/lib/ia";

export interface InspectorTarget {
  kind: string;
  id: string;
  title: string;
  meta?: Record<string, string | number>;
  sources?: Array<{ title: string; url?: string }>;
  history?: Array<{ ts: number; label: string }>;
  permissions?: Array<{ principal: string; level: string }>;
  comments?: Array<{ author: string; text: string; ts: number }>;
  actions?: Array<{ label: string; onRun?: () => void }>;
  audit?: Array<{ ts: number; actor: string; event: string }>;
}

interface InspectorCtx {
  target: InspectorTarget | null;
  setTarget: (t: InspectorTarget | null) => void;
}

const Ctx = createContext<InspectorCtx>({ target: null, setTarget: () => {} });

export function InspectorProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<InspectorTarget | null>(null);
  const value = useMemo(() => ({ target, setTarget }), [target]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useInspector() { return useContext(Ctx); }

export function Inspector() {
  const { target } = useInspector();
  const [tab, setTab] = useState<InspectorTab>("Details");
  return (
    <aside className="inspector">
      <div className="inspector-head">
        <div className="inspector-kind">{target?.kind ?? "no selection"}</div>
        <div className="inspector-title">{target?.title ?? "Select an object to inspect"}</div>
      </div>
      <nav className="inspector-tabs" aria-label="Inspector tabs">
        {INSPECTOR_TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={tab === t ? "inspector-tab active" : "inspector-tab"}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      <div className="inspector-body">
        {!target && <div className="inspector-empty">Pick a doc, deck, run, or asset to see details, history, sources, and audit here.</div>}
        {target && tab === "Details" && (
          <ul className="kv">
            <li><span>id</span><code>{target.id}</code></li>
            <li><span>kind</span><code>{target.kind}</code></li>
            {Object.entries(target.meta ?? {}).map(([k, v]) => (
              <li key={k}><span>{k}</span><code>{String(v)}</code></li>
            ))}
          </ul>
        )}
        {target && tab === "History" && (
          <List items={target.history} render={(h) => `${new Date(h.ts).toLocaleString()} — ${h.label}`} empty="No history yet" />
        )}
        {target && tab === "Sources" && (
          <List items={target.sources} render={(s) => s.url ? `${s.title} — ${s.url}` : s.title} empty="No sources cited" />
        )}
        {target && tab === "Permissions" && (
          <List items={target.permissions} render={(p) => `${p.principal} · ${p.level}`} empty="Default workspace permissions" />
        )}
        {target && tab === "Comments" && (
          <List items={target.comments} render={(c) => `${c.author}: ${c.text}`} empty="No comments yet" />
        )}
        {target && tab === "Actions" && (
          <ul className="actions">
            {(target.actions ?? []).length === 0 && <li className="muted">No actions available</li>}
            {(target.actions ?? []).map((a, i) => (
              <li key={i}>
                <button type="button" className="action-btn" onClick={a.onRun}>{a.label}</button>
              </li>
            ))}
          </ul>
        )}
        {target && tab === "Audit" && (
          <List items={target.audit} render={(a) => `${new Date(a.ts).toLocaleString()} · ${a.actor} · ${a.event}`} empty="No audit entries" />
        )}
      </div>
    </aside>
  );
}

function List<T>({ items, render, empty }: { items?: T[]; render: (x: T) => string; empty: string }) {
  if (!items || items.length === 0) return <div className="muted">{empty}</div>;
  return (
    <ul className="plain-list">
      {items.map((x, i) => <li key={i}>{render(x)}</li>)}
    </ul>
  );
}
