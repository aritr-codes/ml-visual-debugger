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
import { dot, sigmoid, mean } from "../math.ts";

// ── Linear Regression (SGD) ────────────────────────────────────────────────

export class LinearRegressionSGD implements Trainer {
  readonly name = "Linear Regression (SGD)";
  readonly key = "linear_regression";
  readonly taskTypes: TaskType[] = ["regression"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      learning_rate: { value: 0.01, min: 0.0001, max: 1.0, step: 0.001, description: "Learning rate" },
      n_iterations: { value: 100, min: 10, max: 1000, step: 10, description: "Number of iterations" },
      regularization: { value: 0.0001, min: 0, max: 1.0, step: 0.0001, description: "L2 regularization" },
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
    const lr = hyperparams.learning_rate ?? 0.01;
    const nIter = hyperparams.n_iterations ?? 100;
    const alpha = hyperparams.regularization ?? 0.0001;
    const n = XTrain.length;
    const nFeatures = XTrain[0].length;

    // Initialize weights to zero
    const coef = new Float64Array(nFeatures);
    let intercept = 0;

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let iter = 1; iter <= nIter; iter++) {
      if (shouldStop?.()) break;
      // SGD: compute gradients over full batch
      let gradIntercept = 0;
      const gradCoef = new Float64Array(nFeatures);

      for (let i = 0; i < n; i++) {
        const pred = dot(Array.from(coef), XTrain[i]) + intercept;
        const error = pred - yTrain[i];
        gradIntercept += error;
        for (let j = 0; j < nFeatures; j++) {
          gradCoef[j] += error * XTrain[i][j];
        }
      }

      // Update with L2 regularization
      for (let j = 0; j < nFeatures; j++) {
        coef[j] -= lr * (gradCoef[j] / n + alpha * coef[j]);
      }
      intercept -= lr * (gradIntercept / n);

      // Snapshot
      const shouldSnapshot = iter % snapshotInterval === 0 || iter === 1 || iter === nIter;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        // Compute MSE and R²
        let mse = 0;
        let ssRes = 0;
        const yMean = mean(yTrain);
        let ssTot = 0;

        for (let i = 0; i < n; i++) {
          const pred = dot(Array.from(coef), XTrain[i]) + intercept;
          const err = pred - yTrain[i];
          mse += err * err;
          ssRes += err * err;
          ssTot += (yTrain[i] - yMean) ** 2;
        }
        mse /= n;
        const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;

        snapshot = {
          iteration: iter,
          parameters: { coef: Array.from(coef), intercept },
          metrics: { loss: mse, r2 },
          metadata: {},
        };
        snapshots.push(snapshot);
      }

      onProgress?.(iter, nIter, snapshot);
    }

    const finalCoef = Array.from(coef);
    const finalIntercept = intercept;
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "regression",
      predict(X: number[][]): number[] {
        return X.map((row) => dot(finalCoef, row) + finalIntercept);
      },
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "regression", hyperparams);
  }
}

// ── Logistic Regression (SGD) ──────────────────────────────────────────────

export class LogisticRegressionSGD implements Trainer {
  readonly name = "Logistic Regression (SGD)";
  readonly key = "logistic_regression";
  readonly taskTypes: TaskType[] = ["classification"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      learning_rate: { value: 0.01, min: 0.0001, max: 1.0, step: 0.001, description: "Learning rate" },
      n_iterations: { value: 100, min: 10, max: 1000, step: 10, description: "Number of iterations" },
      regularization: { value: 0.0001, min: 0, max: 1.0, step: 0.0001, description: "L2 regularization" },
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
    const lr = hyperparams.learning_rate ?? 0.01;
    const nIter = hyperparams.n_iterations ?? 100;
    const alpha = hyperparams.regularization ?? 0.0001;
    const n = XTrain.length;
    const nFeatures = XTrain[0].length;

    // Detect classes
    const classes = [...new Set(yTrain)].sort((a, b) => a - b);
    const nClasses = classes.length;
    const isBinary = nClasses <= 2;

    // For binary: single weight vector. For multiclass: one per class.
    const nRows = isBinary ? 1 : nClasses;
    const coef: number[][] = Array.from({ length: nRows }, () => new Array(nFeatures).fill(0));
    const intercepts = new Array(nRows).fill(0);

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let iter = 1; iter <= nIter; iter++) {
      if (shouldStop?.()) break;
      if (isBinary) {
        // Binary logistic regression SGD
        const gradCoef = new Array(nFeatures).fill(0);
        let gradIntercept = 0;

        for (let i = 0; i < n; i++) {
          const logit = dot(coef[0], XTrain[i]) + intercepts[0];
          const prob = sigmoid(logit);
          const error = prob - yTrain[i];
          gradIntercept += error;
          for (let j = 0; j < nFeatures; j++) {
            gradCoef[j] += error * XTrain[i][j];
          }
        }

        for (let j = 0; j < nFeatures; j++) {
          coef[0][j] -= lr * (gradCoef[j] / n + alpha * coef[0][j]);
        }
        intercepts[0] -= lr * (gradIntercept / n);
      } else {
        // Multiclass: one-vs-all SGD
        for (let c = 0; c < nClasses; c++) {
          const gradCoef = new Array(nFeatures).fill(0);
          let gradIntercept = 0;

          for (let i = 0; i < n; i++) {
            const logit = dot(coef[c], XTrain[i]) + intercepts[c];
            const prob = sigmoid(logit);
            const target = yTrain[i] === classes[c] ? 1 : 0;
            const error = prob - target;
            gradIntercept += error;
            for (let j = 0; j < nFeatures; j++) {
              gradCoef[j] += error * XTrain[i][j];
            }
          }

          for (let j = 0; j < nFeatures; j++) {
            coef[c][j] -= lr * (gradCoef[j] / n + alpha * coef[c][j]);
          }
          intercepts[c] -= lr * (gradIntercept / n);
        }
      }

      // Snapshot
      const shouldSnapshot = iter % snapshotInterval === 0 || iter === 1 || iter === nIter;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        // Compute accuracy and loss
        let correct = 0;
        let logLoss = 0;

        for (let i = 0; i < n; i++) {
          if (isBinary) {
            const logit = dot(coef[0], XTrain[i]) + intercepts[0];
            const prob = sigmoid(logit);
            const pred = prob >= 0.5 ? 1 : 0;
            if (pred === yTrain[i]) correct++;
            const p = Math.max(1e-15, Math.min(1 - 1e-15, prob));
            logLoss += -(yTrain[i] * Math.log(p) + (1 - yTrain[i]) * Math.log(1 - p));
          } else {
            // Multiclass: predict argmax, compute cross-entropy
            const scores = coef.map((w, c) => dot(w, XTrain[i]) + intercepts[c]);
            const maxScore = Math.max(...scores);
            const expScores = scores.map((s) => Math.exp(s - maxScore));
            const sumExp = expScores.reduce((a, b) => a + b, 0);
            const probs = expScores.map((e) => e / sumExp);

            const predClass = classes[scores.indexOf(Math.max(...scores))];
            if (predClass === yTrain[i]) correct++;

            const trueIdx = classes.indexOf(yTrain[i]);
            logLoss += -Math.log(Math.max(1e-15, probs[trueIdx]));
          }
        }

        const accuracy = correct / n;
        logLoss /= n;

        snapshot = {
          iteration: iter,
          parameters: {
            coef: coef.map((row) => [...row]),
            intercept: [...intercepts],
          },
          metrics: { accuracy, loss: logLoss },
          metadata: {},
        };
        snapshots.push(snapshot);
      }

      onProgress?.(iter, nIter, snapshot);
    }

    // Build final model
    const finalCoef = coef.map((row) => [...row]);
    const finalIntercepts = [...intercepts];
    const finalClasses = [...classes];

    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "classification",
      predict(X: number[][]): number[] {
        return X.map((row) => {
          if (isBinary) {
            const logit = dot(finalCoef[0], row) + finalIntercepts[0];
            return sigmoid(logit) >= 0.5 ? 1 : 0;
          }
          const scores = finalCoef.map((w, c) => dot(w, row) + finalIntercepts[c]);
          return finalClasses[scores.indexOf(Math.max(...scores))];
        });
      },
      predictProba(X: number[][]): number[][] {
        return X.map((row) => {
          if (isBinary) {
            const p = sigmoid(dot(finalCoef[0], row) + finalIntercepts[0]);
            return [1 - p, p];
          }
          const scores = finalCoef.map((w, c) => dot(w, row) + finalIntercepts[c]);
          const maxS = Math.max(...scores);
          const exps = scores.map((s) => Math.exp(s - maxS));
          const sum = exps.reduce((a, b) => a + b, 0);
          return exps.map((e) => e / sum);
        });
      },
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "classification", hyperparams);
  }
}
