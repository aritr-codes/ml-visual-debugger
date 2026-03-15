import { useCallback, useState } from "react";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useTrainingStore } from "../../store/training-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { getTrainer } from "../../engine/trainers/registry.ts";
import { prepareData } from "../../engine/data/preprocessor.ts";
import type { RunHistoryEntry, TrainingSnapshot, TrainingResult } from "../../engine/types.ts";
import { ITERATIVE_TRAINER_KEYS, trainWithEarlyStopping } from "../../engine/training/early-stopping.ts";
import { runCrossValidation } from "../../engine/training/cross-validation.ts";
import { LiveTrainingChart } from "./LiveTrainingChart.tsx";
import { AlgorithmPicker } from "./AlgorithmPicker.tsx";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { Checkbox } from "../ui/Checkbox.tsx";
import { Slider } from "../ui/Slider.tsx";
import { ProgressBar } from "../ui/ProgressBar.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Database, Play, Settings } from "lucide-react";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";

export function TrainControls() {
  const {
    rawDataset, targetColumn, taskType, selectedFeatures, testSize, scaleFeatures,
    setPreparedData, setTestSize, setScaleFeatures, setSelectedFeatures,
  } = useDatasetStore();
  const {
    selectedAlgorithm, hyperparams, isTraining, trainingProgress,
    setIsTraining, setTrainingProgress, setCurrentResult, addToHistory,
  } = useTrainingStore();
  const {
    earlyStoppingConfig, setEarlyStoppingConfig,
    crossValidationConfig, setCrossValidationConfig,
    setLastCVResult,
  } = useTrainingStore();
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const addToast = useUIStore((s) => s.addToast);

  const [liveSnapshots, setLiveSnapshots] = useState<TrainingSnapshot[]>([]);

  const isIterative = ITERATIVE_TRAINER_KEYS.has(selectedAlgorithm);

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

        let result: TrainingResult;

        if (crossValidationConfig.enabled) {
          // Cross-validation mode
          const cvResult = runCrossValidation(
            trainer,
            prepared.XTrain,
            prepared.yTrain,
            hyperparams as Record<string, number>,
            crossValidationConfig.k,
            taskType,
            earlyStoppingConfig.enabled && isIterative ? earlyStoppingConfig : undefined,
            (_fold, _k, foldResult) => {
              // Show last fold's snapshots in live chart
              setLiveSnapshots(foldResult.snapshots);
            },
            (current, total) => {
              setTrainingProgress(current / total);
            }
          );

          result = cvResult.bestFoldResult;
          setLastCVResult(cvResult);

          // Build CV-specific toast
          const primaryKey = taskType === "classification" ? "accuracy" : "r2";
          const meanVal = cvResult.meanMetrics[primaryKey];
          const stdVal = cvResult.stdMetrics[primaryKey];
          const pctMean = (meanVal * 100).toFixed(1);
          const pctStd = (stdVal * 100).toFixed(1);
          addToast({
            type: "success",
            message: `${crossValidationConfig.k}-fold CV complete — ${primaryKey}: ${pctMean}% ± ${pctStd}%`,
          });
        } else if (earlyStoppingConfig.enabled && isIterative) {
          // Early stopping only
          setLastCVResult(null);
          result = trainWithEarlyStopping(
            trainer,
            prepared.XTrain,
            prepared.yTrain,
            hyperparams as Record<string, number>,
            1,
            earlyStoppingConfig,
            taskType,
            (current, total, snapshot) => {
              setTrainingProgress(current / total);
              if (snapshot) setLiveSnapshots((prev) => [...prev, snapshot]);
            }
          );

          const esMsg = result.earlyStopEpoch
            ? ` (stopped early at epoch ${result.earlyStopEpoch})`
            : "";
          const finalMetrics2 = result.snapshots.length > 0
            ? result.snapshots[result.snapshots.length - 1].metrics
            : {};
          const metricKeys2 = Object.keys(finalMetrics2);
          const primaryKey2 = metricKeys2.includes("accuracy") ? "accuracy" : metricKeys2[0];
          const primaryVal2 = primaryKey2 ? finalMetrics2[primaryKey2] : null;
          const metricStr2 = primaryVal2 != null ? ` — ${primaryKey2}: ${(primaryVal2 * 100).toFixed(1)}%` : "";
          addToast({ type: "success", message: `Model trained${metricStr2}${esMsg}` });
        } else {
          // Normal training
          setLastCVResult(null);
          result = trainer.trainWithSnapshots(
            prepared.XTrain,
            prepared.yTrain,
            hyperparams as Record<string, number>,
            1,
            (current, total, snapshot) => {
              setTrainingProgress(current / total);
              if (snapshot) setLiveSnapshots((prev) => [...prev, snapshot]);
            }
          );
        }

        setCurrentResult(result);

        const finalMetrics = result.snapshots.length > 0
          ? result.snapshots[result.snapshots.length - 1].metrics
          : {};

        // Only show default toast if not already shown (CV and ES branches show their own)
        if (!crossValidationConfig.enabled && !(earlyStoppingConfig.enabled && isIterative)) {
          const metricKeys = Object.keys(finalMetrics);
          const primaryKey = metricKeys.includes("accuracy") ? "accuracy" : metricKeys[0];
          const primaryVal = primaryKey ? finalMetrics[primaryKey] : null;
          const metricStr = primaryVal != null ? ` — ${primaryKey}: ${(primaryVal * 100).toFixed(1)}%` : "";
          addToast({ type: "success", message: `Model trained${metricStr}` });
        }

        const cvResultForHistory = crossValidationConfig.enabled
          ? useTrainingStore.getState().lastCVResult
          : undefined;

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
          cvResult: cvResultForHistory ?? undefined,
        };
        addToHistory(entry);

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
    earlyStoppingConfig, crossValidationConfig, isIterative, setLastCVResult,
  ]);

  if (!rawDataset || !targetColumn) {
    return (
      <EmptyState icon={Database} message="Upload a dataset and select a target column first." />
    );
  }

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="md:col-span-2">
        <NarrativeBanner tab="train" />
      </div>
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

          {/* Test size — hidden when CV is enabled */}
          {!crossValidationConfig.enabled && (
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
          )}

          {/* Scale features */}
          <Checkbox
            checked={scaleFeatures}
            onChange={setScaleFeatures}
            label="Scale features (standardize)"
          />
        </Card>

        {/* Advanced section */}
        <Card>
          <h2 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest mb-4">
            <Settings size={12} className="inline mr-1.5 -mt-0.5" />
            Advanced
          </h2>

          {/* Early Stopping */}
          {isIterative && (
            <div className="mb-4">
              <Checkbox
                checked={earlyStoppingConfig.enabled}
                onChange={(checked) => setEarlyStoppingConfig({ enabled: checked })}
                label="Enable Early Stopping"
              />
              {earlyStoppingConfig.enabled && (
                <div className="ml-6 mt-3 p-3 rounded-lg bg-violet-500/5 border border-violet-500/10 space-y-3">
                  <Slider
                    label="Patience"
                    value={earlyStoppingConfig.patience}
                    min={3}
                    max={50}
                    step={1}
                    onChange={(v) => setEarlyStoppingConfig({ patience: v })}
                    formatValue={(v) => `${v} epochs`}
                  />
                  <Slider
                    label="Min Delta"
                    value={earlyStoppingConfig.minDelta}
                    min={0.0001}
                    max={0.01}
                    step={0.0001}
                    onChange={(v) => setEarlyStoppingConfig({ minDelta: v })}
                    formatValue={(v) => v.toFixed(4)}
                  />
                  <Slider
                    label="Validation Split"
                    value={earlyStoppingConfig.validationSplit}
                    min={0.05}
                    max={0.3}
                    step={0.05}
                    onChange={(v) => setEarlyStoppingConfig({ validationSplit: v })}
                    formatValue={(v) => `${(v * 100).toFixed(0)}%`}
                  />
                </div>
              )}
            </div>
          )}

          {!isIterative && (
            <p className="text-xs text-text-dim mb-4">
              Early stopping is not available for {selectedAlgorithm.replace(/_/g, " ")}.
            </p>
          )}

          {/* Divider */}
          <div className="h-px bg-void-700 my-4" />

          {/* Cross-Validation */}
          <Checkbox
            checked={crossValidationConfig.enabled}
            onChange={(checked) => setCrossValidationConfig({ enabled: checked })}
            label="Use Cross-Validation"
          />
          {crossValidationConfig.enabled && (
            <div className="ml-6 mt-3 p-3 rounded-lg bg-violet-500/5 border border-violet-500/10 space-y-2">
              <Slider
                label="Number of Folds (k)"
                value={crossValidationConfig.k}
                min={2}
                max={10}
                step={1}
                onChange={(v) => setCrossValidationConfig({ k: v })}
                formatValue={(v) => `${v}`}
              />
              <p className="text-[10px] text-text-dim">
                Test size slider hidden — each fold serves as validation.
              </p>
            </div>
          )}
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
          {isTraining
            ? "Training..."
            : crossValidationConfig.enabled
              ? `Start Training (${crossValidationConfig.k}-Fold CV)`
              : "Start Training"}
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
