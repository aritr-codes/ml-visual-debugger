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
import { createRng, mean, sigmoid } from "../math.ts";
import { buildTree, predictOne } from "./tree.ts";
import type { TreeNode } from "./tree.ts";

// ── Gradient Boosting Classification ────────────────────────────────────────

/**
 * Gradient Boosting for binary/multiclass classification.
 * Uses log-loss (deviance) and fits regression trees to negative gradients.
 */
export class GradientBoostingClassifier implements Trainer {
  readonly name = "Gradient Boosting";
  readonly key = "gradient_boosting";
  readonly taskTypes: TaskType[] = ["classification"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 30, min: 5, max: 100, step: 5, description: "Number of boosting stages" },
      learning_rate: { value: 0.1, min: 0.01, max: 1.0, step: 0.01, description: "Shrinkage rate" },
      max_depth: { value: 3, min: 1, max: 8, step: 1, description: "Max depth per weak learner" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback,
    shouldStop?: () => boolean
  ): TrainingResult {
    const nStages = hyperparams.n_iterations ?? 30;
    const lr = hyperparams.learning_rate ?? 0.1;
    const maxDepth = hyperparams.max_depth ?? 3;
    const classes = [...new Set(yTrain)].sort((a, b) => a - b);
    const nClasses = classes.length;
    const n = XTrain.length;
    const isBinary = nClasses <= 2;

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    if (isBinary) {
      // Binary: fit a single regression tree sequence to log-odds residuals
      // Initialize F(x) = log(p / (1-p)) where p = mean positive rate
      const posRate = yTrain.filter((v) => v === classes[1]).length / n;
      const initLogOdds = Math.log(Math.max(posRate, 1e-15) / Math.max(1 - posRate, 1e-15));

      const F = new Float64Array(n).fill(initLogOdds);
      const trees: { tree: TreeNode; lr: number }[] = [];

      for (let stage = 1; stage <= nStages; stage++) {
        if (shouldStop?.()) break;
        // Compute negative gradient (residuals): y - p
        const residuals = new Array(n);
        for (let i = 0; i < n; i++) {
          const p = sigmoid(F[i]);
          const target = yTrain[i] === classes[1] ? 1 : 0;
          residuals[i] = target - p;
        }

        // Fit a regression tree to residuals
        const rng = createRng(`gb-${stage}`);
        const allIdx = Array.from({ length: n }, (_, i) => i);
        const tree = buildTree(XTrain, residuals, allIdx, 0, maxDepth, 2, false, [], rng);

        // Update F(x)
        for (let i = 0; i < n; i++) {
          F[i] += lr * predictOne(tree, XTrain[i]);
        }
        trees.push({ tree, lr });

        const shouldSnapshot = stage % snapshotInterval === 0 || stage === 1 || stage === nStages;
        let snapshot: TrainingSnapshot | undefined;

        if (shouldSnapshot) {
          const currentTrees = [...trees];
          const currentInit = initLogOdds;
          const currentClasses = [...classes];

          const predict = (X: number[][]) => {
            return X.map((x) => {
              let f = currentInit;
              for (const { tree: t, lr: l } of currentTrees) f += l * predictOne(t, x);
              return sigmoid(f) >= 0.5 ? currentClasses[1] : currentClasses[0];
            });
          };
          const predictProba = (X: number[][]) => {
            return X.map((x) => {
              let f = currentInit;
              for (const { tree: t, lr: l } of currentTrees) f += l * predictOne(t, x);
              const p = sigmoid(f);
              return [1 - p, p];
            });
          };

          const preds = predict(XTrain);
          let correct = 0;
          for (let i = 0; i < n; i++) if (preds[i] === yTrain[i]) correct++;
          const accuracy = correct / n;

          let logLoss = 0;
          for (let i = 0; i < n; i++) {
            const p = Math.max(1e-15, Math.min(1 - 1e-15, sigmoid(F[i])));
            const target = yTrain[i] === classes[1] ? 1 : 0;
            logLoss += -(target * Math.log(p) + (1 - target) * Math.log(1 - p));
          }
          logLoss /= n;

          snapshot = {
            iteration: stage,
            parameters: { model: { predict, predictProba } },
            metrics: { accuracy, loss: logLoss },
            metadata: { n_estimators: stage },
          };
          snapshots.push(snapshot);
        }

        onProgress?.(stage, nStages, snapshot);
      }

      const finalTrees = [...trees];
      const finalInit = initLogOdds;
      const finalClasses = [...classes];

      const finalModel: TrainedModel = {
        algorithm: this.key,
        taskType: "classification",
        predict: (X: number[][]) => X.map((x) => {
          let f = finalInit;
          for (const { tree: t, lr: l } of finalTrees) f += l * predictOne(t, x);
          return sigmoid(f) >= 0.5 ? finalClasses[1] : finalClasses[0];
        }),
        predictProba: (X: number[][]) => X.map((x) => {
          let f = finalInit;
          for (const { tree: t, lr: l } of finalTrees) f += l * predictOne(t, x);
          const p = sigmoid(f);
          return [1 - p, p];
        }),
      };

      return buildTrainingResult(finalModel, snapshots, startTime, this.key, "classification", hyperparams);
    } else {
      // Multiclass: one-vs-all with K sets of trees
      const F: Float64Array[] = classes.map(() => new Float64Array(n).fill(0));
      const treeSets: { tree: TreeNode; lr: number; classIdx: number }[][] = [];

      for (let stage = 1; stage <= nStages; stage++) {
        if (shouldStop?.()) break;
        const stageTrees: { tree: TreeNode; lr: number; classIdx: number }[] = [];

        // Softmax probabilities
        const probs: number[][] = [];
        for (let i = 0; i < n; i++) {
          const scores = classes.map((_, c) => F[c][i]);
          const maxS = Math.max(...scores);
          const exps = scores.map((s) => Math.exp(s - maxS));
          const sumExp = exps.reduce((a, b) => a + b, 0);
          probs.push(exps.map((e) => e / sumExp));
        }

        for (let c = 0; c < nClasses; c++) {
          const residuals = new Array(n);
          for (let i = 0; i < n; i++) {
            const target = yTrain[i] === classes[c] ? 1 : 0;
            residuals[i] = target - probs[i][c];
          }

          const rng = createRng(`gb-mc-${stage}-${c}`);
          const allIdx = Array.from({ length: n }, (_, i) => i);
          const tree = buildTree(XTrain, residuals, allIdx, 0, maxDepth, 2, false, [], rng);

          for (let i = 0; i < n; i++) {
            F[c][i] += lr * predictOne(tree, XTrain[i]);
          }
          stageTrees.push({ tree, lr, classIdx: c });
        }
        treeSets.push(stageTrees);

        const shouldSnapshot = stage % snapshotInterval === 0 || stage === 1 || stage === nStages;
        let snapshot: TrainingSnapshot | undefined;

        if (shouldSnapshot) {
          const currentTreeSets = treeSets.map((s) => [...s]);
          const currentClasses = [...classes];
          const nc = nClasses;

          const predict = (X: number[][]) => {
            return X.map((x) => {
              const scores = new Array(nc).fill(0);
              for (const stageTr of currentTreeSets) {
                for (const { tree: t, lr: l, classIdx: ci } of stageTr) {
                  scores[ci] += l * predictOne(t, x);
                }
              }
              let bestC = 0;
              for (let c = 1; c < nc; c++) if (scores[c] > scores[bestC]) bestC = c;
              return currentClasses[bestC];
            });
          };

          const preds = predict(XTrain);
          let correct = 0;
          for (let i = 0; i < n; i++) if (preds[i] === yTrain[i]) correct++;
          const accuracy = correct / n;

          let logLoss = 0;
          for (let i = 0; i < n; i++) {
            const scores = classes.map((_, c) => F[c][i]);
            const maxS = Math.max(...scores);
            const exps = scores.map((s) => Math.exp(s - maxS));
            const sumExp = exps.reduce((a, b) => a + b, 0);
            const trueIdx = classes.indexOf(yTrain[i]);
            logLoss += -Math.log(Math.max(1e-15, exps[trueIdx] / sumExp));
          }
          logLoss /= n;

          snapshot = {
            iteration: stage,
            parameters: { model: { predict } },
            metrics: { accuracy, loss: logLoss },
            metadata: { n_estimators: stage },
          };
          snapshots.push(snapshot);
        }

        onProgress?.(stage, nStages, snapshot);
      }

      const finalTreeSets = treeSets.map((s) => [...s]);
      const finalClasses = [...classes];
      const nc = nClasses;

      const finalModel: TrainedModel = {
        algorithm: this.key,
        taskType: "classification",
        predict: (X: number[][]) => X.map((x) => {
          const scores = new Array(nc).fill(0);
          for (const stageTr of finalTreeSets) {
            for (const { tree: t, lr: l, classIdx: ci } of stageTr) {
              scores[ci] += l * predictOne(t, x);
            }
          }
          let bestC = 0;
          for (let c = 1; c < nc; c++) if (scores[c] > scores[bestC]) bestC = c;
          return finalClasses[bestC];
        }),
      };

      return buildTrainingResult(finalModel, snapshots, startTime, this.key, "classification", hyperparams);
    }
  }
}

// ── Gradient Boosting Regression ────────────────────────────────────────────

/**
 * Gradient Boosting for regression.
 * Uses MSE loss and fits regression trees to residuals.
 */
export class GradientBoostingRegressor implements Trainer {
  readonly name = "Gradient Boosting (Regression)";
  readonly key = "gradient_boosting_reg";
  readonly taskTypes: TaskType[] = ["regression"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 30, min: 5, max: 100, step: 5, description: "Number of boosting stages" },
      learning_rate: { value: 0.1, min: 0.01, max: 1.0, step: 0.01, description: "Shrinkage rate" },
      max_depth: { value: 3, min: 1, max: 8, step: 1, description: "Max depth per weak learner" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback,
    shouldStop?: () => boolean
  ): TrainingResult {
    const nStages = hyperparams.n_iterations ?? 30;
    const lr = hyperparams.learning_rate ?? 0.1;
    const maxDepth = hyperparams.max_depth ?? 3;
    const n = XTrain.length;
    const yMean = mean(yTrain);

    // Initialize F(x) = mean(y)
    const F = new Float64Array(n).fill(yMean);
    const trees: { tree: TreeNode; lr: number }[] = [];

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let stage = 1; stage <= nStages; stage++) {
      if (shouldStop?.()) break;
      // Compute residuals: y - F(x)
      const residuals = new Array(n);
      for (let i = 0; i < n; i++) {
        residuals[i] = yTrain[i] - F[i];
      }

      // Fit a regression tree to residuals
      const rng = createRng(`gb-reg-${stage}`);
      const allIdx = Array.from({ length: n }, (_, i) => i);
      const tree = buildTree(XTrain, residuals, allIdx, 0, maxDepth, 2, false, [], rng);

      // Update F(x)
      for (let i = 0; i < n; i++) {
        F[i] += lr * predictOne(tree, XTrain[i]);
      }
      trees.push({ tree, lr });

      const shouldSnapshot = stage % snapshotInterval === 0 || stage === 1 || stage === nStages;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const currentTrees = [...trees];
        const currentInit = yMean;

        const predict = (X: number[][]) => {
          return X.map((x) => {
            let f = currentInit;
            for (const { tree: t, lr: l } of currentTrees) f += l * predictOne(t, x);
            return f;
          });
        };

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
          iteration: stage,
          parameters: { model: { predict } },
          metrics: { loss: mse, r2 },
          metadata: { n_estimators: stage },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(stage, nStages, snapshot);
    }

    const finalTrees = [...trees];
    const finalInit = yMean;
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "regression",
      predict: (X: number[][]) => X.map((x) => {
        let f = finalInit;
        for (const { tree: t, lr: l } of finalTrees) f += l * predictOne(t, x);
        return f;
      }),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "regression", hyperparams);
  }
}
