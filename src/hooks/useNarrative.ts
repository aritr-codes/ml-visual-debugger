import { useMemo } from "react";
import { useUIStore } from "../store/ui-store.ts";
import type { TabId } from "../store/ui-store.ts";
import { generateNarrative } from "../engine/education/narrative-engine.ts";
import { registerAllRules } from "../engine/education/register-all-rules.ts";
import type { NarrativeOutput, AppSnapshot } from "../engine/education/narrative-types.ts";
import { useDatasetStore } from "../store/dataset-store.ts";
import { useTrainingStore } from "../store/training-store.ts";
import { usePlaygroundStore } from "../store/playground-store.ts";
import { detectAllInsights } from "../engine/data/eda-insights.ts";
import { getNumericColumn } from "../engine/data/parser.ts";

// Ensure rules are registered once
registerAllRules();

export function useNarrative(tab: TabId): NarrativeOutput {
  const tutorialMode = useUIStore((s) => s.tutorialMode);

  // Dataset selectors
  const hasData = useDatasetStore((s) => s.rawDataset !== null);
  const fileName = useDatasetStore((s) => s.fileName);
  const rawDataset = useDatasetStore((s) => s.rawDataset);
  const targetColumn = useDatasetStore((s) => s.targetColumn);
  const taskType = useDatasetStore((s) => s.taskType);
  const selectedFeatures = useDatasetStore((s) => s.selectedFeatures);
  const testSize = useDatasetStore((s) => s.testSize);

  // Training selectors
  const selectedAlgorithm = useTrainingStore((s) => s.selectedAlgorithm);
  const isTraining = useTrainingStore((s) => s.isTraining);
  const trainingProgress = useTrainingStore((s) => s.trainingProgress);
  const currentResult = useTrainingStore((s) => s.currentResult);
  const runCount = useTrainingStore((s) => s.runHistory.length);
  const earlyStopEnabled = useTrainingStore((s) => s.earlyStoppingConfig.enabled);
  const cvEnabled = useTrainingStore((s) => s.crossValidationConfig.enabled);
  const cvResult = useTrainingStore((s) => s.lastCVResult);

  // Playground selectors
  const playgroundDataset = usePlaygroundStore((s) => s.datasetType);
  const playgroundEpoch = usePlaygroundStore((s) => s.epoch);
  const playgroundLoss = usePlaygroundStore((s) => s.loss);
  const playgroundIsPlaying = usePlaygroundStore((s) => s.isPlaying);
  const playgroundLayers = usePlaygroundStore((s) => s.hiddenLayers);
  const playgroundActivation = usePlaygroundStore((s) => s.activation);

  // Compute class balance from raw dataset
  const classBalance = useMemo(() => {
    if (!rawDataset || !targetColumn || taskType !== "classification") return null;
    const counts: Record<string, number> = {};
    for (const row of rawDataset.rows) {
      const val = String(row[targetColumn] ?? "");
      counts[val] = (counts[val] || 0) + 1;
    }
    return counts;
  }, [rawDataset, targetColumn, taskType]);

  // Compute current metrics
  const currentMetrics = useMemo(() => {
    if (!currentResult) return null;
    const last = currentResult.snapshots[currentResult.snapshots.length - 1];
    return last?.metrics ?? null;
  }, [currentResult]);

  // Compute top EDA insight for narrative
  const topInsight = useMemo(() => {
    if (!rawDataset) return undefined;
    const numericCols = rawDataset.numericColumns ?? [];
    const numericColumnData = numericCols.map((col) => ({
      name: col,
      values: getNumericColumn(rawDataset, col),
    }));
    const targetVals = targetColumn
      ? rawDataset.rows.map((r) => r[targetColumn])
      : undefined;
    const insights = detectAllInsights({
      numericColumns: numericColumnData,
      totalRowCount: rawDataset.rows.length,
      targetValues: targetVals as (string | number)[] | undefined,
    });
    if (insights.length === 0) return undefined;
    const top = insights[0]; // already sorted by severity descending
    const tone = tutorialMode ? "beginner" : "student";
    return { badge: top.badge, detail: top.detail[tone] };
  }, [rawDataset, targetColumn, tutorialMode]);

  return useMemo(() => {
    const snapshot: AppSnapshot = {
      hasData,
      fileName,
      rowCount: rawDataset?.rows.length ?? 0,
      featureCount: selectedFeatures.length,
      targetColumn,
      taskType,
      classBalance,
      missingValues: 0,
      selectedFeatures,
      testSize,
      selectedAlgorithm,
      isTraining,
      trainingProgress,
      hasResult: currentResult !== null,
      currentMetrics,
      runCount,
      earlyStopEnabled,
      cvEnabled,
      cvResult,
      tutorialMode,
      playgroundDataset,
      playgroundEpoch,
      playgroundLoss,
      playgroundIsPlaying,
      playgroundLayers,
      playgroundActivation,
      topInsight,
    };

    const tone = tutorialMode ? "beginner" : "student";
    return generateNarrative(tab, snapshot, tone);
  }, [
    tab, hasData, fileName, rawDataset, targetColumn, taskType, classBalance,
    selectedFeatures, testSize, selectedAlgorithm, isTraining, trainingProgress,
    currentResult, currentMetrics, runCount, earlyStopEnabled, cvEnabled, cvResult,
    tutorialMode, playgroundDataset, playgroundEpoch, playgroundLoss,
    playgroundIsPlaying, playgroundLayers, playgroundActivation, topInsight,
  ]);
}
