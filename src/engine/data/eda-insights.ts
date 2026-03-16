import { corrcoef } from "../math.ts";

export interface Insight {
  id: string;
  type: "info" | "warning" | "success";
  badge: string;
  detail: {
    beginner: string;
    student: string;
  };
  severity: number;
  scope: "column" | "dataset";
  column?: string;
}

export interface DatasetInput {
  numericColumns: { name: string; values: number[] }[];
  totalRowCount: number;
  targetValues?: (string | number)[];
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Sample standard deviation (n-1 denominator) for consistency with sample-corrected skewness */
function sampleStd(arr: number[]): number {
  const n = arr.length;
  if (n < 2) return 0;
  let sum = 0;
  let sumSq = 0;
  for (const v of arr) {
    sum += v;
    sumSq += v * v;
  }
  const mean = sum / n;
  return Math.sqrt((sumSq - n * mean * mean) / (n - 1));
}

function sampleMean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let sum = 0;
  for (const v of arr) sum += v;
  return sum / arr.length;
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Downsample to maxN rows (uniform random) for large datasets */
function maybeSample(values: number[], maxN = 10_000): number[] {
  if (values.length <= maxN) return values;
  const step = values.length / maxN;
  const result: number[] = [];
  for (let i = 0; i < maxN; i++) {
    result.push(values[Math.floor(i * step)]);
  }
  return result;
}

// ── Column-scoped detectors ────────────────────────────────────────────────

function detectSkewness(values: number[], column: string): Insight | null {
  if (values.length < 3) return null;
  const n = values.length;
  const m = sampleMean(values);
  const s = sampleStd(values);
  if (s === 0) return null;

  let sum3 = 0;
  for (const v of values) sum3 += ((v - m) / s) ** 3;
  const skew = (n / ((n - 1) * (n - 2))) * sum3;

  if (Math.abs(skew) <= 1) return null;

  const direction = skew > 0 ? "Right" : "Left";
  return {
    id: `skewness-${column}`,
    type: "info",
    badge: `${direction}-skewed`,
    detail: {
      beginner: skew > 0
        ? "Most values are on the lower end, with a long tail stretching to the right. A few data points have much higher values than the rest."
        : "Most values are on the higher end, with a long tail stretching to the left. A few data points have much lower values than the rest.",
      student: `Skewness: ${skew.toFixed(2)} (${direction.toLowerCase()}-skewed, |skew| > 1)`,
    },
    severity: 4,
    scope: "column",
    column,
  };
}

function detectOutliers(values: number[], column: string): Insight | null {
  if (values.length < 4) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  if (iqr === 0) return null;

  const lo = q1 - 1.5 * iqr;
  const hi = q3 + 1.5 * iqr;
  const count = values.filter((v) => v < lo || v > hi).length;
  if (count === 0) return null;

  return {
    id: `outliers-${column}`,
    type: "warning",
    badge: `${count} outlier${count > 1 ? "s" : ""}`,
    detail: {
      beginner: `${count} value${count > 1 ? "s" : ""} ${count > 1 ? "are" : "is"} unusually far from the rest. These extreme values can confuse some models.`,
      student: `${count} outlier${count > 1 ? "s" : ""} outside [Q1−1.5×IQR, Q3+1.5×IQR] = [${lo.toFixed(2)}, ${hi.toFixed(2)}]`,
    },
    severity: 6,
    scope: "column",
    column,
  };
}

function detectMissing(totalCount: number, validCount: number, column: string): Insight | null {
  const missing = totalCount - validCount;
  if (missing === 0) return null;
  const pct = ((missing / totalCount) * 100).toFixed(1);

  return {
    id: `missing-${column}`,
    type: "warning",
    badge: `${pct}% missing`,
    detail: {
      beginner: `${missing} values are missing in this column (${pct}% of the data). You may need to fill or remove these before training.`,
      student: `${missing}/${totalCount} missing (${pct}%). Consider imputation or dropping depending on mechanism (MCAR/MAR/MNAR).`,
    },
    severity: 8,
    scope: "column",
    column,
  };
}

function detectNormality(values: number[], column: string): Insight | null {
  if (values.length < 8) return null;
  const n = values.length;
  const m = sampleMean(values);
  const s = sampleStd(values);
  if (s === 0) return null;

  let sum3 = 0;
  let sum4 = 0;
  for (const v of values) {
    const z = (v - m) / s;
    sum3 += z ** 3;
    sum4 += z ** 4;
  }
  const skew = (n / ((n - 1) * (n - 2))) * sum3;
  const kurtosis = ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * sum4
    - (3 * (n - 1) ** 2) / ((n - 2) * (n - 3));

  if (Math.abs(skew) < 0.5 && Math.abs(kurtosis) < 1) {
    return {
      id: `normality-${column}`,
      type: "success",
      badge: "~Normal",
      detail: {
        beginner: "This column's values follow a bell-shaped curve. Many algorithms work best with this kind of distribution.",
        student: `Approximately normal: skewness=${skew.toFixed(2)}, excess kurtosis=${kurtosis.toFixed(2)}`,
      },
      severity: 2,
      scope: "column",
      column,
    };
  }
  return null;
}

function detectLowCardinality(values: number[], column: string): Insight | null {
  if (values.length === 0) return null;
  const uniqueCount = new Set(values).size;
  const ratio = uniqueCount / values.length;
  if (ratio >= 0.05 || uniqueCount > 10) return null;

  return {
    id: `low-cardinality-${column}`,
    type: "info",
    badge: "Low cardinality",
    detail: {
      beginner: `This column only has ${uniqueCount} distinct values. It might work better as a category than a number.`,
      student: `${uniqueCount} unique values (${(ratio * 100).toFixed(1)}% ratio). Consider treating as categorical.`,
    },
    severity: 3,
    scope: "column",
    column,
  };
}

function detectConstant(values: number[], column: string): Insight | null {
  if (values.length < 2) return null;
  const s = sampleStd(values);
  if (s > 1e-10) return null;

  return {
    id: `constant-${column}`,
    type: "warning",
    badge: "Near-constant",
    detail: {
      beginner: "All values in this column are the same (or nearly). It won't help the model learn anything useful.",
      student: `Std ≈ 0 (${s.toExponential(2)}). Feature has no predictive variance — consider dropping.`,
    },
    severity: 9,
    scope: "column",
    column,
  };
}

function detectBimodal(values: number[], column: string): Insight | null {
  if (values.length < 20) return null;

  const sorted = [...values].sort((a, b) => a - b);
  const lo = sorted[0];
  const hi = sorted[sorted.length - 1];
  if (hi === lo) return null;

  const nBins = 20;
  const binWidth = (hi - lo) / nBins;
  const bins = new Array(nBins).fill(0);
  for (const v of values) {
    const idx = Math.min(Math.floor((v - lo) / binWidth), nBins - 1);
    bins[idx]++;
  }

  // Find peaks (strictly higher than both neighbors; first/last not eligible)
  const peaks: number[] = [];
  for (let i = 1; i < nBins - 1; i++) {
    if (bins[i] > bins[i - 1] && bins[i] > bins[i + 1]) {
      peaks.push(i);
    }
  }
  if (peaks.length < 2) return null;

  // Check valley between adjacent peaks drops >= 30% of shorter peak
  for (let p = 0; p < peaks.length - 1; p++) {
    const left = bins[peaks[p]];
    const right = bins[peaks[p + 1]];
    const shorter = Math.min(left, right);
    let valley = Infinity;
    for (let i = peaks[p] + 1; i < peaks[p + 1]; i++) {
      valley = Math.min(valley, bins[i]);
    }
    if (shorter - valley >= 0.3 * shorter) {
      return {
        id: `bimodal-${column}`,
        type: "info",
        badge: "Bimodal",
        detail: {
          beginner: "This data has two separate clusters of values, forming two \"humps.\" It might represent two distinct groups mixed together.",
          student: `Bimodal distribution detected (${peaks.length} peaks). Consider whether this reflects subpopulations.`,
        },
        severity: 5,
        scope: "column",
        column,
      };
    }
  }
  return null;
}

// ── Column insight aggregator ──────────────────────────────────────────────

/** Run all column-scoped detectors on a single numeric column */
export function detectColumnInsights(
  values: number[],
  totalCount: number,
  column: string
): Insight[] {
  const clean = maybeSample(values.filter((v) => !isNaN(v)));
  const validCount = values.filter((v) => !isNaN(v)).length;
  const insights: Insight[] = [];

  const push = (fn: () => Insight | null) => {
    const r = fn();
    if (r) insights.push(r);
  };

  push(() => detectConstant(clean, column));
  push(() => detectMissing(totalCount, validCount, column));
  push(() => detectOutliers(clean, column));
  push(() => detectSkewness(clean, column));
  push(() => detectBimodal(clean, column));
  push(() => detectNormality(clean, column));
  push(() => detectLowCardinality(clean, column));

  return insights;
}

// ── Dataset-scoped detectors ───────────────────────────────────────────────

function detectCorrelationHighlights(
  columns: { name: string; values: number[] }[]
): Insight[] {
  const insights: Insight[] = [];
  for (let i = 0; i < columns.length; i++) {
    for (let j = i + 1; j < columns.length; j++) {
      const r = corrcoef(columns[i].values, columns[j].values);
      if (Math.abs(r) > 0.8) {
        insights.push({
          id: `correlation-${columns[i].name}-${columns[j].name}`,
          type: "warning",
          badge: `Strong: ${columns[i].name} ↔ ${columns[j].name} (${r.toFixed(2)})`,
          detail: {
            beginner: `These two features move together very closely (${r > 0 ? "both increase together" : "one increases as the other decreases"}). Using both may not add much information.`,
            student: `Pearson r = ${r.toFixed(3)} (|r| > 0.8). Potential multicollinearity — consider dropping one or using PCA.`,
          },
          severity: 7,
          scope: "dataset",
        });
      }
    }
  }
  return insights;
}

function detectClassImbalance(
  targetValues: (string | number)[],
): Insight | null {
  if (targetValues.length === 0) return null;
  const counts: Record<string, number> = {};
  for (const v of targetValues) {
    const key = String(v);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const vals = Object.values(counts);
  if (vals.length < 2) return null;

  const maxC = Math.max(...vals);
  const minC = Math.min(...vals);
  const ratio = maxC / minC;
  if (ratio <= 3) return null;

  return {
    id: "class-imbalance",
    type: "warning",
    badge: `Imbalanced (${ratio.toFixed(0)}:1)`,
    detail: {
      beginner: `Some classes appear much more often than others (${ratio.toFixed(0)}× difference). This can make the model biased toward the larger class.`,
      student: `Class ratio ${ratio.toFixed(1)}:1. Consider stratified splitting, oversampling, or class weights.`,
    },
    severity: 7,
    scope: "dataset",
  };
}

function detectScaleMismatch(
  columns: { name: string; values: number[] }[]
): Insight | null {
  if (columns.length < 2) return null;
  const ranges = columns.map((c) => {
    const vals = c.values.filter((v) => !isNaN(v));
    if (vals.length === 0) return 0;
    return Math.max(...vals) - Math.min(...vals);
  }).filter((r) => r > 0);

  if (ranges.length < 2) return null;
  const maxR = Math.max(...ranges);
  const minR = Math.min(...ranges);
  if (maxR / minR <= 10) return null;

  return {
    id: "scale-mismatch",
    type: "info",
    badge: "Scale mismatch",
    detail: {
      beginner: "Some features have much larger ranges than others. Scaling (like standardization) can help many algorithms treat all features fairly.",
      student: `Range ratio ${(maxR / minR).toFixed(0)}×. Standardization or min-max scaling recommended for distance-based / gradient-based algorithms.`,
    },
    severity: 5,
    scope: "dataset",
  };
}

// ── Main entry point ───────────────────────────────────────────────────────

/** Run all insight detectors across the dataset. Returns insights sorted by severity (highest first). */
export function detectAllInsights(input: DatasetInput): Insight[] {
  const insights: Insight[] = [];

  // Column-scoped
  for (const col of input.numericColumns) {
    insights.push(...detectColumnInsights(col.values, input.totalRowCount, col.name));
  }

  // Dataset-scoped
  insights.push(...detectCorrelationHighlights(input.numericColumns));

  if (input.targetValues) {
    const imbalance = detectClassImbalance(input.targetValues);
    if (imbalance) insights.push(imbalance);
  }

  const scale = detectScaleMismatch(input.numericColumns);
  if (scale) insights.push(scale);

  // Sort by severity descending
  insights.sort((a, b) => b.severity - a.severity);
  return insights;
}
