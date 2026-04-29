"use client";

export interface AgentSummary {
  name: string;
  description: string | null;
  model: string | null;
}

export async function fetchAgents(): Promise<AgentSummary[]> {
  const res = await fetch("/api/agents", { cache: "no-store" });
  if (!res.ok) throw new Error(`agents: HTTP ${res.status}`);
  const body = await res.json();
  return Array.isArray(body?.agents) ? body.agents : [];
}

export interface AgentEvent {
  type: string;
  runId?: string;
  agentName?: string;
  timestamp?: string;
  data?: any;
}

export interface RunOptions {
  agentName: string;
  input: string;
  threadId?: string;
  signal?: AbortSignal;
  onEvent?: (event: AgentEvent) => void;
  onDelta?: (delta: string) => void;
}

export async function runAgent(opts: RunOptions): Promise<{ output: string; runId?: string }> {
  const res = await fetch(`/agents/${encodeURIComponent(opts.agentName)}/events`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify({ input: opts.input, threadId: opts.threadId }),
    signal: opts.signal
  });
  if (!res.ok || !res.body) throw new Error(`run: HTTP ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let output = "";
  let streamed = "";
  let runId: string | undefined;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const ev = parseSse(frame);
      if (!ev) continue;
      if (ev.runId) runId = ev.runId;
      opts.onEvent?.(ev);
      if (ev.type === "model.delta" && typeof ev.data?.delta === "string") {
        streamed += ev.data.delta;
        opts.onDelta?.(ev.data.delta);
      }
      if (ev.type === "run.completed" && typeof ev.data?.output === "string") {
        output = ev.data.output;
      }
    }
  }
  return { output: output || streamed, runId };
}

function parseSse(frame: string): AgentEvent | null {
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
