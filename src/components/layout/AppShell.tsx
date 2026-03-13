import { useRef, type ReactNode } from "react";
import { Sidebar } from "./Sidebar.tsx";
import { useUIStore } from "../../store/ui-store.ts";
import { ToastContainer } from "../ui/Toast.tsx";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { Badge } from "../ui/Badge.tsx";
import { Menu, X, Keyboard } from "lucide-react";
import { PipelineProgress } from "./PipelineProgress.tsx";
import type { ExperimentConfig } from "../../engine/types.ts";

const TAB_LABELS: Record<string, string> = {
  data: "Data Upload",
  explore: "Explore",
  train: "Train",
  viz: "Visualization",
  playground: "Playground",
  results: "Results",
  explain: "Explain",
  bias: "Bias",
  history: "History",
};

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const activeTab = useUIStore((s) => s.activeTab);
  const sidebarOpen = useUIStore((s) => s.sidebarOpen);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const tutorialMode = useUIStore((s) => s.tutorialMode);
  const addToast = useUIStore((s) => s.addToast);

  const fileRef = useRef<HTMLInputElement>(null);

  // Export/Import handlers (moved from ExperimentExport)
  const selectedAlgorithm = useTrainingStore((s) => s.selectedAlgorithm);
  const hyperparams = useTrainingStore((s) => s.hyperparams);
  const setSelectedAlgorithm = useTrainingStore((s) => s.setSelectedAlgorithm);
  const setHyperparams = useTrainingStore((s) => s.setHyperparams);
  const selectedFeatures = useDatasetStore((s) => s.selectedFeatures);
  const testSize = useDatasetStore((s) => s.testSize);
  const scaleFeatures = useDatasetStore((s) => s.scaleFeatures);
  const setSelectedFeatures = useDatasetStore((s) => s.setSelectedFeatures);
  const setTestSize = useDatasetStore((s) => s.setTestSize);
  const setScaleFeatures = useDatasetStore((s) => s.setScaleFeatures);

  const handleExport = () => {
    const config: ExperimentConfig = {
      algorithm: selectedAlgorithm,
      hyperparams,
      selectedFeatures,
      testSize,
      scaleFeatures,
    };
    const json = JSON.stringify(config, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `experiment_${selectedAlgorithm}_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({ type: "info", message: "Experiment config exported" });
  };

  const handleImportClick = () => {
    fileRef.current?.click();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const config = JSON.parse(ev.target?.result as string) as ExperimentConfig;
        if (config.algorithm) setSelectedAlgorithm(config.algorithm);
        if (config.hyperparams) setHyperparams(config.hyperparams);
        if (config.selectedFeatures) setSelectedFeatures(config.selectedFeatures);
        if (config.testSize != null) setTestSize(config.testSize);
        if (config.scaleFeatures != null) setScaleFeatures(config.scaleFeatures);
        addToast({ type: "success", message: `Config loaded: ${config.algorithm ?? "unknown"}` });
      } catch {
        addToast({ type: "error", message: "Invalid experiment config file" });
      }
    };
    reader.readAsText(file);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="flex h-screen bg-void-950 overflow-hidden">
      {/* Hidden file input for import */}
      <input
        ref={fileRef}
        type="file"
        accept=".json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Desktop sidebar */}
      <div className="hidden md:flex">
        <Sidebar onExport={handleExport} onImportClick={handleImportClick} />
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={toggleSidebar}
          />
          <div className="relative z-10 h-full w-14">
            <Sidebar onExport={handleExport} onImportClick={handleImportClick} />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Top bar */}
        <header className="h-12 border-b border-border-subtle px-4 flex items-center gap-3 flex-shrink-0">
          {/* Mobile hamburger */}
          <button
            onClick={toggleSidebar}
            className="md:hidden text-text-muted hover:text-text-primary transition-colors cursor-pointer"
          >
            {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          <h1 className="text-sm font-semibold text-text-primary">
            {TAB_LABELS[activeTab] ?? activeTab}
          </h1>

          {tutorialMode && (
            <Badge variant="violet">Learn Mode</Badge>
          )}

          <PipelineProgress />

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1 text-text-dim" title="1-9 tabs · Space play/pause · Arrows step · ? learn mode">
              <Keyboard size={12} />
              <span className="text-[10px]">Shortcuts</span>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {children}
        </main>
      </div>

      {/* Toast notifications */}
      <ToastContainer />
    </div>
  );
}
