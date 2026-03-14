import { useState, useEffect } from "react";
import { AppShell } from "./components/layout/AppShell.tsx";
import { DataUpload } from "./components/data/DataUpload.tsx";
import { DataExplorer } from "./components/data/DataExplorer.tsx";
import { TrainControls } from "./components/train/TrainControls.tsx";
import { TrainingPlayback } from "./components/viz/TrainingPlayback.tsx";
import { PlaygroundMode } from "./components/train/PlaygroundMode.tsx";
import { ExplainPanel } from "./components/explain/ExplainPanel.tsx";
import { ModelResults } from "./components/results/ModelResults.tsx";
import { BiasPanel } from "./components/bias/BiasPanel.tsx";
import { RunComparison } from "./components/results/RunComparison.tsx";
import { useUIStore } from "./store/ui-store.ts";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts.ts";
import { loadSession, deserializeHistoryEntry } from "./engine/persistence.ts";
import { useDatasetStore } from "./store/dataset-store.ts";
import { useTrainingStore } from "./store/training-store.ts";
import "./store/auto-save.ts"; // activate auto-save subscriptions

const TAB_ORDER = ["data", "explore", "train", "viz", "playground", "results", "explain", "bias", "history"];

function App() {
  const activeTab = useUIStore((s) => s.activeTab);


  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    loadSession().then((session) => {
      if (session) {
        // Hydrate dataset store
        if (session.dataset) {
          const ds = useDatasetStore.getState();
          ds.setRawDataset(session.dataset.rawDataset, session.dataset.fileName);
          if (session.dataset.targetColumn) {
            ds.setTargetColumn(session.dataset.targetColumn);
          }
          ds.setTaskType(session.dataset.taskType);
          ds.setSelectedFeatures(session.dataset.selectedFeatures);
          ds.setTestSize(session.dataset.testSize);
          ds.setScaleFeatures(session.dataset.scaleFeatures);
        }

        // Hydrate training store
        const ts = useTrainingStore.getState();
        ts.setSelectedAlgorithm(session.training.selectedAlgorithm);
        ts.setHyperparams(session.training.hyperparams);
        for (const entry of session.training.runHistory.reverse()) {
          ts.addToHistory(deserializeHistoryEntry(entry));
        }
      }
      setRestoring(false);
    });
  }, []);

  // Keyboard shortcuts — handlers are tab-aware via the playback/playground components
  useKeyboardShortcuts();

  const currentIndex = TAB_ORDER.indexOf(activeTab);
  const [prevIndex, setPrevIndex] = useState(currentIndex);
  let direction = 1;
  if (currentIndex !== prevIndex) {
    direction = currentIndex >= prevIndex ? 1 : -1;
    setPrevIndex(currentIndex);
  }

  const renderTab = () => {
    switch (activeTab) {
      case "data":
        return <DataUpload />;
      case "explore":
        return <DataExplorer />;
      case "train":
        return <TrainControls />;
      case "viz":
        return <TrainingPlayback />;
      case "playground":
        return <PlaygroundMode />;
      case "results":
        return <ModelResults />;
      case "explain":
        return <ExplainPanel />;
      case "bias":
        return <BiasPanel />;
      case "history":
        return <RunComparison />;
    }
  };

  if (restoring) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-64">
          <p className="text-text-dim text-sm animate-pulse">Restoring session...</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div
        key={activeTab}
        className="animate-tab-enter"
        style={{ "--slide-dir": direction } as React.CSSProperties}
      >
        {renderTab()}
      </div>
    </AppShell>
  );
}

export default App;
