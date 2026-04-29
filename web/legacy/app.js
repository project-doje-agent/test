import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import htm from "htm";

const html = htm.bind(React.createElement);

const STORAGE_KEY = "agentflow.conversations.v1";
const SETTINGS_KEY = "agentflow.settings.v1";

const DEFAULT_SETTINGS = {
  theme: "dark",
  modelKind: "anthropic",
  modelName: "",
  endpoint: "",
  apiKey: ""
};

const MODEL_KINDS = [
  "anthropic",
  "openai",
  "openai-codex",
  "openai-compatible",
  "anthropic-compatible",
  "ollama",
  "vllm",
  "cli",
  "cli:codex",
  "cli:claude-code",
  "cli:qwen"
];

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function newConversation(agentName) {
  return {
    id: crypto.randomUUID(),
    title: "New chat",
    agent: agentName ?? null,
    messages: [],
    trace: [],
    plan: [],
    files: [],
    sources: [],
    createdAt: Date.now()
  };
}

function classNames(...parts) {
  return parts.filter(Boolean).join(" ");
}

function formatTime(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleTimeString();
  } catch {
    return ts;
  }
}

function stringify(value) {
  if (typeof value === "string") return value;
  try {
    const json = JSON.stringify(value, null, 2);
    return json.length > 600 ? json.slice(0, 600) + "…" : json;
  } catch {
    return String(value);
  }
}

// ── tiny markdown (bold, italic, inline code, code fences, links, lists) ──
function renderMarkdown(src) {
  if (!src) return [];
  const lines = src.split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      blocks.push({ type: "code", lang, text: buf.join("\n") });
      i++;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[-*]\s+/, ""));
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }
    if (line.trim() === "") {
      blocks.push({ type: "br" });
      i++;
      continue;
    }
    const m = /^(#{1,3})\s+(.*)$/.exec(line);
    if (m) {
      blocks.push({ type: "h", level: m[1].length, text: m[2] });
      i++;
      continue;
    }
    blocks.push({ type: "p", text: line });
    i++;
  }
  return blocks;
}

function inline(text) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m;
  let key = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const seg = m[0];
    if (seg.startsWith("**")) out.push(html`<strong key=${key++}>${seg.slice(2, -2)}</strong>`);
    else if (seg.startsWith("`")) out.push(html`<code key=${key++}>${seg.slice(1, -1)}</code>`);
    else if (seg.startsWith("[")) {
      const lm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(seg);
      out.push(html`<a key=${key++} href=${lm[2]} target="_blank" rel="noopener">${lm[1]}</a>`);
    } else if (seg.startsWith("*")) out.push(html`<em key=${key++}>${seg.slice(1, -1)}</em>`);
    last = m.index + seg.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function Markdown({ source }) {
  const blocks = renderMarkdown(source);
  return blocks.map((b, i) => {
    if (b.type === "h")
      return html`<div key=${i} class=${`md-h md-h${b.level}`}>${inline(b.text)}</div>`;
    if (b.type === "code")
      return html`
        <pre key=${i} class="md-code"><div class="md-code-bar"><span>${b.lang || "code"}</span><button onClick=${() => navigator.clipboard?.writeText(b.text)}>copy</button></div><code>${b.text}</code></pre>
      `;
    if (b.type === "ul")
      return html`<ul key=${i} class="md-ul">${b.items.map((t, j) => html`<li key=${j}>${inline(t)}</li>`)}</ul>`;
    if (b.type === "ol")
      return html`<ol key=${i} class="md-ol">${b.items.map((t, j) => html`<li key=${j}>${inline(t)}</li>`)}</ol>`;
    if (b.type === "br") return html`<div key=${i} class="md-br"></div>`;
    return html`<div key=${i} class="md-p">${inline(b.text)}</div>`;
  });
}

// ── Sidebar ──
function Sidebar({ agents, conversations, activeId, activeAgent, onPick, onPickAgent, onNew, onDelete, onCommand }) {
  return html`
    <aside class="sidebar">
      <div class="sidebar-header">
        <button class="new-chat" onClick=${onNew} title="New chat (⌘N)">
          <svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 1v14M1 8h14" stroke="currentColor" stroke-width="1.5" /></svg>
          New chat
        </button>
        <button class="kbd-btn" onClick=${onCommand} title="Command palette (⌘K)">
          <span class="kbd">⌘K</span>
        </button>
      </div>
      <div class="sidebar-section">
        <div class="sidebar-label">Agents <span class="badge">${agents.length}</span></div>
        <ul class="agent-list">
          ${agents.length === 0
            ? html`<li class="muted">no agents registered</li>`
            : agents.map((a) => html`
                <li key=${a.name} class=${classNames(activeAgent === a.name && "active")} onClick=${() => onPickAgent(a.name)}>
                  <span class="agent-dot"></span>
                  <span class="conv-title">${a.name}</span>
                  ${a.model ? html`<span class="agent-model">${a.model}</span>` : null}
                </li>
              `)}
        </ul>
      </div>
      <div class="sidebar-section grow">
        <div class="sidebar-label">Conversations <span class="badge">${conversations.length}</span></div>
        <ul class="conversation-list">
          ${conversations.length === 0
            ? html`<li class="muted">no conversations yet</li>`
            : conversations.map((c) => html`
                <li key=${c.id} class=${classNames(activeId === c.id && "active")} onClick=${() => onPick(c.id)}>
                  <span class="conv-title">${c.title || "Untitled"}</span>
                  <button class="conv-del" title="Delete" onClick=${(e) => { e.stopPropagation(); onDelete(c.id); }}>×</button>
                </li>
              `)}
        </ul>
      </div>
      <div class="sidebar-footer">
        <div class="brand">◆ AgentFlow</div>
        <div class="brand-sub">provider-neutral runtime</div>
      </div>
    </aside>
  `;
}

// ── Welcome ──
function Welcome({ onSuggest }) {
  const ideas = [
    { icon: "✦", title: "Plan a refactor", prompt: "Plan a multi-step refactor across these adapters." },
    { icon: "⚡", title: "Replay a run", prompt: "Write a deterministic replay test for the last conversation." },
    { icon: "◎", title: "Inspect trace", prompt: "Summarize the latest run trace and call out tool failures." },
    { icon: "✎", title: "Draft a spec", prompt: "Draft a one-page spec for a new ToolAdapter." }
  ];
  return html`
    <div class="welcome">
      <div class="welcome-mark">◆</div>
      <h1>What should we build today?</h1>
      <p>Pick an agent, then send a prompt. Tool calls, plans, files, and live events stream into the right panel.</p>
      <div class="suggestions">
        ${ideas.map((s) => html`
          <button key=${s.title} class="suggestion-card" onClick=${() => onSuggest(s.prompt)}>
            <div class="suggestion-icon">${s.icon}</div>
            <div class="suggestion-title">${s.title}</div>
            <div class="suggestion-sub">${s.prompt}</div>
          </button>
        `)}
      </div>
    </div>
  `;
}

// ── Message ──
function Message({ msg, onCopy }) {
  if (msg.role === "tool") {
    const stateLabel = msg.state === "ok" ? "completed" : msg.state === "blocked" ? "blocked" : "running";
    return html`
      <div class="message tool">
        <div class="avatar">⚙</div>
        <div class="body">
          <div class=${classNames("tool-card", msg.state ?? "running")}>
            <div class="tool-card-head">
              <div class="tool-card-head-left">
                <span class="tool-name">${msg.tool ?? "tool"}</span>
                ${msg.state === "running" ? html`<span class="spinner"></span>` : null}
              </div>
              <span class=${classNames("tool-state", msg.state)}>${stateLabel}</span>
            </div>
            <details ${msg.state === "running" ? "open" : ""}>
              <summary>details</summary>
              <div class="tool-card-row">
                <span class="tool-label">input</span>
                <pre class="tool-block">${msg.content}</pre>
              </div>
              ${msg.output ? html`
                <div class="tool-card-row">
                  <span class="tool-label">output</span>
                  <pre class="tool-block">${msg.output}</pre>
                </div>
              ` : null}
            </details>
          </div>
        </div>
      </div>
    `;
  }
  const initial = msg.role === "user" ? "U" : "A";
  return html`
    <div class=${classNames("message", msg.role, msg.error && "error")}>
      <div class="avatar">${initial}</div>
      <div class="body">
        <div class="message-head">
          <div class="role">${msg.role}</div>
          ${msg.role === "assistant" && msg.content ? html`
            <div class="message-actions">
              <button class="msg-action" title="Copy" onClick=${() => onCopy(msg.content)}>copy</button>
            </div>
          ` : null}
        </div>
        <div class=${classNames("content", msg.streaming && "cursor")}>
          ${msg.role === "assistant"
            ? html`<${Markdown} source=${msg.content} />`
            : msg.content}
        </div>
      </div>
    </div>
  `;
}

function Messages({ messages, onSuggest, onCopy }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);
  return html`
    <section class="messages" ref=${ref}>
      ${messages.length === 0
        ? html`<${Welcome} onSuggest=${onSuggest} />`
        : messages.map((m, i) => html`<${Message} key=${i} msg=${m} onCopy=${onCopy} />`)}
    </section>
  `;
}

// ── Composer ──
function Composer({ disabled, busy, onSend, onStop }) {
  const [value, setValue] = useState("");
  const ref = useRef(null);

  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 240) + "px";
  }, []);
  useEffect(resize, [value, resize]);

  const submit = (e) => {
    e?.preventDefault?.();
    const text = value.trim();
    if (!text || disabled) return;
    setValue("");
    onSend(text);
  };
  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return html`
    <footer class="composer">
      <form onSubmit=${submit}>
        <div class="composer-tools">
          <button type="button" class="ctool" title="Attach file (todo)">📎</button>
          <button type="button" class="ctool" title="Voice (todo)">🎙</button>
          <button type="button" class="ctool" title="Slash commands (todo)">/</button>
        </div>
        <textarea ref=${ref} rows="1" placeholder="Message AgentFlow..." value=${value}
          onInput=${(e) => setValue(e.target.value)} onKeyDown=${onKey}></textarea>
        <div class="composer-row">
          <div class="composer-hint">Shift+Enter newline · Enter send · ⌘K palette</div>
          ${busy
            ? html`<button class="stop" type="button" onClick=${onStop}>
                <span class="stop-square"></span> Stop
              </button>`
            : html`<button class="send" type="submit" disabled=${!value.trim()} aria-label="Send">
                <svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 8l12-6-4 14-2-6-6-2z" fill="currentColor"/></svg>
              </button>`}
        </div>
      </form>
    </footer>
  `;
}

// ── Right panel: tabs ──
function RightPanel({ conv, agentName, status }) {
  const [tab, setTab] = useState("trace");
  const events = conv?.trace ?? [];
  const plan = conv?.plan ?? [];
  const files = conv?.files ?? [];
  const sources = conv?.sources ?? [];
  const tools = useMemo(() => events.filter((ev) => ev.type?.startsWith("tool.")), [events]);

  const tabs = [
    { id: "trace", label: "Trace", count: events.length },
    { id: "plan", label: "Plan", count: plan.length },
    { id: "tools", label: "Tools", count: tools.length },
    { id: "files", label: "Files", count: files.length },
    { id: "sources", label: "Sources", count: sources.length }
  ];

  return html`
    <aside class="trace">
      <div class="trace-header">
        <div class="trace-title">
          <span class=${classNames("status-dot", status?.kind)}></span>
          ${agentName ?? "no agent"}
        </div>
        <div class="trace-sub">${status?.label ?? "idle"}</div>
        <div class="trace-tabs">
          ${tabs.map((t) => html`
            <button key=${t.id} class=${classNames("trace-tab", tab === t.id && "active")} onClick=${() => setTab(t.id)}>
              ${t.label}<span class="trace-tab-count">${t.count}</span>
            </button>
          `)}
        </div>
      </div>
      <div class="trace-body">
        ${tab === "trace" ? html`<${TraceList} events=${events} />` : null}
        ${tab === "plan" ? html`<${PlanList} plan=${plan} />` : null}
        ${tab === "tools" ? html`<${ToolList} events=${tools} />` : null}
        ${tab === "files" ? html`<${FileList} files=${files} />` : null}
        ${tab === "sources" ? html`<${SourceList} sources=${sources} />` : null}
      </div>
    </aside>
  `;
}

function TraceList({ events }) {
  if (events.length === 0) return html`<div class="empty">awaiting first run…</div>`;
  return html`
    <ol class="trace-list">
      ${events.map((ev, i) => html`
        <li key=${i} class=${classNames("trace-event", ev.type?.replace(/\./g, "-"))}>
          <div class="te-row">
            <span class="te-type">${ev.type}</span>
            <span class="te-time">${formatTime(ev.timestamp)}</span>
          </div>
          ${ev.data ? html`<div class="te-data">${stringify(ev.data)}</div>` : null}
        </li>
      `)}
    </ol>
  `;
}

function PlanList({ plan }) {
  if (plan.length === 0) return html`<div class="empty">no plan yet — agent will populate this when it generates one</div>`;
  return html`
    <ol class="plan-list">
      ${plan.map((step, i) => html`
        <li key=${i} class=${classNames("plan-step", step.state)}>
          <div class="plan-step-num">${i + 1}</div>
          <div class="plan-step-body">
            <div class="plan-step-title">${step.title}</div>
            ${step.detail ? html`<div class="plan-step-detail">${step.detail}</div>` : null}
          </div>
          <div class=${classNames("plan-step-state", step.state)}>${step.state ?? "todo"}</div>
        </li>
      `)}
    </ol>
  `;
}

function ToolList({ events }) {
  if (events.length === 0) return html`<div class="empty">no tool calls yet</div>`;
  const grouped = [];
  for (const ev of events) {
    const tool = ev.data?.tool ?? "tool";
    grouped.push({ tool, type: ev.type, time: ev.timestamp, data: ev.data });
  }
  return html`
    <ul class="tool-stream">
      ${grouped.map((g, i) => html`
        <li key=${i} class=${classNames("tool-stream-row", g.type?.replace(/\./g, "-"))}>
          <span class="tool-stream-name">${g.tool}</span>
          <span class="tool-stream-type">${g.type}</span>
          <span class="tool-stream-time">${formatTime(g.time)}</span>
        </li>
      `)}
    </ul>
  `;
}

function FileList({ files }) {
  if (files.length === 0) return html`<div class="empty">no files referenced yet</div>`;
  return html`
    <ul class="file-list">
      ${files.map((f, i) => html`
        <li key=${i} class="file-row">
          <span class="file-icon">📄</span>
          <span class="file-name">${f.path}</span>
          <span class="file-meta">${f.size ?? ""}</span>
        </li>
      `)}
    </ul>
  `;
}

function SourceList({ sources }) {
  if (sources.length === 0) return html`<div class="empty">no sources cited yet</div>`;
  return html`
    <ul class="source-list">
      ${sources.map((s, i) => html`
        <li key=${i} class="source-row">
          <a href=${s.url} target="_blank" rel="noopener">${s.title || s.url}</a>
          ${s.snippet ? html`<div class="source-snippet">${s.snippet}</div>` : null}
        </li>
      `)}
    </ul>
  `;
}

// ── Topbar ──
function Topbar({ conv, agents, activeAgent, onPickAgent, busy, onSettings, onTheme, onCommand, theme }) {
  return html`
    <header class="topbar">
      <div class="topbar-left">
        <div class="topbar-title">${conv?.title ?? "New chat"}</div>
        ${conv ? html`<div class="topbar-sub">${conv.messages.length} msgs</div>` : null}
      </div>
      <div class="topbar-right">
        <select class="model-select" value=${activeAgent ?? ""} onChange=${(e) => onPickAgent(e.target.value)}>
          <option value="" disabled>${agents.length ? "pick agent" : "no agents"}</option>
          ${agents.map((a) => html`<option key=${a.name} value=${a.name}>${a.name}${a.model ? ` · ${a.model}` : ""}</option>`)}
        </select>
        ${busy ? html`<span class="busy-pill"><span class="spinner"></span> running</span>` : null}
        <button class="icon-btn" title="Command palette (⌘K)" onClick=${onCommand}>⌘K</button>
        <button class="icon-btn" title="Toggle theme" onClick=${onTheme}>${theme === "dark" ? "☾" : "☀"}</button>
        <button class="icon-btn" title="Settings" onClick=${onSettings}>⚙</button>
      </div>
    </header>
  `;
}

// ── Status bar (bottom of main) ──
function StatusBar({ status, tokens }) {
  return html`
    <div class="statusbar">
      <span class=${classNames("status-dot", status?.kind)}></span>
      <span class="statusbar-label">${status?.label ?? "idle"}</span>
      <span class="statusbar-spacer"></span>
      ${tokens?.delta ? html`<span class="statusbar-tag">${tokens.delta} tokens streamed</span>` : null}
      ${tokens?.tools ? html`<span class="statusbar-tag">${tokens.tools} tool calls</span>` : null}
    </div>
  `;
}

// ── Toasts ──
function Toasts({ items, onDismiss }) {
  return html`
    <div class="toasts">
      ${items.map((t) => html`
        <div key=${t.id} class=${classNames("toast", t.kind)} onClick=${() => onDismiss(t.id)}>
          <span class="toast-mark"></span>
          <div class="toast-body">
            <div class="toast-title">${t.title}</div>
            ${t.body ? html`<div class="toast-sub">${t.body}</div>` : null}
          </div>
        </div>
      `)}
    </div>
  `;
}

// ── Settings modal ──
function SettingsModal({ open, settings, onClose, onSave }) {
  const [draft, setDraft] = useState(settings);
  useEffect(() => setDraft(settings), [settings, open]);
  if (!open) return null;
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  return html`
    <div class="modal-backdrop" onClick=${onClose}>
      <div class="modal" onClick=${(e) => e.stopPropagation()}>
        <div class="modal-head">
          <div class="modal-title">Settings</div>
          <button class="icon-btn" onClick=${onClose}>×</button>
        </div>
        <div class="modal-body">
          <label class="field">
            <span>Default model kind</span>
            <select value=${draft.modelKind} onChange=${(e) => set({ modelKind: e.target.value })}>
              ${MODEL_KINDS.map((k) => html`<option key=${k} value=${k}>${k}</option>`)}
            </select>
          </label>
          <label class="field">
            <span>Model name</span>
            <input value=${draft.modelName} onChange=${(e) => set({ modelName: e.target.value })} placeholder="claude-opus-4-7" />
          </label>
          <label class="field">
            <span>Endpoint</span>
            <input value=${draft.endpoint} onChange=${(e) => set({ endpoint: e.target.value })} placeholder="https://api.anthropic.com/v1/messages" />
          </label>
          <label class="field">
            <span>API key</span>
            <input type="password" value=${draft.apiKey} onChange=${(e) => set({ apiKey: e.target.value })} placeholder="sk-…" />
          </label>
          <div class="field-row">
            <span>Theme</span>
            <div class="seg">
              <button class=${draft.theme === "dark" ? "on" : ""} onClick=${() => set({ theme: "dark" })}>Dark</button>
              <button class=${draft.theme === "light" ? "on" : ""} onClick=${() => set({ theme: "light" })}>Light</button>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn ghost" onClick=${onClose}>Cancel</button>
          <button class="btn primary" onClick=${() => onSave(draft)}>Save</button>
        </div>
      </div>
    </div>
  `;
}

// ── Command palette ──
function CommandPalette({ open, items, onClose, onPick }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef(null);
  useEffect(() => {
    if (open) {
      setQ("");
      setIdx(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);
  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return items.filter((it) => it.label.toLowerCase().includes(s) || (it.hint ?? "").toLowerCase().includes(s)).slice(0, 8);
  }, [items, q]);
  if (!open) return null;
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); const sel = filtered[idx]; if (sel) onPick(sel); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };
  return html`
    <div class="modal-backdrop" onClick=${onClose}>
      <div class="palette" onClick=${(e) => e.stopPropagation()}>
        <input ref=${inputRef} class="palette-input" placeholder="Type a command or search…" value=${q}
          onInput=${(e) => { setQ(e.target.value); setIdx(0); }} onKeyDown=${onKey} />
        <ul class="palette-list">
          ${filtered.length === 0
            ? html`<li class="palette-empty">no matches</li>`
            : filtered.map((it, i) => html`
                <li key=${it.id} class=${classNames("palette-item", i === idx && "active")}
                  onMouseEnter=${() => setIdx(i)} onClick=${() => onPick(it)}>
                  <span class="palette-icon">${it.icon ?? "›"}</span>
                  <span class="palette-label">${it.label}</span>
                  ${it.hint ? html`<span class="palette-hint">${it.hint}</span>` : null}
                </li>
              `)}
        </ul>
        <div class="palette-foot">↑↓ navigate · ⏎ select · esc close</div>
      </div>
    </div>
  `;
}

// ── App root ──
function App() {
  const [agents, setAgents] = useState([]);
  const [conversations, setConversations] = useState(() => loadJSON(STORAGE_KEY, []));
  const [activeId, setActiveId] = useState(() => loadJSON(STORAGE_KEY, [])[0]?.id ?? null);
  const [activeAgent, setActiveAgent] = useState(null);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState(() => loadJSON(SETTINGS_KEY, DEFAULT_SETTINGS));
  const [showSettings, setShowSettings] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [status, setStatus] = useState({ kind: "idle", label: "idle" });
  const abortRef = useRef(null);

  useEffect(() => saveJSON(STORAGE_KEY, conversations), [conversations]);
  useEffect(() => saveJSON(SETTINGS_KEY, settings), [settings]);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    fetch("/api/agents")
      .then((r) => r.json())
      .then((body) => {
        const list = body.agents ?? [];
        setAgents(list);
        if (!activeAgent && list[0]) setActiveAgent(list[0].name);
      })
      .catch(() => pushToast({ kind: "error", title: "Failed to load agents", body: "Is the runtime up?" }));
  }, []);

  // ⌘K / ⌘N hotkeys
  useEffect(() => {
    const onKey = (e) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === "k") { e.preventDefault(); setShowPalette(true); }
      else if (meta && e.key.toLowerCase() === "n") { e.preventDefault(); handleNew(); }
      else if (e.key === "Escape") { setShowPalette(false); setShowSettings(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const active = useMemo(() => conversations.find((c) => c.id === activeId) ?? null, [conversations, activeId]);

  const ensureActive = useCallback(() => {
    if (active) return active;
    const fresh = newConversation(activeAgent);
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    return fresh;
  }, [active, activeAgent]);

  const updateActive = useCallback((id, updater) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, ...updater(c) } : c)));
  }, []);

  const handleNew = useCallback(() => {
    const fresh = newConversation(activeAgent);
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
  }, [activeAgent]);

  const handleDelete = useCallback((id) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    setActiveId((cur) => (cur === id ? null : cur));
    pushToast({ kind: "info", title: "Conversation deleted" });
  }, []);

  const pushToast = useCallback((toast) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, ...toast }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  const dismissToast = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    pushToast({ kind: "warn", title: "Run aborted" });
  }, [pushToast]);

  const handleCopy = useCallback((text) => {
    navigator.clipboard?.writeText(text);
    pushToast({ kind: "info", title: "Copied to clipboard" });
  }, [pushToast]);

  const handleSend = useCallback(async (text) => {
    const conv = ensureActive();
    const agentName = conv.agent ?? activeAgent;
    if (!agentName) {
      pushToast({ kind: "error", title: "Pick an agent first" });
      return;
    }

    const userMsg = { role: "user", content: text };
    const assistantMsg = { role: "assistant", content: "", streaming: true };

    updateActive(conv.id, (c) => ({
      agent: agentName,
      title: c.messages.length === 0 ? text.slice(0, 48) : c.title,
      messages: [...c.messages, userMsg, assistantMsg]
    }));

    setBusy(true);
    setStatus({ kind: "thinking", label: "thinking…" });
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(`/agents/${encodeURIComponent(agentName)}/events`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "text/event-stream" },
        body: JSON.stringify({ input: text, threadId: conv.id }),
        signal: controller.signal
      });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalOutput = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const event = parseSseFrame(frame);
          if (!event) continue;
          applyEvent(conv.id, event, updateActive);
          if (event.type === "model.delta") setStatus({ kind: "streaming", label: "streaming response…" });
          else if (event.type === "tool.started") setStatus({ kind: "tool", label: `running ${event.data?.tool ?? "tool"}…` });
          else if (event.type === "tool.completed") setStatus({ kind: "tool", label: "tool completed" });
          else if (event.type === "tool.blocked") setStatus({ kind: "error", label: "tool blocked by policy" });
          else if (event.type === "run.completed") finalOutput = event.data?.output ?? "";
        }
      }

      updateActive(conv.id, (c) => {
        const messages = [...c.messages];
        for (let i = messages.length - 1; i >= 0; i--) {
          if (messages[i].role === "assistant" && messages[i].streaming) {
            const txt = messages[i].content || finalOutput || "";
            messages[i] = { role: "assistant", content: txt };
            break;
          }
        }
        return { messages };
      });
      setStatus({ kind: "ok", label: "done" });
    } catch (error) {
      const aborted = error?.name === "AbortError";
      updateActive(conv.id, (c) => {
        const messages = [...c.messages];
        for (let i = messages.length - 1; i >= 0; i--) {
          if (messages[i].role === "assistant" && messages[i].streaming) {
            messages[i] = {
              role: "assistant",
              content: aborted ? "(aborted)" : `⚠ ${error?.message ?? String(error)}`,
              error: !aborted
            };
            break;
          }
        }
        return { messages };
      });
      setStatus({ kind: aborted ? "idle" : "error", label: aborted ? "aborted" : "error" });
      if (!aborted) pushToast({ kind: "error", title: "Run failed", body: error?.message ?? "" });
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }, [activeAgent, ensureActive, pushToast, updateActive]);

  const tokens = useMemo(() => {
    if (!active) return null;
    const events = active.trace ?? [];
    return {
      delta: events.filter((e) => e.type === "model.delta").length,
      tools: events.filter((e) => e.type === "tool.started").length
    };
  }, [active]);

  const paletteItems = useMemo(() => {
    const items = [
      { id: "new", label: "New chat", hint: "⌘N", icon: "✦", action: () => handleNew() },
      { id: "settings", label: "Open settings", icon: "⚙", action: () => setShowSettings(true) },
      { id: "theme", label: `Switch to ${settings.theme === "dark" ? "light" : "dark"} theme`, icon: "☼", action: () => setSettings((s) => ({ ...s, theme: s.theme === "dark" ? "light" : "dark" })) }
    ];
    for (const a of agents) items.push({ id: `agent:${a.name}`, label: `Use agent ${a.name}`, hint: a.model ?? "", icon: "◆", action: () => setActiveAgent(a.name) });
    for (const c of conversations.slice(0, 8)) items.push({ id: `conv:${c.id}`, label: c.title || "Untitled", hint: "open", icon: "›", action: () => setActiveId(c.id) });
    return items;
  }, [agents, conversations, handleNew, settings.theme]);

  const onCommand = () => setShowPalette(true);
  const onPickPalette = (item) => { setShowPalette(false); item.action?.(); };

  return html`
    <div class="app">
      <${Sidebar}
        agents=${agents}
        conversations=${conversations}
        activeId=${activeId}
        activeAgent=${activeAgent}
        onPick=${setActiveId}
        onPickAgent=${setActiveAgent}
        onNew=${handleNew}
        onDelete=${handleDelete}
        onCommand=${onCommand}
      />
      <main class="main">
        <${Topbar}
          conv=${active}
          agents=${agents}
          activeAgent=${activeAgent}
          onPickAgent=${setActiveAgent}
          busy=${busy}
          onSettings=${() => setShowSettings(true)}
          onTheme=${() => setSettings((s) => ({ ...s, theme: s.theme === "dark" ? "light" : "dark" }))}
          onCommand=${onCommand}
          theme=${settings.theme}
        />
        <${Messages} messages=${active?.messages ?? []} onSuggest=${handleSend} onCopy=${handleCopy} />
        <${StatusBar} status=${status} tokens=${tokens} />
        <${Composer} disabled=${busy} busy=${busy} onSend=${handleSend} onStop=${handleStop} />
      </main>
      <${RightPanel} conv=${active} agentName=${active?.agent ?? activeAgent} status=${status} />

      <${Toasts} items=${toasts} onDismiss=${dismissToast} />
      <${SettingsModal}
        open=${showSettings}
        settings=${settings}
        onClose=${() => setShowSettings(false)}
        onSave=${(s) => { setSettings(s); setShowSettings(false); pushToast({ kind: "info", title: "Settings saved" }); }}
      />
      <${CommandPalette}
        open=${showPalette}
        items=${paletteItems}
        onClose=${() => setShowPalette(false)}
        onPick=${onPickPalette}
      />
    </div>
  `;
}

function applyEvent(convId, event, updateActive) {
  updateActive(convId, (c) => {
    const next = { trace: [...c.trace, event] };
    if (event.type === "model.delta" && typeof event.data?.delta === "string") {
      const messages = [...c.messages];
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === "assistant" && messages[i].streaming) {
          messages[i] = { ...messages[i], content: (messages[i].content ?? "") + event.data.delta };
          break;
        }
      }
      next.messages = messages;
    } else if (event.type === "tool.started") {
      next.messages = [
        ...c.messages,
        {
          role: "tool",
          content: stringify(event.data?.input ?? ""),
          tool: event.data?.tool ?? "tool",
          state: "running"
        }
      ];
    } else if (event.type === "tool.completed" || event.type === "tool.blocked") {
      const messages = [...c.messages];
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === "tool" && messages[i].state === "running") {
          messages[i] = {
            ...messages[i],
            state: event.type === "tool.completed" ? "ok" : "blocked",
            output: stringify(event.data?.output ?? event.data?.reason ?? "")
          };
          break;
        }
      }
      next.messages = messages;
    }
    return next;
  });
}

function parseSseFrame(frame) {
  const lines = frame.split("\n");
  let type = "message";
  let data = "";
  for (const line of lines) {
    if (line.startsWith("event:")) type = line.slice(6).trim();
    else if (line.startsWith("data:")) data += line.slice(5).trim();
  }
  if (!data) return null;
  try {
    const parsed = JSON.parse(data);
    return { type, ...parsed };
  } catch {
    return { type, data };
  }
}

const root = createRoot(document.getElementById("root"));
root.render(html`<${App} />`);
