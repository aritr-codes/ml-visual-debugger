import { useState } from "react";
import { ShapPanel } from "./ShapPanel.tsx";
import { LimePanel } from "./LimePanel.tsx";
import { CounterfactualPanel } from "./CounterfactualPanel.tsx";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";

type ExplainTab = "shap" | "lime" | "counterfactual";

const TABS: { id: ExplainTab; label: string }[] = [
  { id: "shap", label: "SHAP" },
  { id: "lime", label: "LIME" },
  { id: "counterfactual", label: "Counterfactual" },
];

export function ExplainPanel() {
  const [activeTab, setActiveTab] = useState<ExplainTab>("shap");

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <NarrativeBanner tab="explain" />
      {/* Segmented control */}
      <div className="inline-flex bg-void-800 rounded-lg p-0.5">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
              activeTab === tab.id
                ? "bg-violet-600 text-white shadow-sm"
                : "text-text-muted hover:text-text-secondary"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div>
        {activeTab === "shap" && <ShapPanel />}
        {activeTab === "lime" && <LimePanel />}
        {activeTab === "counterfactual" && <CounterfactualPanel />}
      </div>
    </div>
  );
}
