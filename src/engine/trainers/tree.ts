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
import { createRng, mean, unique } from "../math.ts";

// ── CART Tree Node ──────────────────────────────────────────────────────────

interface TreeNode {
  featureIndex: number | null; // null for leaf
  threshold: number | null;
  left: TreeNode | null;
  right: TreeNode | null;
  value: number; // prediction (class label or mean)
  probabilities?: number[]; // class probabilities for classification
  samples: number;
  impurity: number;
}

// ── Gini impurity for classification ────────────────────────────────────────

function gini(y: number[], classes: number[]): number {
  const n = y.length;
  if (n === 0) return 0;
  let sum = 0;
  for (const c of classes) {
    const p = y.filter((v) => v === c).length / n;
    sum += p * p;
  }
  return 1 - sum;
}

// ── MSE impurity for regression ─────────────────────────────────────────────

function mseImpurity(y: number[]): number {
  if (y.length === 0) return 0;
  const m = mean(y);
  let s = 0;
  for (let i = 0; i < y.length; i++) s += (y[i] - m) ** 2;
  return s / y.length;
}

// ── Build CART tree ─────────────────────────────────────────────────────────

function buildTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesSplit: number,
  isClassification: boolean,
  classes: number[],
  rng: () => number
): TreeNode {
  const n = indices.length;
  const ySubset = indices.map((i) => y[i]);

  // Leaf conditions
  if (n < minSamplesSplit || depth >= maxDepth || unique(ySubset).length <= 1) {
    if (isClassification) {
      // Majority vote
      const counts: Record<number, number> = {};
      for (const v of ySubset) counts[v] = (counts[v] ?? 0) + 1;
      let bestClass = ySubset[0];
      let bestCount = 0;
      for (const [c, cnt] of Object.entries(counts)) {
        if (cnt > bestCount) { bestCount = cnt; bestClass = Number(c); }
      }
      const probs = classes.map((c) => (counts[c] ?? 0) / n);
      return {
        featureIndex: null, threshold: null, left: null, right: null,
        value: bestClass, probabilities: probs, samples: n,
        impurity: gini(ySubset, classes),
      };
    } else {
      return {
        featureIndex: null, threshold: null, left: null, right: null,
        value: mean(ySubset), samples: n, impurity: mseImpurity(ySubset),
      };
    }
  }

  const nFeatures = X[0].length;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestScore = Infinity;
  let bestLeftIdx: number[] = [];
  let bestRightIdx: number[] = [];

  // Try each feature
  for (let f = 0; f < nFeatures; f++) {
    // Get unique sorted thresholds (midpoints between sorted values)
    const vals = indices.map((i) => X[i][f]).sort((a, b) => a - b);
    const thresholds: number[] = [];
    for (let i = 1; i < vals.length; i++) {
      if (vals[i] !== vals[i - 1]) {
        thresholds.push((vals[i - 1] + vals[i]) / 2);
      }
    }

    // Subsample thresholds if too many (performance)
    const maxThresholds = 50;
    let candidateThresholds = thresholds;
    if (thresholds.length > maxThresholds) {
      candidateThresholds = [];
      for (let i = 0; i < maxThresholds; i++) {
        const idx = Math.floor(rng() * thresholds.length);
        candidateThresholds.push(thresholds[idx]);
      }
    }

    for (const thr of candidateThresholds) {
      const leftIdx: number[] = [];
      const rightIdx: number[] = [];
      for (const i of indices) {
        if (X[i][f] <= thr) leftIdx.push(i);
        else rightIdx.push(i);
      }
      if (leftIdx.length === 0 || rightIdx.length === 0) continue;

      const yLeft = leftIdx.map((i) => y[i]);
      const yRight = rightIdx.map((i) => y[i]);

      let score: number;
      if (isClassification) {
        score = (leftIdx.length * gini(yLeft, classes) + rightIdx.length * gini(yRight, classes)) / n;
      } else {
        score = (leftIdx.length * mseImpurity(yLeft) + rightIdx.length * mseImpurity(yRight)) / n;
      }

      if (score < bestScore) {
        bestScore = score;
        bestFeature = f;
        bestThreshold = thr;
        bestLeftIdx = leftIdx;
        bestRightIdx = rightIdx;
      }
    }
  }

  // No valid split found → leaf
  if (bestFeature === -1) {
    if (isClassification) {
      const counts: Record<number, number> = {};
      for (const v of ySubset) counts[v] = (counts[v] ?? 0) + 1;
      let bestClass = ySubset[0];
      let bestCount = 0;
      for (const [c, cnt] of Object.entries(counts)) {
        if (cnt > bestCount) { bestCount = cnt; bestClass = Number(c); }
      }
      const probs = classes.map((c) => (counts[c] ?? 0) / n);
      return {
        featureIndex: null, threshold: null, left: null, right: null,
        value: bestClass, probabilities: probs, samples: n,
        impurity: gini(ySubset, classes),
      };
    }
    return {
      featureIndex: null, threshold: null, left: null, right: null,
      value: mean(ySubset), samples: n, impurity: mseImpurity(ySubset),
    };
  }

  return {
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: buildTree(X, y, bestLeftIdx, depth + 1, maxDepth, minSamplesSplit, isClassification, classes, rng),
    right: buildTree(X, y, bestRightIdx, depth + 1, maxDepth, minSamplesSplit, isClassification, classes, rng),
    value: isClassification
      ? (() => { const counts: Record<number, number> = {}; for (const v of ySubset) counts[v] = (counts[v] ?? 0) + 1; let bc = ySubset[0]; let bv = 0; for (const [c, cnt] of Object.entries(counts)) { if (cnt > bv) { bv = cnt; bc = Number(c); } } return bc; })()
      : mean(ySubset),
    probabilities: isClassification ? classes.map((c) => ySubset.filter((v) => v === c).length / n) : undefined,
    samples: n,
    impurity: isClassification ? gini(ySubset, classes) : mseImpurity(ySubset),
  };
}

// ── Predict with tree ───────────────────────────────────────────────────────

function predictOne(node: TreeNode, x: number[]): number {
  if (node.featureIndex === null || node.left === null || node.right === null) {
    return node.value;
  }
  return x[node.featureIndex] <= node.threshold!
    ? predictOne(node.left, x)
    : predictOne(node.right, x);
}

function predictProbaOne(node: TreeNode, x: number[]): number[] {
  if (node.featureIndex === null || node.left === null || node.right === null) {
    return node.probabilities ?? [1];
  }
  return x[node.featureIndex] <= node.threshold!
    ? predictProbaOne(node.left, x)
    : predictProbaOne(node.right, x);
}

function countLeaves(node: TreeNode): number {
  if (node.featureIndex === null) return 1;
  return countLeaves(node.left!) + countLeaves(node.right!);
}

// ── Decision Tree Classification Trainer ────────────────────────────────────

export class DecisionTreeClassifier implements Trainer {
  readonly name = "Decision Tree";
  readonly key = "decision_tree";
  readonly taskTypes: TaskType[] = ["classification"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 10, min: 2, max: 20, step: 1, description: "Max tree depth" },
      min_samples_split: { value: 2, min: 2, max: 20, step: 1, description: "Min samples to split" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback
  ): TrainingResult {
    const maxDepth = hyperparams.n_iterations ?? 10;
    const minSamplesSplit = hyperparams.min_samples_split ?? 2;
    const classes = [...new Set(yTrain)].sort((a, b) => a - b);
    const n = XTrain.length;
    const allIndices = Array.from({ length: n }, (_, i) => i);

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();
    let lastTree: TreeNode | null = null;

    for (let depth = 1; depth <= maxDepth; depth++) {
      const rng = createRng(`tree-${depth}`);
      const tree = buildTree(XTrain, yTrain, allIndices, 0, depth, minSamplesSplit, true, classes, rng);
      lastTree = tree;

      const shouldSnapshot = depth % snapshotInterval === 0 || depth === 1 || depth === maxDepth;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const treeCopy = tree; // tree is rebuilt each depth, so no aliasing
        const predict = (X: number[][]) => X.map((x) => predictOne(treeCopy, x));
        const predictProba = (X: number[][]) => X.map((x) => predictProbaOne(treeCopy, x));

        const preds = predict(XTrain);
        let correct = 0;
        for (let i = 0; i < n; i++) if (preds[i] === yTrain[i]) correct++;
        const accuracy = correct / n;

        // Log loss
        const probas = predictProba(XTrain);
        let logLoss = 0;
        for (let i = 0; i < n; i++) {
          const trueIdx = classes.indexOf(yTrain[i]);
          const p = Math.max(1e-15, Math.min(1 - 1e-15, probas[i][trueIdx]));
          logLoss += -Math.log(p);
        }
        logLoss /= n;

        snapshot = {
          iteration: depth,
          parameters: { model: { predict, predictProba } },
          metrics: { accuracy, loss: logLoss },
          metadata: { depth, n_leaves: countLeaves(tree) },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(depth, maxDepth, snapshot);
    }

    const finalTree = lastTree!;
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "classification",
      predict: (X: number[][]) => X.map((x) => predictOne(finalTree, x)),
      predictProba: (X: number[][]) => X.map((x) => predictProbaOne(finalTree, x)),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "classification", hyperparams);
  }
}

// ── Decision Tree Regression Trainer ────────────────────────────────────────

export class DecisionTreeRegressor implements Trainer {
  readonly name = "Decision Tree (Regression)";
  readonly key = "decision_tree_reg";
  readonly taskTypes: TaskType[] = ["regression"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 10, min: 2, max: 20, step: 1, description: "Max tree depth" },
      min_samples_split: { value: 2, min: 2, max: 20, step: 1, description: "Min samples to split" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback
  ): TrainingResult {
    const maxDepth = hyperparams.n_iterations ?? 10;
    const minSamplesSplit = hyperparams.min_samples_split ?? 2;
    const n = XTrain.length;
    const allIndices = Array.from({ length: n }, (_, i) => i);
    const yMean = mean(yTrain);

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();
    let lastTree: TreeNode | null = null;

    for (let depth = 1; depth <= maxDepth; depth++) {
      const rng = createRng(`tree-reg-${depth}`);
      const tree = buildTree(XTrain, yTrain, allIndices, 0, depth, minSamplesSplit, false, [], rng);
      lastTree = tree;

      const shouldSnapshot = depth % snapshotInterval === 0 || depth === 1 || depth === maxDepth;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const treeCopy = tree;
        const predict = (X: number[][]) => X.map((x) => predictOne(treeCopy, x));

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
          iteration: depth,
          parameters: { model: { predict } },
          metrics: { loss: mse, r2 },
          metadata: { depth, n_leaves: countLeaves(tree) },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(depth, maxDepth, snapshot);
    }

    const finalTree = lastTree!;
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "regression",
      predict: (X: number[][]) => X.map((x) => predictOne(finalTree, x)),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "regression", hyperparams);
  }
}

// Re-export buildTree and predict for use by forest/boosting
export { buildTree, predictOne, predictProbaOne, countLeaves };
export type { TreeNode };
