import type { TrainingResult, CVResult, EarlyStoppingConfig } from "../types.ts";
import type { Trainer } from "../trainers/base.ts";
import { createRng } from "../math.ts";
import { trainWithEarlyStopping, ITERATIVE_TRAINER_KEYS } from "./early-stopping.ts";

/**
 * Run k-fold cross-validation.
 * Returns aggregated metrics and the best fold's full TrainingResult.
 */
export function runCrossValidation(
  trainer: Trainer,
  X: number[][],
  y: number[],
  hyperparams: Record<string, number>,
  k: number,
  taskType: "classification" | "regression",
  earlyStoppingConfig?: EarlyStoppingConfig,
  onFoldProgress?: (fold: number, k: number, foldResult: TrainingResult) => void,
  onProgress?: (current: number, total: number) => void
): CVResult {
  const n = X.length;
  const rng = createRng(42);

  // Shuffle indices
  const indices = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  // Create k folds
  const foldSize = Math.floor(n / k);
  const folds: number[][] = [];
  for (let i = 0; i < k; i++) {
    const start = i * foldSize;
    const end = i === k - 1 ? n : start + foldSize;
    folds.push(indices.slice(start, end));
  }

  const foldResults: TrainingResult[] = [];
  const foldMetrics: Record<string, number>[] = [];

  for (let i = 0; i < k; i++) {
    // Split: fold i is validation, rest is training
    const valIndices = folds[i];
    const trainIndices = folds.filter((_, j) => j !== i).flat();

    const XFoldTrain = trainIndices.map((idx) => X[idx]);
    const yFoldTrain = trainIndices.map((idx) => y[idx]);

    // Train this fold
    let result: TrainingResult;

    const useEarlyStopping =
      earlyStoppingConfig?.enabled && ITERATIVE_TRAINER_KEYS.has(trainer.key);

    if (useEarlyStopping && earlyStoppingConfig) {
      result = trainWithEarlyStopping(
        trainer,
        XFoldTrain,
        yFoldTrain,
        hyperparams,
        1,
        earlyStoppingConfig,
        taskType
      );
    } else {
      result = trainer.trainWithSnapshots(
        XFoldTrain,
        yFoldTrain,
        hyperparams,
        1
      );
    }

    // Evaluate on validation fold
    const XVal = valIndices.map((idx) => X[idx]);
    const yVal = valIndices.map((idx) => y[idx]);
    const valPreds = result.finalModel.predict(XVal);

    let metrics: Record<string, number>;
    if (taskType === "classification") {
      let correct = 0;
      for (let j = 0; j < yVal.length; j++) {
        if (valPreds[j] === yVal[j]) correct++;
      }
      const accuracy = correct / yVal.length;

      // Compute precision, recall, f1 (macro average)
      const classes = [...new Set([...yVal, ...valPreds])].sort((a, b) => a - b);
      let totalPrecision = 0;
      let totalRecall = 0;
      for (const cls of classes) {
        const tp = yVal.filter((v, j) => v === cls && valPreds[j] === cls).length;
        const fp = yVal.filter((v, j) => v !== cls && valPreds[j] === cls).length;
        const fn = yVal.filter((v, j) => v === cls && valPreds[j] !== cls).length;
        totalPrecision += tp + fp > 0 ? tp / (tp + fp) : 0;
        totalRecall += tp + fn > 0 ? tp / (tp + fn) : 0;
      }
      const precision = classes.length > 0 ? totalPrecision / classes.length : 0;
      const recall = classes.length > 0 ? totalRecall / classes.length : 0;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

      metrics = { accuracy, precision, recall, f1 };
    } else {
      let sse = 0, sae = 0, meanTrue = 0;
      for (let j = 0; j < yVal.length; j++) meanTrue += yVal[j];
      meanTrue /= yVal.length;
      let sst = 0;
      for (let j = 0; j < yVal.length; j++) {
        const err = yVal[j] - valPreds[j];
        sse += err * err;
        sae += Math.abs(err);
        sst += (yVal[j] - meanTrue) ** 2;
      }
      const mse = sse / yVal.length;
      metrics = {
        r2: sst > 0 ? 1 - sse / sst : 0,
        rmse: Math.sqrt(mse),
        mae: sae / yVal.length,
        mse,
      };
    }

    foldResults.push(result);
    foldMetrics.push(metrics);

    onFoldProgress?.(i, k, result);
    onProgress?.(i + 1, k);
  }

  // Compute mean and std
  const allKeys = Object.keys(foldMetrics[0]);
  const meanMetrics: Record<string, number> = {};
  const stdMetrics: Record<string, number> = {};

  for (const key of allKeys) {
    const vals = foldMetrics.map((m) => m[key]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    meanMetrics[key] = mean;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    stdMetrics[key] = Math.sqrt(variance);
  }

  // Best fold by primary metric
  const primaryKey = taskType === "classification" ? "accuracy" : "r2";
  let bestFoldIndex = 0;
  let bestVal = -Infinity;
  for (let i = 0; i < k; i++) {
    if (foldMetrics[i][primaryKey] > bestVal) {
      bestVal = foldMetrics[i][primaryKey];
      bestFoldIndex = i;
    }
  }

  return {
    foldMetrics,
    meanMetrics,
    stdMetrics,
    bestFoldIndex,
    bestFoldResult: foldResults[bestFoldIndex],
  };
}
