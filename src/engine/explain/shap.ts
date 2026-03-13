/**
 * Kernel SHAP — pure TypeScript implementation.
 *
 * Approximates Shapley values by fitting a weighted linear model
 * on binary coalition masks. No external dependencies beyond math.ts.
 */

import { weightedLinearRegression, createRng, mean } from "../math.ts";
import type { TrainedModel, ShapValues } from "../types.ts";

// ── Kernel weight (Shapley kernel) ──────────────────────────────────────────

/** SHAP kernel weight for a coalition of size |z| out of M features */
function shapleyKernelWeight(M: number, z: number): number {
  if (z === 0 || z === M) return 1e6; // full/empty coalition → large weight
  // w(z) = (M-1) / (C(M,z) * z * (M-z))
  const binom = binomial(M, z);
  return (M - 1) / (binom * z * (M - z));
}

function binomial(n: number, k: number): number {
  if (k > n) return 0;
  if (k === 0 || k === n) return 1;
  let result = 1;
  for (let i = 0; i < Math.min(k, n - k); i++) {
    result = (result * (n - i)) / (i + 1);
  }
  return result;
}

// ── Coalition generation ────────────────────────────────────────────────────

/** Generate all 2^M binary masks (for M ≤ 12) */
function allCoalitions(M: number): number[][] {
  const total = 1 << M;
  const coalitions: number[][] = [];
  for (let i = 0; i < total; i++) {
    const mask = new Array(M);
    for (let j = 0; j < M; j++) {
      mask[j] = (i >> j) & 1;
    }
    coalitions.push(mask);
  }
  return coalitions;
}

/** Sample coalitions when M > 12 */
function sampleCoalitions(
  M: number,
  nSamples: number,
  rng: () => number
): number[][] {
  const coalitions: number[][] = [];
  const seen = new Set<string>();

  // Always include empty and full
  const empty = new Array(M).fill(0);
  const full = new Array(M).fill(1);
  coalitions.push(empty, full);
  seen.add(empty.join(","));
  seen.add(full.join(","));

  while (coalitions.length < nSamples) {
    const mask = new Array(M);
    for (let j = 0; j < M; j++) {
      mask[j] = rng() < 0.5 ? 1 : 0;
    }
    const key = mask.join(",");
    if (!seen.has(key)) {
      seen.add(key);
      coalitions.push(mask);
    }
  }
  return coalitions;
}

// ── Core Kernel SHAP ────────────────────────────────────────────────────────

export interface KernelShapOptions {
  /** Max background samples (default 50) */
  maxBackground?: number;
  /** Max coalitions to evaluate — auto for M ≤ 12, else this cap (default 2048) */
  maxCoalitions?: number;
  /** Random seed */
  seed?: number;
}

/**
 * Compute Kernel SHAP values for a set of instances.
 *
 * @param model  Trained model with predict (regression) or predictProba (classification)
 * @param X      Instances to explain (n × p)
 * @param XBackground  Background dataset for integration (training data subset)
 * @param featureNames
 * @param options
 */
export function computeKernelShap(
  model: TrainedModel,
  X: number[][],
  XBackground: number[][],
  featureNames: string[],
  options: KernelShapOptions = {}
): ShapValues {
  const { maxBackground = 50, maxCoalitions = 2048, seed = 42 } = options;
  const rng = createRng(seed);

  const M = featureNames.length;

  // Subsample background
  let bg = XBackground;
  if (bg.length > maxBackground) {
    const indices: number[] = [];
    for (let i = 0; i < bg.length; i++) indices.push(i);
    // Fisher-Yates partial shuffle
    for (let i = 0; i < maxBackground; i++) {
      const j = i + Math.floor(rng() * (indices.length - i));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    bg = indices.slice(0, maxBackground).map((i) => XBackground[i]);
  }

  // Predict function: use predictProba class-1 for classification, predict for regression
  const predictFn = (rows: number[][]): number[] => {
    if (model.taskType === "classification" && model.predictProba) {
      return model.predictProba(rows).map((p) => p[1] ?? p[0]);
    }
    return model.predict(rows);
  };

  // Base value: E[f(x)] over background
  const bgPreds = predictFn(bg);
  const baseValue = mean(bgPreds);

  // Generate coalitions
  let coalitions: number[][];
  if (M <= 12) {
    coalitions = allCoalitions(M);
  } else {
    coalitions = sampleCoalitions(M, Math.min(maxCoalitions, 1 << M), rng);
  }

  // Compute SHAP values for each instance
  const allValues: number[][] = [];

  for (const instance of X) {
    const shapValues = explainSingleInstance(
      instance,
      bg,
      coalitions,
      M,
      predictFn,
      baseValue
    );
    allValues.push(shapValues);
  }

  return { featureNames, values: allValues, baseValue };
}

function explainSingleInstance(
  instance: number[],
  background: number[][],
  coalitions: number[][],
  M: number,
  predictFn: (rows: number[][]) => number[],
  baseValue: number
): number[] {
  const nCoalitions = coalitions.length;
  const zMatrix: number[][] = []; // coalition masks (design matrix)
  const fValues: number[] = []; // E[f(x) | S]
  const weights: number[] = [];

  for (let c = 0; c < nCoalitions; c++) {
    const mask = coalitions[c];
    const maskSum = mask.reduce((a, b) => a + b, 0);

    // Build perturbed instances: replace masked-out features with background values
    const perturbed: number[][] = [];
    for (const bgRow of background) {
      const row = new Array(M);
      for (let j = 0; j < M; j++) {
        row[j] = mask[j] === 1 ? instance[j] : bgRow[j];
      }
      perturbed.push(row);
    }

    // Average prediction over background
    const preds = predictFn(perturbed);
    const avgPred = mean(preds);

    zMatrix.push(mask);
    fValues.push(avgPred);
    weights.push(shapleyKernelWeight(M, maskSum));
  }

  // Add intercept column to design matrix
  const designMatrix = zMatrix.map((row) => [1, ...row]);

  // Solve weighted linear regression: f ≈ β₀ + β₁z₁ + ... + βₘzₘ
  const beta = weightedLinearRegression(
    designMatrix,
    fValues,
    weights
  );

  // β[1..M] are the SHAP values; β[0] is intercept (≈ baseValue)
  const shapValues = beta.slice(1);

  // Adjust so SHAP values sum to f(x) - E[f(x)]
  const instancePred = mean(predictFn([instance]));
  const shapSum = shapValues.reduce((a, b) => a + b, 0);
  const diff = instancePred - baseValue;
  if (Math.abs(shapSum) > 1e-10) {
    const ratio = diff / shapSum;
    for (let j = 0; j < M; j++) {
      shapValues[j] *= ratio;
    }
  }

  return shapValues;
}
