import type { ReactNode } from "react";
import { LeftRail } from "@/components/LeftRail";
import { TopBar } from "@/components/TopBar";
import { Inspector, InspectorProvider } from "@/components/Inspector";
import { PaletteProvider } from "@/components/CommandPalette";
import { AiAssistProvider } from "@/components/AiAssist";

export default function ShellLayout({ children }: { children: ReactNode }) {
  return (
    <InspectorProvider>
      <AiAssistProvider>
      <PaletteProvider>
        <div className="shell">
          <LeftRail />
          <div className="shell-main">
            <TopBar />
            <main className="canvas">{children}</main>
          </div>
          <Inspector />
        </div>
      </PaletteProvider>
      </AiAssistProvider>
    </InspectorProvider>
  );
}
