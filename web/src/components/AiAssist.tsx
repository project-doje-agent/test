"use client";

import Link from "next/link";
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode
} from "react";
import { useAgents } from "@/lib/useAgents";
import { runChoice, type AgentChoice } from "@/lib/runners";
import { actions, useAppState, type ArtifactKind } from "@/lib/store";

interface AssistRequest {
  artifactId: string;
  artifactTitle: string;
  artifactKind: ArtifactKind;
  defaultPrompt?: string;
  autorun?: boolean;
}

interface AssistCtx {
  open: (req: AssistRequest) => void;
  close: () => void;
}
const Ctx = createContext<AssistCtx>({ open: () => {}, close: () => {} });
export function useAiAssist() { return useContext(Ctx); }

export function AiAssistProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<AssistRequest | null>(null);
  const open = useCallback((r: AssistRequest) => setReq(r), []);
  const close = useCallback(() => setReq(null), []);
  const value = useMemo(() => ({ open, close }), [open, close]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {req && <AiAssistDialog req={req} onClose={close} />}
    </Ctx.Provider>
  );
}

function AiAssistDialog({ req, onClose }: { req: AssistRequest; onClose: () => void }) {
  const { agents, error: agentsError } = useAgents();
  const connectors = useAppState((s) => s.connectors);
  const choices = useMemo<AgentChoice[]>(() => {
    const list: AgentChoice[] = [];
    for (const c of connectors) {
      if (c.kind === "mock" && c.status === "connected") {
        list.push({ id: `mock:${c.id}`, label: `${c.name} · local`, source: "mock" });
      }
    }
    for (const a of agents) {
      list.push({
        id: `backend:${a.name}`,
        label: `${a.name}${a.model ? ` · ${a.model}` : ""}`,
        source: "backend",
        backendName: a.name
      });
    }
    return list;
  }, [agents, connectors]);

  const [choiceId, setChoiceId] = useState<string>("");
  const [prompt, setPrompt] = useState<string>(req.defaultPrompt ?? "");
  const [stream, setStream] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "running" | "completed" | "failed" | "aborted">("idle");
  const abortRef = useRef<AbortController | null>(null);
  const autoTriggered = useRef(false);

  useEffect(() => () => { abortRef.current?.abort(); }, []);
  useEffect(() => { if (!choiceId && choices[0]) setChoiceId(choices[0].id); }, [choices, choiceId]);
  const choice = choices.find((c) => c.id === choiceId);

  const send = useCallback(async () => {
    if (!choice || !prompt.trim()) return;
    setBusy(true);
    setStream("");
    setStatus("running");
    const agentLabel = choice.source === "mock" ? "mock" : (choice.backendName ?? choice.label);
    const localRunId = actions.startRun({ agent: agentLabel, goal: prompt.trim().slice(0, 80), artifactId: req.artifactId });
    setRunId(localRunId);
    const controller = new AbortController();
    abortRef.current = controller;
    let acc = "";
    try {
      const { output } = await runChoice(choice, {
        agentName: choice.backendName ?? "mock",
        input: prompt,
        threadId: req.artifactId,
        signal: controller.signal,
        onDelta: (d) => { acc += d; setStream((s) => s + d); }
      });
      const finalText = (output || acc).trim();
      if (finalText) {
        if (req.artifactKind === "deck") actions.appendDeckSlide(req.artifactId, finalText);
        else actions.appendDocBlock(req.artifactId, finalText);
      }
      actions.finishRun(localRunId, { status: "completed" });
      setStatus("completed");
    } catch (e: any) {
      const aborted = e?.name === "AbortError";
      actions.finishRun(localRunId, { status: aborted ? "completed" : "failed" });
      setStatus(aborted ? "aborted" : "failed");
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }, [choice, prompt, req.artifactId, req.artifactKind]);

  useEffect(() => {
    if (req.autorun && !autoTriggered.current && choice && prompt.trim() && !busy && status === "idle") {
      autoTriggered.current = true;
      void send();
    }
  }, [req.autorun, choice, prompt, busy, status, send]);

  const stop = () => abortRef.current?.abort();

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="ai-dialog" onClick={(e) => e.stopPropagation()}>
        <header className="ai-head">
          <div>
            <div className="ai-eyebrow">AI assist · {req.artifactKind}</div>
            <div className="ai-title">{req.artifactTitle}</div>
          </div>
          <button className="btn ghost" onClick={onClose}>×</button>
        </header>
        <div className="ai-body">
          <label className="ai-field">
            <span>Agent</span>
            {choices.length === 0 ? (
              <em className="muted">No agents and no mock connector. Connect one in /connectors.</em>
            ) : (
              <select value={choiceId} onChange={(e) => setChoiceId(e.target.value)} disabled={busy}>
                {choices.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            )}
            {agentsError && <span className="muted">backend agents unavailable — using local fallback only</span>}
          </label>
          <label className="ai-field">
            <span>Prompt</span>
            <textarea
              rows={4}
              value={prompt}
              placeholder={req.artifactKind === "deck" ? "Draft the next slide about…" : "Continue this doc with…"}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={busy}
            />
          </label>
          {(stream || status !== "idle") && (
            <div className="ai-stream">
              <div className="ai-stream-head">
                <span className={`status-pill ${status}`}>{status}</span>
                {runId && <Link className="ai-stream-link" href={`/runs/${runId}` as any}>open run</Link>}
              </div>
              <pre className="ai-stream-body">{stream || (busy ? "…" : "")}</pre>
            </div>
          )}
        </div>
        <footer className="ai-foot">
          <span className="muted">
            On completion, output is appended as a new {req.artifactKind === "deck" ? "slide" : "block"} and recorded as a Run.
          </span>
          <div className="ai-actions">
            {busy
              ? <button className="btn" onClick={stop}>Stop</button>
              : <button className="btn primary" onClick={send} disabled={!choice || !prompt.trim()}>Run</button>}
          </div>
        </footer>
      </div>
    </div>
  );
}

export function AiAssistButton(props: AssistRequest) {
  const { open } = useAiAssist();
  return (
    <button className="btn primary" onClick={() => open(props)}>✦ AI assist</button>
  );
}
