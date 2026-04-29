"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS } from "@/lib/ia";

export function LeftRail() {
  const pathname = usePathname();
  const groups: Record<string, typeof SECTIONS> = { work: [], ops: [], system: [] };
  for (const s of SECTIONS) groups[s.group].push(s);
  return (
    <aside className="rail">
      <div className="rail-brand">
        <span className="rail-brand-mark">◆</span>
        <span className="rail-brand-text">AgentFlow</span>
      </div>
      {(["work", "ops", "system"] as const).map((g) => (
        <div className="rail-group" key={g}>
          <div className="rail-group-label">{g}</div>
          <ul>
            {groups[g].map((s) => {
              const active = pathname === s.href || pathname.startsWith(s.href + "/");
              return (
                <li key={s.id}>
                  <Link href={s.href as any} className={active ? "rail-item active" : "rail-item"}>
                    <span className="rail-icon" aria-hidden>{s.icon}</span>
                    <span>{s.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </aside>
  );
}
