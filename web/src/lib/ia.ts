export type SectionId =
  | "home"
  | "docs"
  | "decks"
  | "boards"
  | "inbox"
  | "runs"
  | "assets"
  | "automations"
  | "connectors"
  | "admin";

export interface SectionDef {
  id: SectionId;
  label: string;
  href: string;
  icon: string;
  group: "work" | "ops" | "system";
}

export const SECTIONS: SectionDef[] = [
  { id: "home",        label: "Home",        href: "/home",        icon: "◇", group: "work"   },
  { id: "docs",        label: "Docs",        href: "/docs",        icon: "📄", group: "work"   },
  { id: "decks",       label: "Decks",       href: "/decks",       icon: "▥", group: "work"   },
  { id: "boards",      label: "Boards",      href: "/boards",      icon: "▦", group: "work"   },
  { id: "inbox",       label: "Inbox",       href: "/inbox",       icon: "✉", group: "work"   },
  { id: "runs",        label: "Runs",        href: "/runs",        icon: "▶", group: "ops"    },
  { id: "assets",      label: "Assets",      href: "/assets",      icon: "▣", group: "ops"    },
  { id: "automations", label: "Automations", href: "/automations", icon: "⚙", group: "ops"    },
  { id: "connectors",  label: "Connectors",  href: "/connectors",  icon: "⌁", group: "system" },
  { id: "admin",       label: "Admin",       href: "/admin",       icon: "♚", group: "system" }
];

export const INSPECTOR_TABS = [
  "Details",
  "History",
  "Sources",
  "Permissions",
  "Comments",
  "Actions",
  "Audit"
] as const;
export type InspectorTab = (typeof INSPECTOR_TABS)[number];
