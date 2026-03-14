import type {
  TrainingResult,
  ProgressCallback,
  EarlyStoppingConfig,
} from "../types.ts";
import type { Trainer } from "../trainers/base.ts";
import { computeClassificationMetrics, computeRegressionMetrics } from "../../viz/metrics-plots.ts";

/**
 * Wraps a trainer with early stopping logic.
 * Splits training data into train-inner + validation,
 * monitors validation loss, and signals stop when no improvement.
 */
export function trainWithEarlyStopping(
  trainer: Trainer,
  XTrain: number[][],
  yTrain: number[],
  hyperparams: Record<string, number>,
  snapshotInterval: number,
  config: EarlyStoppingConfig,
  taskType: "classification" | "regression",
  onProgress?: ProgressCallback
): TrainingResult {
  const n = XTrain.length;
  const valSize = Math.max(2, Math.round(n * config.validationSplit));
  const trainSize = n - valSize;

  // Simple split: last valSize samples for validation
  const XTrainInner = XTrain.slice(0, trainSize);
  const yTrainInner = yTrain.slice(0, trainSize);
  const XVal = XTrain.slice(trainSize);
  const yVal = yTrain.slice(trainSize);

  let bestValLoss = Infinity;
  let epochsWithoutImprovement = 0;
  let stopped = false;
  let stopEpoch = 0;

  const shouldStop = () => stopped;

  // Wrap onProgress to monitor validation loss
  const wrappedOnProgress: ProgressCallback = (current, total, snapshot) => {
    if (snapshot && !stopped) {
      // Evaluate validation loss
      const model = snapshot.parameters.model as
        | { predict: (X: number[][]) => number[]; predictProba?: (X: number[][]) => number[][] }
        | undefined;

      let valLoss: number;

      if (model?.predict) {
        const valPreds = model.predict(XVal);
        if (taskType === "classification") {
          const metrics = computeClassificationMetrics(yVal, valPreds);
          valLoss = 1 - metrics.accuracy;
        } else {
          const metrics = computeRegressionMetrics(yVal, valPreds);
          valLoss = metrics.mse;
        }
      } else {
        // Fallback: use training loss from snapshot
        valLoss = snapshot.metrics.loss ?? 0;
      }

      if (valLoss < bestValLoss - config.minDelta) {
        bestValLoss = valLoss;
        epochsWithoutImprovement = 0;
      } else {
        epochsWithoutImprovement++;
      }

      if (epochsWithoutImprovement >= config.patience) {
        stopped = true;
        stopEpoch = current;
      }
    }

    onProgress?.(current, total, snapshot);
  };

  const result = trainer.trainWithSnapshots(
    XTrainInner,
    yTrainInner,
    hyperparams,
    snapshotInterval,
    wrappedOnProgress,
    shouldStop
  );

  if (stopped) {
    return { ...result, earlyStopEpoch: stopEpoch };
  }

  return result;
}

/** List of trainer keys that support early stopping (have iterative training loops) */
export const ITERATIVE_TRAINER_KEYS = new Set([
  "logistic_regression",
  "linear_regression",
  "mlp",
  "mlp_reg",
  "gradient_boosting",
  "gradient_boosting_reg",
  "linear_svm",
]);
