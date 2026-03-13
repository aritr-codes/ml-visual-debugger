import {
  Upload,
  BarChart3,
  Cpu,
  Play,
  BrainCircuit,
  Trophy,
  Lightbulb,
  Scale,
  History,
  GraduationCap,
  Download,
  FolderUp,
} from "lucide-react";
import { useUIStore } from "../../store/ui-store.ts";
import type { TabId } from "../../store/ui-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useTrainingStore } from "../../store/training-store.ts";
import type { ElementType } from "react";

const NAV_ITEMS: { id: TabId; icon: ElementType; label: string; shortcut: string }[] = [
  { id: "data", icon: Upload, label: "Data Upload", shortcut: "1" },
  { id: "explore", icon: BarChart3, label: "Explore", shortcut: "2" },
  { id: "train", icon: Cpu, label: "Train", shortcut: "3" },
  { id: "viz", icon: Play, label: "Visualization", shortcut: "4" },
  { id: "playground", icon: BrainCircuit, label: "Playground", shortcut: "5" },
  { id: "results", icon: Trophy, label: "Results", shortcut: "6" },
  { id: "explain", icon: Lightbulb, label: "Explain", shortcut: "7" },
  { id: "bias", icon: Scale, label: "Bias", shortcut: "8" },
  { id: "history", icon: History, label: "History", shortcut: "9" },
];

interface SidebarProps {
  onExport: () => void;
  onImportClick: () => void;
}

export function Sidebar({ onExport, onImportClick }: SidebarProps) {
  const activeTab = useUIStore((s) => s.activeTab);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const tutorialMode = useUIStore((s) => s.tutorialMode);
  const setTutorialMode = useUIStore((s) => s.setTutorialMode);

  const rawDataset = useDatasetStore((s) => s.rawDataset);
  const isTraining = useTrainingStore((s) => s.isTraining);
  const currentResult = useTrainingStore((s) => s.currentResult);
  const runHistory = useTrainingStore((s) => s.runHistory);

  const getBadge = (tabId: TabId): { type: "dot" | "pulse" | "count"; value?: number } | null => {
    switch (tabId) {
      case "data":
      case "explore":
        return rawDataset ? { type: "dot" } : null;
      case "train":
        if (isTraining) return { type: "pulse" };
        return currentResult ? { type: "dot" } : null;
      case "viz":
      case "results":
      case "explain":
      case "bias":
        return currentResult ? { type: "dot" } : null;
      case "history":
        return runHistory.length > 0 ? { type: "count", value: runHistory.length } : null;
      default:
        return null;
    }
  };

  return (
    <aside className="w-14 bg-void-900 border-r border-border-subtle flex flex-col items-center py-3 gap-1 flex-shrink-0">
      {/* Logo */}
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-400 to-violet-600 flex items-center justify-center text-[10px] font-extrabold text-white mb-3 flex-shrink-0">
        ML
      </div>

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-0.5 w-full px-2">
        {NAV_ITEMS.map(({ id, icon: Icon, label, shortcut }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            title={`${label} (${shortcut})`}
            className={`relative w-10 h-10 rounded-lg flex items-center justify-center transition-all duration-150 cursor-pointer ${
              activeTab === id
                ? "bg-violet-400/10 text-violet-400"
                : "text-text-muted hover:bg-void-800 hover:text-text-secondary"
            }`}
          >
            {activeTab === id && (
              <div className="absolute left-[-8px] w-[3px] h-5 bg-violet-400 rounded-r" />
            )}
            <Icon size={18} />
            {(() => {
              const badge = getBadge(id as TabId);
              if (!badge) return null;
              if (badge.type === "dot") {
                return <div className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-success" />;
              }
              if (badge.type === "pulse") {
                return <div className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-warning animate-pulse" />;
              }
              if (badge.type === "count" && badge.value) {
                return (
                  <div className="absolute -top-1 -right-1 min-w-[14px] h-[14px] rounded-full bg-violet-500 text-[8px] text-white font-bold flex items-center justify-center">
                    {badge.value}
                  </div>
                );
              }
              return null;
            })()}
          </button>
        ))}
      </nav>

      {/* Bottom actions */}
      <div className="flex flex-col gap-0.5 w-full px-2 mt-auto">
        <button
          onClick={() => setTutorialMode(!tutorialMode)}
          title={`Learn Mode ${tutorialMode ? "ON" : "OFF"} (?)`}
          className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all duration-150 cursor-pointer ${
            tutorialMode
              ? "bg-violet-400/10 text-violet-400"
              : "text-text-muted hover:bg-void-800 hover:text-text-secondary"
          }`}
        >
          <GraduationCap size={18} />
        </button>
        <button
          onClick={onExport}
          title="Export experiment config"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-text-muted hover:bg-void-800 hover:text-text-secondary transition-all duration-150 cursor-pointer"
        >
          <Download size={18} />
        </button>
        <button
          onClick={onImportClick}
          title="Import experiment config"
          className="w-10 h-10 rounded-lg flex items-center justify-center text-text-muted hover:bg-void-800 hover:text-text-secondary transition-all duration-150 cursor-pointer"
        >
          <FolderUp size={18} />
        </button>
      </div>
    </aside>
  );
}
