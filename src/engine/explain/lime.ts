/**
 * LIME — Local Interpretable Model-agnostic Explanations.
 *
 * Pure TypeScript implementation. Generates perturbations around an instance,
 * fits a weighted linear model, and returns feature contributions.
 */

import {
  weightedLinearRegression,
  createRng,
  randn,
  mean,
  std as stdFn,
  euclideanDistance,
} from "../math.ts";
import type { TrainedModel, LimeExplanation } from "../types.ts";

export interface LimeOptions {
  /** Number of perturbation samples (default 500) */
  numSamples?: number;
  /** Kernel width for exponential kernel (default: sqrt(nFeatures) * 0.75) */
  kernelWidth?: number;
  /** Random seed */
  seed?: number;
}

/**
 * Explain a single instance using LIME.
 *
 * @param model       Trained model
 * @param instance    The instance to explain (1-D array of feature values)
 * @param XTrain      Training data (for computing feature statistics)
 * @param featureNames
 * @param options
 */
export function limeExplain(
  model: TrainedModel,
  instance: number[],
  XTrain: number[][],
  featureNames: string[],
  options: LimeOptions = {}
): LimeExplanation {
  const M = featureNames.length;
  const {
    numSamples = 500,
    kernelWidth = Math.sqrt(M) * 0.75,
    seed = 42,
  } = options;
  const rng = createRng(seed);

  // Compute feature means and stds from training data
  const featureMeans = new Array(M);
  const featureStds = new Array(M);
  for (let j = 0; j < M; j++) {
    const col = XTrain.map((row) => row[j]);
    featureMeans[j] = mean(col);
    featureStds[j] = stdFn(col) || 1;
  }

  // Predict function: use class-1 probability for classification
  const predictFn = (rows: number[][]): number[] => {
    if (model.taskType === "classification" && model.predictProba) {
      return model.predictProba(rows).map((p) => p[1] ?? p[0]);
    }
    return model.predict(rows);
  };

  // Generate perturbations around the instance
  const perturbations: number[][] = [];
  const distances: number[] = [];

  // First row: the original instance
  perturbations.push([...instance]);
  distances.push(0);

  for (let i = 1; i < numSamples; i++) {
    const perturbed = new Array(M);
    for (let j = 0; j < M; j++) {
      perturbed[j] = instance[j] + randn(rng) * featureStds[j];
    }
    perturbations.push(perturbed);
    distances.push(euclideanDistance(instance, perturbed));
  }

  // Compute predictions for all perturbations
  const predictions = predictFn(perturbations);

  // Compute exponential kernel weights
  const weights = new Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const d = distances[i] / kernelWidth;
    weights[i] = Math.exp(-0.5 * d * d);
  }

  // Normalize perturbations relative to the instance (for interpretability)
  const normalizedPerturbations = perturbations.map((row) => {
    const norm = new Array(M + 1); // +1 for intercept
    norm[0] = 1; // intercept
    for (let j = 0; j < M; j++) {
      norm[j + 1] = (row[j] - instance[j]) / featureStds[j];
    }
    return norm;
  });

  // Fit weighted linear regression
  const beta = weightedLinearRegression(
    normalizedPerturbations,
    predictions,
    weights
  );

  const intercept = beta[0];
  const featureWeights = beta.slice(1);

  // Compute local prediction and R²
  const localPrediction = predictions[0]; // original instance prediction

  // R² of the local linear model
  const yMean = mean(predictions);
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < numSamples; i++) {
    let yHat = intercept;
    for (let j = 0; j < M; j++) {
      yHat += featureWeights[j] * normalizedPerturbations[i][j + 1];
    }
    ssRes += weights[i] * (predictions[i] - yHat) ** 2;
    ssTot += weights[i] * (predictions[i] - yMean) ** 2;
  }
  const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;

  return {
    featureNames,
    weights: featureWeights,
    intercept,
    localPrediction,
    r2,
  };
}
