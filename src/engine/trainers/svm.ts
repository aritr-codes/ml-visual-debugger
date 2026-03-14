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
import { dot } from "../math.ts";

/**
 * Linear SVM via SGD (hinge loss + L2 regularization).
 * Binary classification only — maps to two classes {-1, +1} internally.
 */
export class LinearSVM implements Trainer {
  readonly name = "SVM (Linear)";
  readonly key = "linear_svm";
  readonly taskTypes: TaskType[] = ["classification"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      learning_rate: { value: 0.01, min: 0.0001, max: 1.0, step: 0.001, description: "Learning rate" },
      n_iterations: { value: 100, min: 10, max: 1000, step: 10, description: "Number of iterations" },
      regularization: { value: 0.01, min: 0.0001, max: 10.0, step: 0.01, description: "Regularization (C inverse)" },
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
    const lambda = hyperparams.regularization ?? 0.01;
    const n = XTrain.length;
    const nFeatures = XTrain[0].length;

    // Map labels to {-1, +1}
    const classes = [...new Set(yTrain)].sort((a, b) => a - b);
    const yMapped = yTrain.map((y) => (y === classes[0] ? -1 : 1));

    // Initialize weights
    const w = new Array(nFeatures).fill(0);
    let b = 0;

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let iter = 1; iter <= nIter; iter++) {
      if (shouldStop?.()) break;
      // SGD over full batch
      const gradW = new Array(nFeatures).fill(0);
      let gradB = 0;
      let hingeLoss = 0;

      for (let i = 0; i < n; i++) {
        const margin = yMapped[i] * (dot(w, XTrain[i]) + b);
        if (margin < 1) {
          // Misclassified or within margin
          for (let j = 0; j < nFeatures; j++) {
            gradW[j] += -yMapped[i] * XTrain[i][j];
          }
          gradB += -yMapped[i];
          hingeLoss += 1 - margin;
        }
      }

      // Update with regularization
      for (let j = 0; j < nFeatures; j++) {
        w[j] -= lr * (gradW[j] / n + lambda * w[j]);
      }
      b -= lr * (gradB / n);
      hingeLoss /= n;

      // Snapshot
      const shouldSnapshot = iter % snapshotInterval === 0 || iter === 1 || iter === nIter;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        // Compute accuracy
        let correct = 0;
        for (let i = 0; i < n; i++) {
          const pred = dot(w, XTrain[i]) + b >= 0 ? 1 : -1;
          if (pred === yMapped[i]) correct++;
        }
        const accuracy = correct / n;

        // Compute margin width = 2 / ||w||
        const wNorm = Math.sqrt(w.reduce((s, v) => s + v * v, 0));
        const marginWidth = wNorm > 0 ? 2 / wNorm : Infinity;

        snapshot = {
          iteration: iter,
          parameters: {
            coef: [[...w]],
            intercept: [b],
          },
          metrics: { accuracy, loss: hingeLoss, margin_width: marginWidth },
          metadata: {},
        };
        snapshots.push(snapshot);
      }

      onProgress?.(iter, nIter, snapshot);
    }

    // Build final model
    const finalW = [...w];
    const finalB = b;
    const finalClasses = [...classes];

    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "classification",
      predict(X: number[][]): number[] {
        return X.map((row) => {
          const score = dot(finalW, row) + finalB;
          return score >= 0 ? finalClasses[1] : finalClasses[0];
        });
      },
      predictProba(X: number[][]): number[][] {
        // SVM doesn't naturally produce probabilities; use Platt-like sigmoid approximation
        return X.map((row) => {
          const score = dot(finalW, row) + finalB;
          const p = 1 / (1 + Math.exp(-score));
          return [1 - p, p];
        });
      },
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "classification", hyperparams);
  }
}
