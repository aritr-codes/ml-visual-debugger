import { useRef } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import type { ExperimentConfig } from "../../engine/types.ts";

/**
 * Export/Import experiment configuration as JSON.
 * Placed in the header or settings area.
 */
export function ExperimentExport() {
  const fileRef = useRef<HTMLInputElement>(null);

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
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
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
      } catch {
        alert("Invalid experiment config file.");
      }
    };
    reader.readAsText(file);

    // Reset file input
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="flex items-center gap-1">
      <button
        onClick={handleExport}
        className="text-xs px-2 py-1 bg-white/20 text-white rounded hover:bg-white/30 transition-colors"
        title="Export experiment config"
      >
        Export
      </button>
      <label
        className="text-xs px-2 py-1 bg-white/20 text-white rounded hover:bg-white/30 transition-colors cursor-pointer"
        title="Import experiment config"
      >
        Import
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          onChange={handleImport}
          className="hidden"
        />
      </label>
    </div>
  );
}
