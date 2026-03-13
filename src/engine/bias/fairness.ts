/**
 * Bias and fairness detection module.
 * Port of core/explain/bias.py — computes group-level fairness metrics.
 */

import type {
  TaskType,
  TrainedModel,
  BiasReport,
  ClassificationGroupMetrics,
  RegressionGroupMetrics,
} from "../types.ts";

// ── Group construction ──────────────────────────────────────────────────────

export interface GroupInfo {
  groupIds: number[];
  groupLabels: string[];
}

/**
 * Convert a feature column into discrete group labels.
 * For features with few unique values (≤ maxGroups), use them directly.
 * Otherwise, bin into quantile-based groups.
 */
export function makeGroups(
  values: number[],
  featureName: string,
  maxGroups = 5
): GroupInfo {
  const sorted = [...new Set(values)].sort((a, b) => a - b);

  if (sorted.length <= maxGroups) {
    const labels = sorted.map((v) => `${featureName}=${formatNum(v)}`);
    const groupIds = values.map((v) => {
      let idx = sorted.indexOf(v);
      if (idx === -1) idx = 0;
      return idx;
    });
    return { groupIds, groupLabels: labels };
  }

  // Quantile binning
  const nBins = Math.min(maxGroups, sorted.length);
  const edges = quantileEdges(values, nBins);
  const uniqueEdges = [...new Set(edges)];
  const actualBins = uniqueEdges.length - 1;

  if (actualBins < 1) {
    return {
      groupIds: new Array(values.length).fill(0),
      groupLabels: [`${featureName}=${formatNum(uniqueEdges[0])}`],
    };
  }

  const labels: string[] = [];
  for (let i = 0; i < actualBins; i++) {
    labels.push(
      `${featureName} [${formatNum(uniqueEdges[i])}, ${formatNum(uniqueEdges[i + 1])}]`
    );
  }

  const groupIds = values.map((v) => {
    for (let i = 1; i < uniqueEdges.length - 1; i++) {
      if (v < uniqueEdges[i]) return i - 1;
    }
    return actualBins - 1;
  });

  return { groupIds, groupLabels: labels };
}

function quantileEdges(values: number[], nBins: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const edges: number[] = [];
  for (let i = 0; i <= nBins; i++) {
    const frac = i / nBins;
    const idx = Math.min(
      Math.floor(frac * (sorted.length - 1)),
      sorted.length - 1
    );
    edges.push(sorted[idx]);
  }
  return edges;
}

function formatNum(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

// ── Bias metrics computation ────────────────────────────────────────────────

export function computeBiasMetrics(
  model: TrainedModel,
  X: number[][],
  yTrue: number[],
  sensitiveValues: number[],
  featureName: string,
  taskType: TaskType
): BiasReport {
  const { groupIds, groupLabels } = makeGroups(sensitiveValues, featureName);
  const yPred = model.predict(X);

  const uniqueGroups = [...new Set(groupIds)].sort((a, b) => a - b);
  const groupSizes = uniqueGroups.map(
    (g) => groupIds.filter((id) => id === g).length
  );

  if (taskType === "classification") {
    return classificationBias(
      yTrue,
      yPred,
      groupIds,
      uniqueGroups,
      groupLabels,
      groupSizes,
      featureName
    );
  }

  return regressionBias(
    yTrue,
    yPred,
    groupIds,
    uniqueGroups,
    groupLabels,
    groupSizes,
    featureName
  );
}

function classificationBias(
  yTrue: number[],
  yPred: number[],
  groupIds: number[],
  uniqueGroups: number[],
  groupLabels: string[],
  groupSizes: number[],
  featureName: string
): BiasReport {
  const classes = [...new Set(yTrue)].sort((a, b) => a - b);
  const positiveClass = classes.length > 1 ? classes[classes.length - 1] : classes[0];

  const groups: ClassificationGroupMetrics[] = [];

  for (let gi = 0; gi < uniqueGroups.length; gi++) {
    const g = uniqueGroups[gi];
    const mask = groupIds
      .map((id, i) => (id === g ? i : -1))
      .filter((i) => i >= 0);

    const yt = mask.map((i) => yTrue[i]);
    const yp = mask.map((i) => yPred[i]);

    const positiveRate =
      yp.length > 0
        ? yp.filter((v) => v === positiveClass).length / yp.length
        : 0;

    const accuracy =
      yt.length > 0
        ? yt.filter((v, i) => v === yp[i]).length / yt.length
        : 0;

    const posIndices = yt
      .map((v, i) => (v === positiveClass ? i : -1))
      .filter((i) => i >= 0);
    const tpr =
      posIndices.length > 0
        ? posIndices.filter((i) => yp[i] === positiveClass).length /
          posIndices.length
        : NaN;

    const negIndices = yt
      .map((v, i) => (v !== positiveClass ? i : -1))
      .filter((i) => i >= 0);
    const fpr =
      negIndices.length > 0
        ? negIndices.filter((i) => yp[i] === positiveClass).length /
          negIndices.length
        : NaN;

    groups.push({
      groupName: groupLabels[gi],
      count: groupSizes[gi],
      positiveRate,
      accuracy,
      truePositiveRate: tpr,
      falsePositiveRate: fpr,
    });
  }

  const positiveRates = groups.map((g) => g.positiveRate);
  const dpDiff = Math.max(...positiveRates) - Math.min(...positiveRates);

  const validTpr = groups
    .map((g) => g.truePositiveRate)
    .filter((v) => !isNaN(v));
  const validFpr = groups
    .map((g) => g.falsePositiveRate)
    .filter((v) => !isNaN(v));

  let eoDiff: number | undefined;
  if (validTpr.length >= 2 && validFpr.length >= 2) {
    eoDiff =
      (Math.max(...validTpr) -
        Math.min(...validTpr) +
        Math.max(...validFpr) -
        Math.min(...validFpr)) /
      2;
  }

  return {
    sensitiveFeature: featureName,
    taskType: "classification",
    groupLabels,
    groupSizes,
    classificationGroups: groups,
    demographicParityDiff: dpDiff,
    equalizedOddsDiff: eoDiff,
  };
}

function regressionBias(
  yTrue: number[],
  yPred: number[],
  groupIds: number[],
  uniqueGroups: number[],
  groupLabels: string[],
  groupSizes: number[],
  featureName: string
): BiasReport {
  const groups: RegressionGroupMetrics[] = [];

  for (let gi = 0; gi < uniqueGroups.length; gi++) {
    const g = uniqueGroups[gi];
    const mask = groupIds
      .map((id, i) => (id === g ? i : -1))
      .filter((i) => i >= 0);

    const yp = mask.map((i) => yPred[i]);
    const yt = mask.map((i) => yTrue[i]);
    const errors = yp.map((p, i) => p - yt[i]);

    groups.push({
      groupName: groupLabels[gi],
      count: groupSizes[gi],
      meanPrediction:
        yp.length > 0 ? yp.reduce((a, b) => a + b, 0) / yp.length : 0,
      meanError:
        errors.length > 0
          ? errors.reduce((a, b) => a + b, 0) / errors.length
          : 0,
      meanAbsError:
        errors.length > 0
          ? errors.map(Math.abs).reduce((a, b) => a + b, 0) / errors.length
          : 0,
    });
  }

  return {
    sensitiveFeature: featureName,
    taskType: "regression",
    groupLabels,
    groupSizes,
    regressionGroups: groups,
  };
}
