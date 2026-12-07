import { useState } from "react";
import { KairoChatDock } from "./components/kairo/KairoChatDock";
import type { PolicyMode } from "./types/kairo";

export default function App() {
  const [policyMode, setPolicyMode] = useState<PolicyMode>("auto");

  const cyclePolicy = () => {
    setPolicyMode((p) => (p === "auto" ? "eco" : p === "eco" ? "high_assurance" : "auto"));
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-end bg-[#0f0f0f] p-6">
      <KairoChatDock
        policyMode={policyMode}
        onCyclePolicy={cyclePolicy}
        isRunning={false}
        stageText="Routing..."
        onAbort={() => undefined}
        onSubmit={() => undefined}
      />
    </div>
  );
}
