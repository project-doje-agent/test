"use client";

import type { AgentEvent, RunOptions } from "./api";
import { runAgent as runRemote } from "./api";

/** Local echo runner — streams a fake response token-by-token. */
async function runMock(opts: RunOptions): Promise<{ output: string; runId?: string }> {
  const out = synthesize(opts.input);
  const runId = `mock_${Math.random().toString(36).slice(2, 8)}`;
  opts.onEvent?.({ type: "run.started", runId, timestamp: new Date().toISOString() });
  let acc = "";
  for (const tok of out.split(/(\s+)/)) {
    if (opts.signal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
    await wait(18);
    acc += tok;
    opts.onDelta?.(tok);
    opts.onEvent?.({ type: "model.delta", runId, data: { delta: tok }, timestamp: new Date().toISOString() });
  }
  opts.onEvent?.({ type: "run.completed", runId, data: { output: acc }, timestamp: new Date().toISOString() });
  return { output: acc, runId };
}

function wait(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

function synthesize(input: string): string {
  const trimmed = input.trim();
  if (/summari[sz]e/i.test(trimmed)) {
    return [
      "TL;DR:",
      "- Key idea distilled from the source.",
      "- Supporting point #1 with a concrete detail.",
      "- Supporting point #2 with implications.",
      "- Open question worth flagging.",
      "- Suggested next action."
    ].join("\n");
  }
  if (/slide/i.test(trimmed)) {
    return [
      "Next slide title",
      "",
      "- Bullet one — the headline takeaway",
      "- Bullet two — the supporting evidence",
      "- Bullet three — the call to action"
    ].join("\n");
  }
  if (/inbox|email/i.test(trimmed)) {
    return [
      "TL;DR: This message asks for status and next steps.",
      "",
      "Key points:",
      "- Sender wants an update on current progress.",
      "- A specific deadline or commitment is implied.",
      "",
      "Suggested next actions:",
      "1. Confirm scope back to sender.",
      "2. Pull latest data from the relevant system.",
      "3. Send a structured reply within 24h."
    ].join("\n");
  }
  return `Draft response to: "${trimmed.slice(0, 120)}"\n\nThis is a local mock-runner output. Connect a real model in /connectors to stream actual completions.`;
}

export interface AgentChoice {
  /** Stable id used as <option value>. */
  id: string;
  /** Human label rendered in the dropdown. */
  label: string;
  /** Where this choice runs. */
  source: "backend" | "mock" | "connector";
  /** For backend agents, the agent name to call. */
  backendName?: string;
}

export async function runChoice(choice: AgentChoice, opts: RunOptions): Promise<{ output: string; runId?: string }> {
  if (choice.source === "backend" && choice.backendName) {
    return runRemote({ ...opts, agentName: choice.backendName });
  }
  return runMock(opts);
}
