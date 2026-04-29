"use client";

import { useEffect, useState } from "react";
import { actions, useAppState, useHydrated, type Connector } from "@/lib/store";
import { useInspector } from "@/components/Inspector";
import { PageHeader } from "@/components/PageHeader";

export default function ConnectorsPage() {
  const hydrated = useHydrated();
  const items = useAppState((s) => s.connectors);
  const { setTarget } = useInspector();
  const [editing, setEditing] = useState<Connector | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId) { setTarget(null); return; }
    const c = items.find((x) => x.id === selectedId);
    if (!c) return;
    setTarget({
      kind: "connector",
      id: c.id,
      title: c.name,
      meta: {
        kind: c.kind,
        status: c.status,
        endpoint: c.config?.endpoint ?? "—",
        model: c.config?.model ?? "—",
        scopes: (c.config?.scopes ?? []).join(", ") || "—",
        apiKey: c.config?.apiKeyMasked ?? "—",
        connected: c.connectedAt ? new Date(c.connectedAt).toLocaleString() : "—"
      },
      actions: [
        { label: c.status === "connected" ? "Disconnect" : "Connect", onRun: () => {
          if (c.status === "connected") actions.setConnectorStatus(c.id, "disconnected");
          else setEditing(c);
        } },
        { label: "Test connection", onRun: () => {
          actions.setConnectorStatus(c.id, c.kind === "mock" ? "connected" : (c.config?.apiKeyMasked ? "connected" : "error"));
        } }
      ],
      audit: c.connectedAt ? [{ ts: c.connectedAt, actor: "you", event: "connector.connected" }] : []
    });
    return () => setTarget(null);
  }, [selectedId, items, setTarget]);

  return (
    <>
      <PageHeader
        title="Connectors"
        subtitle="AI providers · Storage · Email · Webhooks · MCP"
      />
      {!hydrated ? <div className="muted">Loading…</div> : (
        <div className="card-grid">
          {items.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`conn-card${selectedId === c.id ? " selected" : ""}`}
              onClick={() => setSelectedId(c.id)}
            >
              <div className="conn-head">
                <span className="conn-icon">{iconFor(c.kind)}</span>
                <span className="conn-name">{c.name}</span>
                <span className={`status-pill ${c.status}`}>{c.status}</span>
              </div>
              <div className="conn-kind">{c.kind}</div>
              {c.config?.model && <div className="conn-meta">model: {c.config.model}</div>}
              {c.config?.endpoint && <div className="conn-meta">endpoint: {c.config.endpoint.replace(/^https?:\/\//, "")}</div>}
              <div className="conn-row">
                <span
                  className="btn ghost xs"
                  role="button"
                  onClick={(e) => { e.stopPropagation(); c.status === "connected" ? actions.setConnectorStatus(c.id, "disconnected") : setEditing(c); }}
                >{c.status === "connected" ? "Disconnect" : "Connect"}</span>
              </div>
            </button>
          ))}
        </div>
      )}
      {editing && (
        <ConnectModal
          connector={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            actions.setConnectorStatus(editing.id, "connected", {
              config: { ...editing.config, ...patch }
            });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function iconFor(kind: Connector["kind"]) {
  switch (kind) {
    case "model": return "✦";
    case "storage": return "▣";
    case "email": return "✉";
    case "calendar": return "▦";
    case "webhook": return "⌁";
    case "mcp": return "◈";
    case "mock": return "◇";
  }
}

function ConnectModal({
  connector, onClose, onSave
}: {
  connector: Connector;
  onClose: () => void;
  onSave: (patch: NonNullable<Connector["config"]>) => void;
}) {
  const [endpoint, setEndpoint] = useState(connector.config?.endpoint ?? "");
  const [model, setModel] = useState(connector.config?.model ?? "");
  const [apiKey, setApiKey] = useState("");
  const isModel = connector.kind === "model";
  const isMock = connector.kind === "mock";

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="ai-dialog" onClick={(e) => e.stopPropagation()}>
        <header className="ai-head">
          <div>
            <div className="ai-eyebrow">Connect · {connector.kind}</div>
            <div className="ai-title">{connector.name}</div>
          </div>
          <button className="btn ghost" onClick={onClose}>×</button>
        </header>
        <div className="ai-body">
          {!isMock && (
            <>
              {isModel && (
                <label className="ai-field">
                  <span>Endpoint</span>
                  <input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://…" />
                </label>
              )}
              {isModel && (
                <label className="ai-field">
                  <span>Model</span>
                  <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="claude-opus-4-7" />
                </label>
              )}
              <label className="ai-field">
                <span>API key</span>
                <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-…" />
              </label>
              <div className="ai-field">
                <span>Scopes requested</span>
                <ul className="scopes-list">
                  {(connector.config?.scopes ?? []).map((s) => <li key={s}>· {s}</li>)}
                  {(connector.config?.scopes ?? []).length === 0 && <li className="muted">none</li>}
                </ul>
              </div>
            </>
          )}
          {isMock && (
            <p className="muted">
              The Mock connector runs entirely in the browser and echoes prompts back. It needs no credentials —
              use it to try AI Assist without a backend.
            </p>
          )}
        </div>
        <footer className="ai-foot">
          <span className="muted">Credentials are stored locally and masked in the inspector.</span>
          <div className="ai-actions">
            <button className="btn ghost" onClick={onClose}>Cancel</button>
            <button
              className="btn primary"
              onClick={() => onSave({
                ...(isModel ? { endpoint, model } : {}),
                ...(apiKey ? { apiKeyMasked: maskKey(apiKey) } : {}),
                scopes: connector.config?.scopes
              })}
              disabled={!isMock && isModel && !apiKey}
            >Save & Connect</button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function maskKey(k: string): string {
  if (k.length <= 6) return "••••";
  return `${k.slice(0, 3)}••••${k.slice(-3)}`;
}
