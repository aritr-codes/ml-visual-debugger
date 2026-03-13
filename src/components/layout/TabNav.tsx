import { useUIStore } from "../../store/ui-store.ts";
import type { TabId } from "../../store/ui-store.ts";

const TABS: { id: TabId; label: string; shortcut: string }[] = [
  { id: "data", label: "Data Upload", shortcut: "1" },
  { id: "explore", label: "Explore", shortcut: "2" },
  { id: "train", label: "Train", shortcut: "3" },
  { id: "viz", label: "Visualization", shortcut: "4" },
  { id: "playground", label: "Playground", shortcut: "5" },
  { id: "results", label: "Results", shortcut: "6" },
  { id: "explain", label: "Explain", shortcut: "7" },
  { id: "bias", label: "Bias", shortcut: "8" },
  { id: "history", label: "History", shortcut: "9" },
];

export function TabNav() {
  const activeTab = useUIStore((s) => s.activeTab);
  const setActiveTab = useUIStore((s) => s.setActiveTab);

  return (
    <nav className="bg-white border-b border-gray-200 px-2 sm:px-6 overflow-x-auto">
      <div className="flex gap-0.5 sm:gap-1 min-w-max">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            title={`${tab.label} (${tab.shortcut})`}
            className={`px-2 sm:px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? "border-[#183D4E] text-[#183D4E]"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
