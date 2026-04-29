"use client";

import { useEffect, useState } from "react";
import { fetchAgents, type AgentSummary } from "./api";

export function useAgents() {
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchAgents()
      .then((list) => { if (!cancelled) { setAgents(list); setError(null); } })
      .catch((e) => { if (!cancelled) setError(e?.message ?? String(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return { agents, loading, error };
}
