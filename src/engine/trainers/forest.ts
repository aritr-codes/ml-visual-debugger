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
import { createRng, mean } from "../math.ts";
import { buildTree, predictOne, predictProbaOne } from "./tree.ts";
import type { TreeNode } from "./tree.ts";

// ── Random Forest helpers ───────────────────────────────────────────────────

/** Bootstrap sample: draw n indices with replacement */
function bootstrapSample(n: number, rng: () => number): number[] {
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    indices.push(Math.floor(rng() * n));
  }
  return indices;
}

/** Aggregate predictions from an ensemble of trees (classification) */
function ensemblePredictClassification(
  trees: TreeNode[],
  X: number[][],
  classes: number[]
): number[] {
  return X.map((x) => {
    const votes: Record<number, number> = {};
    for (const tree of trees) {
      const pred = predictOne(tree, x);
      votes[pred] = (votes[pred] ?? 0) + 1;
    }
    let bestClass = classes[0];
    let bestCount = 0;
    for (const [c, cnt] of Object.entries(votes)) {
      if (cnt > bestCount) { bestCount = cnt; bestClass = Number(c); }
    }
    return bestClass;
  });
}

/** Aggregate probabilities from an ensemble of trees */
function ensemblePredictProba(
  trees: TreeNode[],
  X: number[][],
  classes: number[]
): number[][] {
  const nClasses = classes.length;
  return X.map((x) => {
    const avgProba = new Array(nClasses).fill(0);
    for (const tree of trees) {
      const proba = predictProbaOne(tree, x);
      for (let c = 0; c < nClasses; c++) avgProba[c] += proba[c];
    }
    for (let c = 0; c < nClasses; c++) avgProba[c] /= trees.length;
    return avgProba;
  });
}

/** Aggregate predictions from an ensemble (regression) */
function ensemblePredictRegression(trees: TreeNode[], X: number[][]): number[] {
  return X.map((x) => {
    let sum = 0;
    for (const tree of trees) sum += predictOne(tree, x);
    return sum / trees.length;
  });
}

// ── Random Forest Classification ────────────────────────────────────────────

export class RandomForestClassifier implements Trainer {
  readonly name = "Random Forest";
  readonly key = "random_forest";
  readonly taskTypes: TaskType[] = ["classification"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 30, min: 5, max: 100, step: 5, description: "Number of trees" },
      max_depth: { value: 5, min: 1, max: 15, step: 1, description: "Max depth per tree" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback
  ): TrainingResult {
    const nTrees = hyperparams.n_iterations ?? 30;
    const maxDepth = hyperparams.max_depth ?? 5;
    const classes = [...new Set(yTrain)].sort((a, b) => a - b);
    const n = XTrain.length;

    const trees: TreeNode[] = [];
    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let t = 1; t <= nTrees; t++) {
      const rng = createRng(`forest-${t}`);
      const bagIndices = bootstrapSample(n, rng);
      const tree = buildTree(XTrain, yTrain, bagIndices, 0, maxDepth, 2, true, classes, rng);
      trees.push(tree);

      const shouldSnapshot = t % snapshotInterval === 0 || t === 1 || t === nTrees;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const currentTrees = [...trees];
        const predict = (X: number[][]) => ensemblePredictClassification(currentTrees, X, classes);
        const predictProba = (X: number[][]) => ensemblePredictProba(currentTrees, X, classes);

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
          iteration: t,
          parameters: { model: { predict, predictProba } },
          metrics: { accuracy, loss: logLoss },
          metadata: { n_estimators: t },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(t, nTrees, snapshot);
    }

    const finalTrees = [...trees];
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "classification",
      predict: (X: number[][]) => ensemblePredictClassification(finalTrees, X, classes),
      predictProba: (X: number[][]) => ensemblePredictProba(finalTrees, X, classes),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "classification", hyperparams);
  }
}

// ── Random Forest Regression ────────────────────────────────────────────────

export class RandomForestRegressor implements Trainer {
  readonly name = "Random Forest (Regression)";
  readonly key = "random_forest_reg";
  readonly taskTypes: TaskType[] = ["regression"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 30, min: 5, max: 100, step: 5, description: "Number of trees" },
      max_depth: { value: 5, min: 1, max: 15, step: 1, description: "Max depth per tree" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback
  ): TrainingResult {
    const nTrees = hyperparams.n_iterations ?? 30;
    const maxDepth = hyperparams.max_depth ?? 5;
    const n = XTrain.length;
    const yMean = mean(yTrain);

    const trees: TreeNode[] = [];
    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let t = 1; t <= nTrees; t++) {
      const rng = createRng(`forest-reg-${t}`);
      const bagIndices = bootstrapSample(n, rng);
      const tree = buildTree(XTrain, yTrain, bagIndices, 0, maxDepth, 2, false, [], rng);
      trees.push(tree);

      const shouldSnapshot = t % snapshotInterval === 0 || t === 1 || t === nTrees;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const currentTrees = [...trees];
        const predict = (X: number[][]) => ensemblePredictRegression(currentTrees, X);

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
          iteration: t,
          parameters: { model: { predict } },
          metrics: { loss: mse, r2 },
          metadata: { n_estimators: t },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(t, nTrees, snapshot);
    }

    const finalTrees = [...trees];
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "regression",
      predict: (X: number[][]) => ensemblePredictRegression(finalTrees, X),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "regression", hyperparams);
  }
}
