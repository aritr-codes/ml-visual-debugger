/**
 * Counterfactual explanation generator.
 *
 * Finds minimal single-feature changes that alter a model's prediction.
 * Port of counterfactual.py — pure TypeScript, no dependencies.
 */

import type { TrainedModel, Counterfactual } from "../types.ts";

export interface CounterfactualOptions {
  /** Number of search steps per feature (default 80) */
  nSearchSteps?: number;
  /** Target class for classification (default: second most probable) */
  targetClass?: number;
  /** Target value for regression (default: original + 1 std) */
  targetValue?: number;
}

/**
 * Find a counterfactual for a single instance.
 *
 * For classification: finds minimal per-feature changes that flip the class.
 * For regression: finds per-feature changes that move prediction toward target.
 */
export function findCounterfactual(
  model: TrainedModel,
  instance: number[],
  featureNames: string[],
  XTrain: number[][],
  options: CounterfactualOptions = {}
): Counterfactual {
  const { nSearchSteps = 80 } = options;
  const M = featureNames.length;

  const originalPred = model.predict([instance])[0];

  // Compute feature ranges from training data
  const featMins = new Array(M);
  const featMaxs = new Array(M);
  for (let j = 0; j < M; j++) {
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < XTrain.length; i++) {
      if (XTrain[i][j] < lo) lo = XTrain[i][j];
      if (XTrain[i][j] > hi) hi = XTrain[i][j];
    }
    featMins[j] = lo;
    featMaxs[j] = hi;
  }

  if (model.taskType === "classification") {
    return classificationCF(
      model,
      instance,
      featureNames,
      featMins,
      featMaxs,
      originalPred,
      options.targetClass,
      nSearchSteps
    );
  }

  // Regression
  let targetValue = options.targetValue;
  if (targetValue == null) {
    const preds = model.predict(XTrain);
    let sum = 0;
    for (const p of preds) sum += p;
    const predMean = sum / preds.length;
    let variance = 0;
    for (const p of preds) variance += (p - predMean) ** 2;
    const predStd = Math.sqrt(variance / preds.length);
    targetValue = originalPred + predStd;
  }

  return regressionCF(
    model,
    instance,
    featureNames,
    featMins,
    featMaxs,
    targetValue,
    nSearchSteps
  );
}

// ── Classification counterfactual ───────────────────────────────────────────

function classificationCF(
  model: TrainedModel,
  instance: number[],
  featureNames: string[],
  featMins: number[],
  featMaxs: number[],
  originalPred: number,
  targetClass: number | undefined,
  nSteps: number
): Counterfactual {
  // Determine target class
  if (targetClass == null && model.predictProba) {
    const proba = model.predictProba([instance])[0];
    const sorted = proba
      .map((p, i) => ({ p, i }))
      .sort((a, b) => b.p - a.p);
    targetClass = sorted.length > 1 ? sorted[1].i : sorted[0].i;
  }

  const results: {
    feature: string;
    featureIdx: number;
    original: number;
    cfValue: number;
    change: number;
    normalizedChange: number;
    cfVector: number[];
  }[] = [];

  for (let j = 0; j < instance.length; j++) {
    const lo = featMins[j];
    const hi = featMaxs[j];
    if (hi - lo < 1e-10) continue;

    let bestCf: number[] | null = null;
    let bestNorm = Infinity;

    for (let s = 0; s < nSteps; s++) {
      const val = lo + (s / (nSteps - 1)) * (hi - lo);
      const cf = [...instance];
      cf[j] = val;
      const pred = model.predict([cf])[0];
      const flipped =
        targetClass != null ? pred === targetClass : pred !== originalPred;
      if (flipped) {
        const norm = Math.abs(val - instance[j]) / (hi - lo);
        if (norm < bestNorm) {
          bestNorm = norm;
          bestCf = cf;
        }
      }
    }

    if (bestCf) {
      results.push({
        feature: featureNames[j],
        featureIdx: j,
        original: instance[j],
        cfValue: bestCf[j],
        change: bestCf[j] - instance[j],
        normalizedChange: bestNorm,
        cfVector: bestCf,
      });
    }
  }

  return buildResult(instance, featureNames, results);
}

// ── Regression counterfactual ───────────────────────────────────────────────

function regressionCF(
  model: TrainedModel,
  instance: number[],
  featureNames: string[],
  featMins: number[],
  featMaxs: number[],
  targetValue: number,
  nSteps: number
): Counterfactual {
  const results: {
    feature: string;
    featureIdx: number;
    original: number;
    cfValue: number;
    change: number;
    normalizedChange: number;
    predictionDistance: number;
    cfVector: number[];
  }[] = [];

  for (let j = 0; j < instance.length; j++) {
    const lo = featMins[j];
    const hi = featMaxs[j];
    if (hi - lo < 1e-10) continue;

    let bestCf: number[] | null = null;
    let bestDist = Infinity;
    let bestNorm = Infinity;

    for (let s = 0; s < nSteps; s++) {
      const val = lo + (s / (nSteps - 1)) * (hi - lo);
      const cf = [...instance];
      cf[j] = val;
      const pred = model.predict([cf])[0];
      const dist = Math.abs(pred - targetValue);
      if (dist < bestDist) {
        bestDist = dist;
        bestNorm = Math.abs(val - instance[j]) / (hi - lo);
        bestCf = cf;
      }
    }

    if (bestCf) {
      results.push({
        feature: featureNames[j],
        featureIdx: j,
        original: instance[j],
        cfValue: bestCf[j],
        change: bestCf[j] - instance[j],
        normalizedChange: bestNorm,
        predictionDistance: bestDist,
        cfVector: bestCf,
      });
    }
  }

  // Sort by prediction distance for regression
  results.sort((a, b) => a.predictionDistance - b.predictionDistance);

  return buildResult(instance, featureNames, results);
}

// ── Build result ────────────────────────────────────────────────────────────

function buildResult(
  instance: number[],
  featureNames: string[],
  results: {
    feature: string;
    original: number;
    cfValue: number;
    change: number;
    normalizedChange: number;
    cfVector: number[];
  }[]
): Counterfactual {
  if (results.length === 0) {
    return {
      original: instance,
      counterfactual: [...instance],
      featureNames,
      changes: [],
      distance: 0,
    };
  }

  // Sort by normalized change magnitude
  results.sort((a, b) => a.normalizedChange - b.normalizedChange);

  const best = results[0];

  // Compute Euclidean distance between original and best counterfactual
  let dist = 0;
  for (let j = 0; j < instance.length; j++) {
    dist += (instance[j] - best.cfVector[j]) ** 2;
  }
  dist = Math.sqrt(dist);

  return {
    original: instance,
    counterfactual: best.cfVector,
    featureNames,
    changes: results.map((r) => ({
      feature: r.feature,
      from: r.original,
      to: r.cfValue,
      magnitude: Math.abs(r.change),
    })),
    distance: dist,
  };
}
