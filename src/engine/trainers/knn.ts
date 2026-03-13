import type {
  TaskType,
  TrainingSnapshot,
  TrainingResult,
  TrainedModel,
  HyperparamSpec,
  ProgressCallback,
} from "../types.ts";
import type { Trainer } from "./base.ts";
import { buildTrainingResult } from "./base.ts";
import { euclideanDistance, mean } from "../math.ts";

// ── KNN helpers ─────────────────────────────────────────────────────────────

interface Neighbor {
  distance: number;
  label: number;
}

/** Find k nearest neighbors for a single point */
function findNeighbors(
  x: number[],
  XTrain: number[][],
  yTrain: number[],
  k: number
): Neighbor[] {
  const distances: Neighbor[] = [];
  for (let i = 0; i < XTrain.length; i++) {
    distances.push({ distance: euclideanDistance(x, XTrain[i]), label: yTrain[i] });
  }
  distances.sort((a, b) => a.distance - b.distance);
  return distances.slice(0, k);
}

/** Predict class for a single point (classification) */
function predictClassification(
  x: number[],
  XTrain: number[][],
  yTrain: number[],
  k: number,
  classes: number[],
  useDistanceWeights: boolean
): number {
  const neighbors = findNeighbors(x, XTrain, yTrain, k);
  const votes: Record<number, number> = {};

  for (const nb of neighbors) {
    const weight = useDistanceWeights ? 1 / (nb.distance + 1e-10) : 1;
    votes[nb.label] = (votes[nb.label] ?? 0) + weight;
  }

  let bestClass = classes[0];
  let bestWeight = -Infinity;
  for (const [c, w] of Object.entries(votes)) {
    if (w > bestWeight) { bestWeight = w; bestClass = Number(c); }
  }
  return bestClass;
}

/** Predict probabilities for a single point */
function predictProbaOne(
  x: number[],
  XTrain: number[][],
  yTrain: number[],
  k: number,
  classes: number[],
  useDistanceWeights: boolean
): number[] {
  const neighbors = findNeighbors(x, XTrain, yTrain, k);
  const votes: Record<number, number> = {};
  let totalWeight = 0;

  for (const nb of neighbors) {
    const weight = useDistanceWeights ? 1 / (nb.distance + 1e-10) : 1;
    votes[nb.label] = (votes[nb.label] ?? 0) + weight;
    totalWeight += weight;
  }

  return classes.map((c) => (votes[c] ?? 0) / totalWeight);
}

/** Predict value for a single point (regression) */
function predictRegression(
  x: number[],
  XTrain: number[][],
  yTrain: number[],
  k: number,
  useDistanceWeights: boolean
): number {
  const neighbors = findNeighbors(x, XTrain, yTrain, k);

  if (useDistanceWeights) {
    let weightedSum = 0;
    let totalWeight = 0;
    for (const nb of neighbors) {
      const w = 1 / (nb.distance + 1e-10);
      weightedSum += w * nb.label;
      totalWeight += w;
    }
    return weightedSum / totalWeight;
  }

  return neighbors.reduce((s, nb) => s + nb.label, 0) / neighbors.length;
}

// ── KNN Classification Trainer ──────────────────────────────────────────────

export class KNNClassifier implements Trainer {
  readonly name = "K-Nearest Neighbors";
  readonly key = "knn";
  readonly taskTypes: TaskType[] = ["classification"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 15, min: 1, max: 30, step: 1, description: "Max K value" },
      weights: { value: 0, min: 0, max: 1, step: 1, description: "0=uniform, 1=distance" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback
  ): TrainingResult {
    let maxK = hyperparams.n_iterations ?? 15;
    const useDistanceWeights = (hyperparams.weights ?? 0) >= 0.5;
    const classes = [...new Set(yTrain)].sort((a, b) => a - b);
    const n = XTrain.length;

    // K can't exceed n_samples - 1
    maxK = Math.min(maxK, n - 1);

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let k = 1; k <= maxK; k++) {
      const shouldSnapshot = k % snapshotInterval === 0 || k === 1 || k === maxK;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const currentK = k;
        const currentXTrain = XTrain;
        const currentYTrain = yTrain;
        const currentClasses = classes;
        const dw = useDistanceWeights;

        const predict = (X: number[][]) =>
          X.map((x) => predictClassification(x, currentXTrain, currentYTrain, currentK, currentClasses, dw));
        const predictProba = (X: number[][]) =>
          X.map((x) => predictProbaOne(x, currentXTrain, currentYTrain, currentK, currentClasses, dw));

        const preds = predict(XTrain);
        let correct = 0;
        for (let i = 0; i < n; i++) if (preds[i] === yTrain[i]) correct++;
        const accuracy = correct / n;

        const probas = predictProba(XTrain);
        let logLoss = 0;
        for (let i = 0; i < n; i++) {
          const trueIdx = classes.indexOf(yTrain[i]);
          const p = Math.max(1e-15, Math.min(1 - 1e-15, probas[i][trueIdx]));
          logLoss += -Math.log(p);
        }
        logLoss /= n;

        snapshot = {
          iteration: k,
          parameters: { model: { predict, predictProba } },
          metrics: { accuracy, loss: logLoss },
          metadata: { k },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(k, maxK, snapshot);
    }

    const finalK = maxK;
    const dw = useDistanceWeights;
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "classification",
      predict: (X: number[][]) =>
        X.map((x) => predictClassification(x, XTrain, yTrain, finalK, classes, dw)),
      predictProba: (X: number[][]) =>
        X.map((x) => predictProbaOne(x, XTrain, yTrain, finalK, classes, dw)),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "classification", hyperparams);
  }
}

// ── KNN Regression Trainer ──────────────────────────────────────────────────

export class KNNRegressor implements Trainer {
  readonly name = "K-Nearest Neighbors (Regression)";
  readonly key = "knn_reg";
  readonly taskTypes: TaskType[] = ["regression"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 15, min: 1, max: 30, step: 1, description: "Max K value" },
      weights: { value: 0, min: 0, max: 1, step: 1, description: "0=uniform, 1=distance" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback
  ): TrainingResult {
    let maxK = hyperparams.n_iterations ?? 15;
    const useDistanceWeights = (hyperparams.weights ?? 0) >= 0.5;
    const n = XTrain.length;
    const yMean = mean(yTrain);

    maxK = Math.min(maxK, n - 1);

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let k = 1; k <= maxK; k++) {
      const shouldSnapshot = k % snapshotInterval === 0 || k === 1 || k === maxK;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const currentK = k;
        const dw = useDistanceWeights;

        const predict = (X: number[][]) =>
          X.map((x) => predictRegression(x, XTrain, yTrain, currentK, dw));

        const preds = predict(XTrain);
        let mse = 0;
        let ssRes = 0;
        let ssTot = 0;
        for (let i = 0; i < n; i++) {
          const err = preds[i] - yTrain[i];
          mse += err * err;
          ssRes += err * err;
          ssTot += (yTrain[i] - yMean) ** 2;
        }
        mse /= n;
        const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;

        snapshot = {
          iteration: k,
          parameters: { model: { predict } },
          metrics: { loss: mse, r2 },
          metadata: { k },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(k, maxK, snapshot);
    }

    const finalK = maxK;
    const dw = useDistanceWeights;
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "regression",
      predict: (X: number[][]) =>
        X.map((x) => predictRegression(x, XTrain, yTrain, finalK, dw)),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "regression", hyperparams);
  }
}
