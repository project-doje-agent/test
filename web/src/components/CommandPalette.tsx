"use client";

import { useRouter } from "next/navigation";
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode
} from "react";
import { SECTIONS } from "@/lib/ia";
import { actions } from "@/lib/store";

interface PaletteCmd {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

interface PaletteCtx { open: () => void; close: () => void }
const Ctx = createContext<PaletteCtx>({ open: () => {}, close: () => {} });
export function usePalette() { return useContext(Ctx); }

export function PaletteProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((v) => !v); }
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo(() => ({ open, close }), [open, close]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {isOpen && <Palette onClose={close} />}
    </Ctx.Provider>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const commands = useMemo<PaletteCmd[]>(() => {
    const navs: PaletteCmd[] = SECTIONS.map((s) => ({
      id: `nav:${s.id}`,
      label: `Go to ${s.label}`,
      hint: s.href,
      run: () => router.push(s.href as any)
    }));
    const creates: PaletteCmd[] = [
      { id: "new:doc", label: "New Doc", hint: "create a document",
        run: () => { const id = actions.createArtifact("doc", "Untitled doc"); router.push(`/docs/${id}` as any); } },
      { id: "new:deck", label: "New Deck", hint: "create a presentation",
        run: () => { const id = actions.createArtifact("deck", "Untitled deck"); router.push(`/decks/${id}` as any); } },
      { id: "new:board", label: "New Board", hint: "create a whiteboard",
        run: () => { const id = actions.createArtifact("board", "Untitled board"); router.push(`/boards/${id}` as any); } }
    ];
    return [...creates, ...navs];
  }, [router]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const items = !s ? commands : commands.filter((c) =>
      c.label.toLowerCase().includes(s) || (c.hint ?? "").toLowerCase().includes(s)
    );
    return items.slice(0, 10);
  }, [q, commands]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const sel = filtered[idx];
      if (sel) { sel.run(); onClose(); }
    } else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="palette-input"
          placeholder="Type a command or search…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setIdx(0); }}
          onKeyDown={onKey}
        />
        <ul className="palette-list">
          {filtered.length === 0 && <li className="palette-empty">no matches</li>}
          {filtered.map((c, i) => (
            <li
              key={c.id}
              className={i === idx ? "palette-item active" : "palette-item"}
              onMouseEnter={() => setIdx(i)}
              onClick={() => { c.run(); onClose(); }}
            >
              <span className="palette-label">{c.label}</span>
              {c.hint && <span className="palette-hint">{c.hint}</span>}
            </li>
          ))}
        </ul>
        <div className="palette-foot">↑↓ navigate · ⏎ run · esc close</div>
      </div>
    </div>
  );
}
