import { useDatasetStore } from "../../store/dataset-store.ts";
import { useTrainingStore } from "../../store/training-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import type { TabId } from "../../store/ui-store.ts";
import { Check } from "lucide-react";

interface Step {
  label: string;
  completed: boolean;
  tabs: TabId[];
}

export function PipelineProgress() {
  const rawDataset = useDatasetStore((s) => s.rawDataset);
  const currentResult = useTrainingStore((s) => s.currentResult);
  const activeTab = useUIStore((s) => s.activeTab);
  const setActiveTab = useUIStore((s) => s.setActiveTab);

  const steps: Step[] = [
    { label: "Data", completed: rawDataset !== null, tabs: ["data", "explore"] },
    { label: "Train", completed: currentResult !== null, tabs: ["train", "viz", "playground"] },
    { label: "Evaluate", completed: currentResult !== null, tabs: ["results"] },
    { label: "Explain", completed: currentResult !== null, tabs: ["explain", "bias", "history"] },
  ];

  const activeStepIndex = steps.findIndex((s) => s.tabs.includes(activeTab));

  return (
    <div className="hidden sm:flex items-center gap-1">
      {steps.map((step, i) => {
        const isActive = i === activeStepIndex;
        const isCompleted = step.completed;

        return (
          <div key={step.label} className="flex items-center">
            {i > 0 && (
              <div
                className={`w-4 h-[2px] mx-0.5 rounded-full transition-colors ${
                  steps[i - 1].completed && isCompleted ? "bg-success" : "bg-void-700"
                }`}
              />
            )}
            <button
              onClick={() => setActiveTab(step.tabs[0])}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-all cursor-pointer ${
                isActive
                  ? "text-violet-400"
                  : isCompleted
                    ? "text-success hover:text-success/80"
                    : "text-text-dim hover:text-text-muted"
              }`}
              title={`Go to ${step.label}`}
            >
              <div
                className={`w-2 h-2 rounded-full flex items-center justify-center transition-all ${
                  isCompleted
                    ? "bg-success"
                    : isActive
                      ? "bg-violet-500 ring-2 ring-violet-500/30"
                      : "bg-void-700"
                }`}
              >
                {isCompleted && <Check size={6} className="text-void-950" strokeWidth={4} />}
              </div>
              <span className="text-[10px] font-medium hidden md:inline">{step.label}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
