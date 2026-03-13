import { useCallback, useState } from "react";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useTrainingStore } from "../../store/training-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { getTrainer } from "../../engine/trainers/registry.ts";
import { prepareData } from "../../engine/data/preprocessor.ts";
import type { RunHistoryEntry, TrainingSnapshot } from "../../engine/types.ts";
import { LiveTrainingChart } from "./LiveTrainingChart.tsx";
import { AlgorithmPicker } from "./AlgorithmPicker.tsx";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { Checkbox } from "../ui/Checkbox.tsx";
import { Slider } from "../ui/Slider.tsx";
import { ProgressBar } from "../ui/ProgressBar.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Database, Play } from "lucide-react";

export function TrainControls() {
  const {
    rawDataset, targetColumn, taskType, selectedFeatures, testSize, scaleFeatures,
    setPreparedData, setTestSize, setScaleFeatures, setSelectedFeatures,
  } = useDatasetStore();
  const {
    selectedAlgorithm, hyperparams, isTraining, trainingProgress,
    setIsTraining, setTrainingProgress, setCurrentResult, addToHistory,
  } = useTrainingStore();
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const addToast = useUIStore((s) => s.addToast);

  const [liveSnapshots, setLiveSnapshots] = useState<TrainingSnapshot[]>([]);

  const canTrain = rawDataset && targetColumn && selectedFeatures.length > 0 && !isTraining;

  const handleTrain = useCallback(() => {
    if (!rawDataset || !targetColumn) return;

    const trainer = getTrainer(selectedAlgorithm);
    if (!trainer) return;

    setIsTraining(true);
    setTrainingProgress(0);
    setLiveSnapshots([]);

    setTimeout(() => {
      try {
        const prepared = prepareData(rawDataset, {
          targetColumn,
          featureColumns: selectedFeatures,
          testSize,
          scaleFeatures,
          taskType,
        });
        setPreparedData(prepared);

        const result = trainer.trainWithSnapshots(
          prepared.XTrain,
          prepared.yTrain,
          hyperparams as Record<string, number>,
          1,
          (current, total, snapshot) => {
            setTrainingProgress(current / total);
            if (snapshot) {
              setLiveSnapshots((prev) => [...prev, snapshot]);
            }
          }
        );

        setCurrentResult(result);

        const finalMetrics = result.snapshots.length > 0
          ? result.snapshots[result.snapshots.length - 1].metrics
          : {};

        const entry: RunHistoryEntry = {
          id: `run-${Date.now()}`,
          name: `${trainer.name} #${Date.now() % 1000}`,
          timestamp: Date.now(),
          algorithm: selectedAlgorithm,
          taskType,
          metrics: finalMetrics,
          trainingTime: result.trainingTime,
          hyperparams,
          result,
        };
        addToHistory(entry);
        const metricKeys = Object.keys(finalMetrics);
        const primaryKey = metricKeys.includes("accuracy") ? "accuracy" : metricKeys[0];
        const primaryVal = primaryKey ? finalMetrics[primaryKey] : null;
        const metricStr = primaryVal != null ? ` — ${primaryKey}: ${(primaryVal * 100).toFixed(1)}%` : "";
        addToast({ type: "success", message: `Model trained in ${result.trainingTime}ms${metricStr}` });
        setTimeout(() => setLiveSnapshots([]), 2000);
        setActiveTab("viz");
      } catch (err) {
        console.error("Training failed:", err);
        const msg = err instanceof Error ? err.message : "Unknown error";
        addToast({ type: "error", message: `Training failed: ${msg}` });
      } finally {
        setIsTraining(false);
        setTrainingProgress(0);
      }
    }, 50);
  }, [
    rawDataset, targetColumn, selectedAlgorithm, hyperparams, selectedFeatures,
    testSize, scaleFeatures, taskType, setIsTraining, setTrainingProgress,
    setCurrentResult, setPreparedData, addToHistory, setActiveTab, addToast,
  ]);

  if (!rawDataset || !targetColumn) {
    return (
      <EmptyState icon={Database} message="Upload a dataset and select a target column first." />
    );
  }

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Left: Algorithm + hyperparams */}
      <Card>
        <h2 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest mb-4">
          Model Configuration
        </h2>
        <AlgorithmPicker />
      </Card>

      {/* Right: Data config + train button */}
      <div className="space-y-4">
        <Card>
          <h2 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest mb-4">
            Data Configuration
          </h2>

          {/* Feature selection */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Features ({selectedFeatures.length} selected)
            </label>
            <div className="max-h-40 overflow-y-auto bg-void-900 border border-border-subtle rounded-lg p-2.5 space-y-1">
              {rawDataset.numericColumns
                .filter((c) => c !== targetColumn)
                .map((col) => (
                  <Checkbox
                    key={col}
                    checked={selectedFeatures.includes(col)}
                    onChange={(checked) => {
                      if (checked) {
                        setSelectedFeatures([...selectedFeatures, col]);
                      } else {
                        setSelectedFeatures(selectedFeatures.filter((f) => f !== col));
                      }
                    }}
                    label={col}
                  />
                ))}
            </div>
          </div>

          {/* Test size */}
          <Slider
            label="Test size"
            value={testSize}
            min={0.1}
            max={0.5}
            step={0.05}
            onChange={setTestSize}
            formatValue={(v) => `${(v * 100).toFixed(0)}%`}
            className="mb-4"
          />

          {/* Scale features */}
          <Checkbox
            checked={scaleFeatures}
            onChange={setScaleFeatures}
            label="Scale features (standardize)"
          />
        </Card>

        {/* Train button */}
        <Button
          variant="primary"
          size="lg"
          icon={Play}
          onClick={handleTrain}
          disabled={!canTrain}
          className="w-full"
        >
          {isTraining ? "Training..." : "Start Training"}
        </Button>

        {/* Progress bar */}
        {isTraining && (
          <ProgressBar
            value={trainingProgress * 100}
            label={`Training... ${(trainingProgress * 100).toFixed(0)}%`}
            sublabel={`${(trainingProgress * 100).toFixed(0)}%`}
          />
        )}

        {/* Live training chart */}
        {(isTraining || liveSnapshots.length > 0) && (
          <LiveTrainingChart snapshots={liveSnapshots} />
        )}
      </div>
    </div>
  );
}
