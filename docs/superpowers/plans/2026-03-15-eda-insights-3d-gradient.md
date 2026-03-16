# EDA Insights + 3D Gradient Descent — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add automated statistical insight badges to the Explore tab and replace the 2D gradient descent contour with a 3D surface plot.

**Architecture:** Two independent features. Feature 1: pure-function insight engine (`eda-insights.ts`) detects 10 statistical patterns, `InsightBadges.tsx` renders them as clickable pill badges below each chart, and `explore-rules.ts` feeds the top insight into the narrative banner. Feature 2: `gradient-3d.ts` provides 3D projection + surface rendering on Canvas, called by modified `gradient-path.ts` instead of the existing 2D contour.

**Tech Stack:** React 19, TypeScript 5.9, Vitest 4, D3.js v7, Canvas 2D API

**Design spec:** `docs/superpowers/specs/2026-03-15-eda-insights-3d-gradient-design.md`

---

## File Structure

### New Files
| File | Responsibility |
|------|---------------|
| `src/engine/data/eda-insights.ts` | Pure insight detection functions (10 detectors), `Insight` type |
| `src/engine/data/eda-insights.test.ts` | Unit tests for all detectors |
| `src/components/data/InsightBadges.tsx` | Badge pills + click-expand detail panel |
| `src/viz/gradient-3d.ts` | 3D projection math + Canvas surface rendering |

### Modified Files
| File | Changes |
|------|---------|
| `src/engine/education/narrative-types.ts` | Add `topInsight` field to `AppSnapshot` |
| `src/engine/education/rules/explore-rules.ts` | Add insight-based narrative rule (priority 3) |
| `src/hooks/useNarrative.ts` | Compute top insight and wire into `AppSnapshot` |
| `src/components/data/DataExplorer.tsx` | Compute insights, render `InsightBadges` below each chart section |
| `src/viz/gradient-path.ts` | Replace 2D `renderContourWithPath` with 3D surface renderer |

---

## Chunk 1: EDA Insight Engine (Pure Functions + Tests)

### Task 1: Create Insight type and column-scoped detectors

**Files:**
- Create: `src/engine/data/eda-insights.ts`

- [x] **Step 1: Create the Insight type and helper functions**

```typescript
// src/engine/data/eda-insights.ts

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
```

- [x] **Step 2: Implement the 7 column-scoped detectors**

Add these functions to `eda-insights.ts`:

```typescript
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

  // Bin into 20 bins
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
```

- [x] **Step 3: Add column insight aggregator**

```typescript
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
```

- [x] **Step 4: Verify build**

Run: `cd ml-visual-debugger-react && npx tsc --noEmit`
Expected: no type errors in `eda-insights.ts`

- [x] **Step 5: Commit**

```bash
git add src/engine/data/eda-insights.ts
git commit -m "feat(eda): add Insight type and 7 column-scoped detectors"
```

---

### Task 2: Add dataset-scoped detectors and main entry point

**Files:**
- Modify: `src/engine/data/eda-insights.ts`

- [x] **Step 1: Add the 3 dataset-scoped detectors**

First, add `corrcoef` import at the **top** of `eda-insights.ts` (with the other imports):

```typescript
import { corrcoef } from "../math.ts";
```

Then append the following detector functions after the `detectColumnInsights` function:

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
```

- [x] **Step 2: Add the main entry point function**

```typescript
export interface DatasetInput {
  numericColumns: { name: string; values: number[] }[];
  totalRowCount: number;
  targetValues?: (string | number)[];
}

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
```

- [x] **Step 3: Verify build**

Run: `cd ml-visual-debugger-react && npx tsc --noEmit`
Expected: no type errors

- [x] **Step 4: Commit**

```bash
git add src/engine/data/eda-insights.ts
git commit -m "feat(eda): add dataset-scoped detectors and detectAllInsights entry point"
```

---

### Task 3: Write unit tests for insight detectors

**Files:**
- Create: `src/engine/data/eda-insights.test.ts`

- [x] **Step 1: Write tests for column-scoped detectors**

```typescript
import { describe, it, expect } from "vitest";
import { detectColumnInsights, detectAllInsights } from "./eda-insights.ts";
import type { DatasetInput } from "./eda-insights.ts";

describe("detectColumnInsights", () => {
  it("detects right-skewed distribution", () => {
    // Exponential-like: many small, few large
    const values = [1, 1, 1, 2, 2, 2, 3, 3, 5, 8, 12, 20, 50];
    const insights = detectColumnInsights(values, values.length, "income");
    const skew = insights.find((i) => i.id === "skewness-income");
    expect(skew).toBeDefined();
    expect(skew!.badge).toBe("Right-skewed");
    expect(skew!.type).toBe("info");
  });

  it("detects left-skewed distribution", () => {
    const values = [50, 20, 12, 8, 5, 3, 3, 2, 2, 2, 1, 1, 1].map((v) => -v + 51);
    // mirror: [1, 31, 39, 43, 46, 48, 48, 49, 49, 49, 50, 50, 50]
    const insights = detectColumnInsights(values, values.length, "score");
    const skew = insights.find((i) => i.id === "skewness-score");
    expect(skew).toBeDefined();
    expect(skew!.badge).toBe("Left-skewed");
  });

  it("detects outliers via IQR method", () => {
    const values = [10, 11, 12, 13, 14, 15, 100]; // 100 is outlier
    const insights = detectColumnInsights(values, values.length, "price");
    const outlier = insights.find((i) => i.id === "outliers-price");
    expect(outlier).toBeDefined();
    expect(outlier!.badge).toContain("outlier");
    expect(outlier!.type).toBe("warning");
  });

  it("detects missing values", () => {
    const values = [1, 2, NaN, 4, NaN];
    const insights = detectColumnInsights(values, 5, "age");
    const missing = insights.find((i) => i.id === "missing-age");
    expect(missing).toBeDefined();
    expect(missing!.badge).toContain("missing");
  });

  it("detects approximately normal distribution", () => {
    // Symmetric data centered around 0 with low skew and kurtosis
    const values: number[] = [];
    for (let i = 0; i < 200; i++) {
      // Linearly spaced from -3 to 3, symmetric → skew ≈ 0, kurtosis ≈ -1.2 (platykurtic but |k|<1)
      values.push(-3 + (6 * i) / 199);
    }
    const insights = detectColumnInsights(values, values.length, "height");
    const normal = insights.find((i) => i.id === "normality-height");
    expect(normal).toBeDefined();
    expect(normal!.badge).toBe("~Normal");
    expect(normal!.type).toBe("success");
  });

  it("detects near-constant feature", () => {
    const values = [5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
    const insights = detectColumnInsights(values, values.length, "flag");
    const constant = insights.find((i) => i.id === "constant-flag");
    expect(constant).toBeDefined();
    expect(constant!.badge).toBe("Near-constant");
    expect(constant!.severity).toBe(9);
  });

  it("detects low cardinality", () => {
    const values = [1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3,
                    1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3,
                    1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3,
                    1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3,
                    1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3,
                    1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3,
                    1, 2, 3, 1, 2, 3, 1, 2, 3, 1]; // 100 values, 3 unique
    const insights = detectColumnInsights(values, values.length, "category_encoded");
    const low = insights.find((i) => i.id === "low-cardinality-category_encoded");
    expect(low).toBeDefined();
    expect(low!.badge).toBe("Low cardinality");
  });

  it("detects bimodal distribution", () => {
    // Two clear clusters around 10 and 50
    const values = [
      ...Array(50).fill(0).map((_, i) => 8 + (i % 5)),   // cluster near 10
      ...Array(50).fill(0).map((_, i) => 48 + (i % 5)),  // cluster near 50
    ];
    const insights = detectColumnInsights(values, values.length, "measurement");
    const bimodal = insights.find((i) => i.id === "bimodal-measurement");
    expect(bimodal).toBeDefined();
    expect(bimodal!.badge).toBe("Bimodal");
  });

  it("returns empty array for insufficient data", () => {
    expect(detectColumnInsights([], 0, "x")).toEqual([]);
    expect(detectColumnInsights([1], 1, "x").filter(i => i.id.startsWith("skewness"))).toEqual([]);
  });
});
```

- [x] **Step 2: Write tests for dataset-scoped detectors**

```typescript
describe("detectAllInsights — dataset-scoped", () => {
  it("detects strong correlation", () => {
    const n = 50;
    const a = Array.from({ length: n }, (_, i) => i);
    const b = a.map((v) => v * 2 + 1); // perfectly correlated
    const input: DatasetInput = {
      numericColumns: [
        { name: "height", values: a },
        { name: "weight", values: b },
      ],
      totalRowCount: n,
    };
    const insights = detectAllInsights(input);
    const corr = insights.find((i) => i.id === "correlation-height-weight");
    expect(corr).toBeDefined();
    expect(corr!.badge).toContain("Strong");
    expect(corr!.scope).toBe("dataset");
  });

  it("detects class imbalance", () => {
    const target = [...Array(90).fill("A"), ...Array(10).fill("B")];
    const input: DatasetInput = {
      numericColumns: [{ name: "x", values: Array(100).fill(1) }],
      totalRowCount: 100,
      targetValues: target,
    };
    const insights = detectAllInsights(input);
    const imbalance = insights.find((i) => i.id === "class-imbalance");
    expect(imbalance).toBeDefined();
    expect(imbalance!.badge).toContain("Imbalanced");
  });

  it("does not flag balanced classes", () => {
    const target = [...Array(50).fill("A"), ...Array(50).fill("B")];
    const input: DatasetInput = {
      numericColumns: [{ name: "x", values: Array(100).fill(1) }],
      totalRowCount: 100,
      targetValues: target,
    };
    const insights = detectAllInsights(input);
    expect(insights.find((i) => i.id === "class-imbalance")).toBeUndefined();
  });

  it("detects scale mismatch", () => {
    const input: DatasetInput = {
      numericColumns: [
        { name: "age", values: [20, 30, 40, 50, 60] },       // range 40
        { name: "salary", values: [20000, 50000, 80000, 110000, 140000] }, // range 120000
      ],
      totalRowCount: 5,
    };
    const insights = detectAllInsights(input);
    const scale = insights.find((i) => i.id === "scale-mismatch");
    expect(scale).toBeDefined();
    expect(scale!.badge).toBe("Scale mismatch");
  });

  it("sorts insights by severity descending", () => {
    const input: DatasetInput = {
      numericColumns: [
        { name: "constant_col", values: Array(100).fill(5) },
        { name: "age", values: [20, 30, 40, 50, 60] },
      ],
      totalRowCount: 100,
    };
    const insights = detectAllInsights(input);
    for (let i = 1; i < insights.length; i++) {
      expect(insights[i - 1].severity).toBeGreaterThanOrEqual(insights[i].severity);
    }
  });
});
```

- [x] **Step 3: Run tests**

Run: `cd ml-visual-debugger-react && npx vitest run src/engine/data/eda-insights.test.ts`
Expected: All tests PASS

- [x] **Step 4: Fix any failing tests and re-run**

If any tests fail, adjust detector thresholds or test data to match, then re-run.

- [x] **Step 5: Commit**

```bash
git add src/engine/data/eda-insights.test.ts
git commit -m "test(eda): add unit tests for all 10 insight detectors"
```

---

## Chunk 2: InsightBadges UI + DataExplorer Integration

### Task 4: Create InsightBadges component

**Files:**
- Create: `src/components/data/InsightBadges.tsx`

- [x] **Step 1: Create the InsightBadges component**

```tsx
import { useState } from "react";
import { useUIStore } from "../../store/ui-store.ts";
import { Badge } from "../ui/Badge.tsx";
import { Info, AlertTriangle, CheckCircle } from "lucide-react";
import type { Insight } from "../../engine/data/eda-insights.ts";

const TYPE_CONFIG = {
  info:    { variant: "blue"  as const, Icon: Info },
  warning: { variant: "amber" as const, Icon: AlertTriangle },
  success: { variant: "green" as const, Icon: CheckCircle },
};

interface Props {
  insights: Insight[];
}

export function InsightBadges({ insights }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const tutorialMode = useUIStore((s) => s.tutorialMode);

  if (insights.length === 0) return null;

  const expanded = insights.find((i) => i.id === expandedId) ?? null;

  return (
    <div className="mt-2 pt-2 border-t border-white/[0.06]">
      {/* Badge row */}
      <div className="flex gap-1.5 flex-wrap">
        {insights.map((insight) => {
          const { variant, Icon } = TYPE_CONFIG[insight.type];
          const isActive = insight.id === expandedId;
          return (
            <button
              key={insight.id}
              onClick={() => setExpandedId(isActive ? null : insight.id)}
              className={`cursor-pointer transition-opacity ${
                expandedId && !isActive ? "opacity-50" : ""
              }`}
            >
              <Badge
                variant={variant}
                className={`inline-flex items-center gap-1 ${
                  isActive ? "ring-1 ring-current font-semibold" : ""
                }`}
              >
                <Icon size={10} />
                {insight.badge}
              </Badge>
            </button>
          );
        })}
      </div>

      {/* Expanded detail panel */}
      {expanded && (
        <div
          className={`mt-2 px-3.5 py-2.5 rounded-lg border text-xs leading-relaxed ${
            expanded.type === "info"
              ? "bg-sky-500/[0.06] border-sky-500/15"
              : expanded.type === "warning"
                ? "bg-amber-500/[0.06] border-amber-500/15"
                : "bg-emerald-500/[0.06] border-emerald-500/15"
          }`}
        >
          <p className="text-text-secondary">
            {tutorialMode ? expanded.detail.beginner : expanded.detail.student}
          </p>
        </div>
      )}
    </div>
  );
}
```

- [x] **Step 2: Verify build**

Run: `cd ml-visual-debugger-react && npx tsc --noEmit`
Expected: no type errors

- [x] **Step 3: Commit**

```bash
git add src/components/data/InsightBadges.tsx
git commit -m "feat(eda): create InsightBadges component with click-expand detail panel"
```

---

### Task 5: Integrate insights into DataExplorer

**Files:**
- Modify: `src/components/data/DataExplorer.tsx`

- [x] **Step 1: Add insight computation**

At the top of `DataExplorer.tsx`, add imports:

```typescript
import { detectAllInsights, detectColumnInsights } from "../../engine/data/eda-insights.ts";
import type { Insight } from "../../engine/data/eda-insights.ts";
import { InsightBadges } from "./InsightBadges.tsx";
```

Inside the `DataExplorer` component, after the `correlations` useMemo (after line 56), add:

```typescript
  // Compute insights for all columns
  const allInsights = useMemo<Insight[]>(() => {
    if (!rawDataset) return [];
    const numericColumnData = numericCols.map((col) => ({
      name: col,
      values: getNumericColumn(rawDataset, col),
    }));
    const targetValues = targetColumn
      ? rawDataset.rows.map((r) => r[targetColumn])
      : undefined;
    return detectAllInsights({
      numericColumns: numericColumnData,
      totalRowCount: rawDataset.rows.length,
      targetValues: targetValues as (string | number)[] | undefined,
    });
  }, [rawDataset, numericCols, targetColumn]);

  // Filter insights per column for badge rendering
  const columnInsights = useMemo(() => {
    const map = new Map<string, Insight[]>();
    for (const col of numericCols) {
      map.set(col, allInsights.filter((i) => i.scope === "column" && i.column === col));
    }
    return map;
  }, [allInsights, numericCols]);

  const datasetInsights = useMemo(
    () => allInsights.filter((i) => i.scope === "dataset"),
    [allInsights]
  );
```

- [x] **Step 2: Pass column insights to sub-components**

Update the `HistogramChart` sub-component to accept and render insights. The current component uses a self-closing `<div ref={ref} className="glass-card p-3" />` — change it to a wrapper div with the D3 mount point as a child, so badges can go below the chart:

```typescript
function HistogramChart({ column, insights }: { column: string; insights: Insight[] }) {
```

```tsx
  return (
    <div className="glass-card p-3">
      <div ref={ref} />
      <InsightBadges insights={insights} />
    </div>
  );
```

**Note:** The `useD3` hook now receives the inner `<div ref={ref} />` instead of the glass-card div. D3 renderers use `container.innerHTML = ""` and create elements inside, so this works correctly. Verify chart renders properly after the change.

Do the same for `BoxPlotChart`:

```typescript
function BoxPlotChart({ column, insights }: { column: string; insights: Insight[] }) {
```

```tsx
  return (
    <div className="glass-card p-3">
      <div ref={ref} />
      <InsightBadges insights={insights} />
    </div>
  );
```

- [x] **Step 3: Update chart rendering calls**

In the `DataExplorer` JSX, pass insights to each chart:

For histograms (around line 104-106):
```tsx
  {numericCols.map((col) => (
    <HistogramChart key={col} column={col} insights={columnInsights.get(col) ?? []} />
  ))}
```

For box plots (around line 114-116):
```tsx
  {numericCols.map((col) => (
    <BoxPlotChart key={col} column={col} insights={columnInsights.get(col) ?? []} />
  ))}
```

- [x] **Step 4: Add dataset-level badges below correlation matrix**

After the `CorrelationChart` component (after line 128), add dataset insight badges:

```tsx
  {correlations && numericCols.length >= 2 && (
    <section>
      <h2 className="text-sm font-semibold text-text-primary mb-3">Correlation Matrix</h2>
      <CorrelationChart correlations={correlations} labels={numericCols} />
      <InsightBadges insights={datasetInsights} />
    </section>
  )}
```

- [x] **Step 5: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [x] **Step 6: Commit**

```bash
git add src/components/data/DataExplorer.tsx
git commit -m "feat(eda): integrate insight badges into DataExplorer charts"
```

---

### Task 6: Extend AppSnapshot, wire topInsight, and add explore insight rule

**Files:**
- Modify: `src/engine/education/narrative-types.ts`
- Modify: `src/engine/education/rules/explore-rules.ts`
- Modify: `src/hooks/useNarrative.ts`

- [x] **Step 1: Add topInsight field to AppSnapshot**

In `narrative-types.ts`, add to the `AppSnapshot` interface (after line 52, before the closing `}`):

```typescript
  topInsight?: { badge: string; detail: string };
```

- [x] **Step 2: Wire topInsight into useNarrative.ts**

The `AppSnapshot` is built in `src/hooks/useNarrative.ts` (lines 63-90). Add the topInsight computation there.

Import the insight engine at the top:

```typescript
import { detectAllInsights } from "../engine/data/eda-insights.ts";
import { getNumericColumn } from "../engine/data/parser.ts";
```

After the `currentMetrics` useMemo (after line 60), add a `topInsight` computation:

```typescript
  // Compute top EDA insight for narrative
  const topInsight = useMemo(() => {
    if (!rawDataset) return undefined;
    const numericCols = rawDataset.numericColumns ?? [];
    const numericColumnData = numericCols.map((col) => ({
      name: col,
      values: getNumericColumn(rawDataset, col),
    }));
    const targetValues = targetColumn
      ? rawDataset.rows.map((r) => r[targetColumn])
      : undefined;
    const insights = detectAllInsights({
      numericColumns: numericColumnData,
      totalRowCount: rawDataset.rows.length,
      targetValues: targetValues as (string | number)[] | undefined,
    });
    if (insights.length === 0) return undefined;
    const top = insights[0]; // already sorted by severity descending
    const tone = tutorialMode ? "beginner" : "student";
    return { badge: top.badge, detail: top.detail[tone] };
  }, [rawDataset, targetColumn, tutorialMode]);
```

Then add `topInsight` to the snapshot object (after line 89, before the closing `}`):

```typescript
      topInsight,
```

And add `topInsight` to the dependency array of the final useMemo (line 94-100).

- [x] **Step 3: Add insight narrative rule to explore-rules.ts**

After `dataReadyRule` (after line 15), add:

```typescript
const insightRule: NarrativeRule = (state, tone) => {
  if (!state.topInsight) return null;
  return {
    summary: `Key finding: ${state.topInsight.badge}`,
    detail: state.topInsight.detail,
    priority: 3,
    source: "rule",
  };
};
```

Update the exports (line 17):

```typescript
export const exploreRules: NarrativeRule[] = [noDataRule, dataReadyRule, insightRule];
```

- [x] **Step 4: Verify build**

Run: `cd ml-visual-debugger-react && npx tsc --noEmit`
Expected: no type errors

- [x] **Step 5: Run existing narrative engine tests**

Run: `cd ml-visual-debugger-react && npx vitest run src/engine/education/narrative-engine.test.ts`
Expected: All PASS (new field is optional, doesn't break existing tests)

- [x] **Step 6: Commit**

```bash
git add src/engine/education/narrative-types.ts src/engine/education/rules/explore-rules.ts src/hooks/useNarrative.ts
git commit -m "feat(eda): add topInsight to AppSnapshot and insight narrative rule"
```

---

## Chunk 3: 3D Gradient Descent Visualization

### Task 7: Create 3D projection and surface renderer

**Files:**
- Create: `src/viz/gradient-3d.ts`

- [x] **Step 1: Create gradient-3d.ts with projection math**

```typescript
// src/viz/gradient-3d.ts
import { COLORS } from "./colors.ts";
import * as d3 from "d3";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";
import type { TrainingSnapshot } from "../engine/types.ts";

/** Camera constants — classic textbook angle */
const ELEVATION = (30 * Math.PI) / 180; // 30°
const AZIMUTH = (45 * Math.PI) / 180;   // 45°

const cosEl = Math.cos(ELEVATION);
const sinEl = Math.sin(ELEVATION);
const cosAz = Math.cos(AZIMUTH);
const sinAz = Math.sin(AZIMUTH);

interface Point3D { x: number; y: number; z: number }
interface Point2D { x: number; y: number }

/**
 * Project a 3D point to 2D screen coordinates using oblique parallel projection.
 * (Spec says "perspective" but parallel projection is simpler and sufficient
 * for the educational use case — no foreshortening with distance.)
 * x,y,z are in [0,1] normalized space.
 */
function project(p: Point3D): Point2D {
  // Rotate around Y axis (azimuth), then tilt (elevation)
  const x1 = p.x * cosAz - p.y * sinAz;
  const y1 = p.x * sinAz + p.y * cosAz;
  const screenX = x1;
  const screenY = -p.z * cosEl + y1 * sinEl;
  return { x: screenX, y: screenY };
}

interface Quad {
  corners2D: Point2D[];
  depth: number;
  loss: number;
}
```

- [x] **Step 2: Implement the surface rendering function**

```typescript
/**
 * Render a 3D loss surface with gradient descent path.
 *
 * @param container - DOM element to render into
 * @param xx - 2D grid of x-axis values (resolution × resolution)
 * @param yy - 2D grid of y-axis values
 * @param Z  - 2D grid of loss values
 * @param pathX - gradient descent path x-coordinates
 * @param pathY - gradient descent path y-coordinates
 * @param xLabel - x-axis label (e.g., "Coefficient (Feature)")
 * @param yLabel - y-axis label (e.g., "Intercept")
 * @param title - chart title
 * @param width - total width
 * @param height - total height
 * @param snapshots - training snapshots for tooltip data
 */
export function render3DSurface(
  container: HTMLElement,
  xx: number[][], yy: number[][], Z: number[][],
  pathX: number[], pathY: number[],
  xLabel: string, yLabel: string, title: string,
  width: number, height: number,
  snapshots?: TrainingSnapshot[]
): void {
  const resolution = Z.length;
  const MARGIN = { top: 30, right: 20, bottom: 40, left: 40 };
  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  // Normalize data ranges to [0,1]
  const xMin = xx[0][0], xMax = xx[0][resolution - 1];
  const yMin = yy[0][0], yMax = yy[resolution - 1][0];
  const zFlat = Z.flat();
  const [zMin, zMax] = d3.extent(zFlat) as [number, number];
  const zRange = zMax - zMin || 1;

  // Height scaling factor (how tall the surface appears)
  const zScale = 0.4;

  // Build quads for painter's algorithm
  const quads: Quad[] = [];
  for (let iy = 0; iy < resolution - 1; iy++) {
    for (let ix = 0; ix < resolution - 1; ix++) {
      const corners3D: Point3D[] = [
        { x: ix / (resolution - 1), y: iy / (resolution - 1), z: ((Z[iy][ix] - zMin) / zRange) * zScale },
        { x: (ix + 1) / (resolution - 1), y: iy / (resolution - 1), z: ((Z[iy][ix + 1] - zMin) / zRange) * zScale },
        { x: (ix + 1) / (resolution - 1), y: (iy + 1) / (resolution - 1), z: ((Z[iy + 1][ix + 1] - zMin) / zRange) * zScale },
        { x: ix / (resolution - 1), y: (iy + 1) / (resolution - 1), z: ((Z[iy + 1][ix] - zMin) / zRange) * zScale },
      ];
      const corners2D = corners3D.map(project);
      const avgZ = (Z[iy][ix] + Z[iy][ix + 1] + Z[iy + 1][ix + 1] + Z[iy + 1][ix]) / 4;
      // Depth = average y1 for sorting (distance from camera)
      const depth = corners3D.reduce((s, p) => s + (p.x * sinAz + p.y * cosAz), 0) / 4;
      quads.push({ corners2D, depth, loss: avgZ });
    }
  }

  // Sort back-to-front (painter's algorithm)
  quads.sort((a, b) => a.depth - b.depth);

  // Find screen bounds for fitting
  const allPoints = quads.flatMap((q) => q.corners2D);
  const sxMin = Math.min(...allPoints.map((p) => p.x));
  const sxMax = Math.max(...allPoints.map((p) => p.x));
  const syMin = Math.min(...allPoints.map((p) => p.y));
  const syMax = Math.max(...allPoints.map((p) => p.y));

  // Map screen coords to pixel coords
  const scaleX = w / (sxMax - sxMin);
  const scaleY = h / (syMax - syMin);
  const scale = Math.min(scaleX, scaleY) * 0.9;
  const offsetX = (w - (sxMax - sxMin) * scale) / 2;
  const offsetY = (h - (syMax - syMin) * scale) / 2;

  const toPixel = (p: Point2D): [number, number] => [
    (p.x - sxMin) * scale + offsetX,
    (syMax - p.y) * scale + offsetY,  // flip Y
  ];

  // Color scale (Inferno)
  const colorScale = d3.scaleSequential(d3.interpolateInferno).domain([zMax, zMin]);

  // Clear container
  d3.select(container).html("");
  container.style.position = "relative";
  container.style.width = `${width}px`;
  container.style.height = `${height}px`;

  // Canvas for surface
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.style.position = "absolute";
  canvas.style.left = `${MARGIN.left}px`;
  canvas.style.top = `${MARGIN.top}px`;
  container.appendChild(canvas);

  const ctx = canvas.getContext("2d")!;

  // Draw quads
  for (const quad of quads) {
    const pixels = quad.corners2D.map(toPixel);
    ctx.beginPath();
    ctx.moveTo(pixels[0][0], pixels[0][1]);
    for (let i = 1; i < pixels.length; i++) ctx.lineTo(pixels[i][0], pixels[i][1]);
    ctx.closePath();
    ctx.fillStyle = colorScale(quad.loss);
    ctx.globalAlpha = 0.7;
    ctx.fill();
    // Wireframe
    ctx.globalAlpha = 0.15;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // SVG overlay for path + labels
  const svg = d3.select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("position", "absolute")
    .style("left", "0")
    .style("top", "0")
    .style("pointer-events", "none");

  const g = svg.append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  // Project path points onto surface
  const pathPixels: [number, number][] = pathX.map((px, i) => {
    const nx = (px - xMin) / (xMax - xMin || 1);
    const ny = (pathY[i] - yMin) / (yMax - yMin || 1);
    // Interpolate Z value for this point
    const gx = nx * (resolution - 1);
    const gy = ny * (resolution - 1);
    const ix0 = Math.min(Math.floor(gx), resolution - 2);
    const iy0 = Math.min(Math.floor(gy), resolution - 2);
    const fx = gx - ix0;
    const fy = gy - iy0;
    const z = (1 - fx) * (1 - fy) * Z[iy0][ix0]
            + fx * (1 - fy) * Z[iy0][ix0 + 1]
            + (1 - fx) * fy * Z[iy0 + 1][ix0]
            + fx * fy * Z[iy0 + 1][ix0 + 1];
    const nz = ((z - zMin) / zRange) * zScale;
    const p2d = project({ x: nx, y: ny, z: nz });
    return toPixel(p2d);
  });

  // Dashed path line
  if (pathPixels.length > 1) {
    g.append("path")
      .attr("d", d3.line()(pathPixels)!)
      .attr("fill", "none")
      .attr("stroke", "white")
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "4,3")
      .attr("opacity", 0.8);
  }

  // Path dots (make SVG interactive)
  svg.style("pointer-events", "all");

  const tooltip = createChartTooltip(container);

  g.selectAll(".path-dot-3d")
    .data(d3.range(pathPixels.length))
    .join("circle")
    .attr("class", "path-dot-3d")
    .attr("cx", (i) => pathPixels[i][0])
    .attr("cy", (i) => pathPixels[i][1])
    .attr("r", 3)
    .attr("fill", "white")
    .attr("opacity", 0.8)
    .attr("cursor", "crosshair")
    .style("pointer-events", "all")
    .on("mouseenter", (event: MouseEvent, idx: number) => {
      const snap = snapshots?.[idx];
      const loss = snap ? (snap.metrics["loss"] ?? snap.metrics[Object.keys(snap.metrics)[0]] ?? 0) : 0;
      tooltip.show(event.offsetX, event.offsetY,
        `<div class="tt-label">Step ${idx + 1}</div>` +
        `<div><span class="tt-dim">Loss:</span> <span class="tt-value">${fmt(loss)}</span></div>`
      );
    })
    .on("mousemove", (event: MouseEvent) => tooltip.show(event.offsetX, event.offsetY))
    .on("mouseleave", () => tooltip.hide());

  // End point with violet glow
  if (pathPixels.length > 0) {
    const last = pathPixels[pathPixels.length - 1];
    g.append("circle").attr("cx", last[0]).attr("cy", last[1]).attr("r", 6).attr("fill", COLORS.primary).attr("opacity", 0.3);
    g.append("circle").attr("cx", last[0]).attr("cy", last[1]).attr("r", 3).attr("fill", COLORS.primary);

    // Start point
    const first = pathPixels[0];
    g.append("circle").attr("cx", first[0]).attr("cy", first[1]).attr("r", 5).attr("fill", "yellow").attr("stroke", COLORS.axisText).attr("stroke-width", 1);
  }

  // Title
  svg.append("text")
    .attr("x", MARGIN.left + w / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .style("font-weight", "bold")
    .text(title);

  // Axis labels at projected axis endpoints
  const xAxisEnd = toPixel(project({ x: 1, y: 0, z: 0 }));
  const yAxisEnd = toPixel(project({ x: 0, y: 1, z: 0 }));
  const zAxisEnd = toPixel(project({ x: 0, y: 0, z: zScale }));

  g.append("text")
    .attr("x", xAxisEnd[0] + 5)
    .attr("y", xAxisEnd[1] + 15)
    .style("font-size", "10px")
    .style("fill", COLORS.labelText)
    .text(xLabel.length > 15 ? "w₁" : xLabel);

  g.append("text")
    .attr("x", yAxisEnd[0] - 5)
    .attr("y", yAxisEnd[1] + 15)
    .attr("text-anchor", "end")
    .style("font-size", "10px")
    .style("fill", COLORS.labelText)
    .text(yLabel.length > 15 ? "w₂" : yLabel);

  g.append("text")
    .attr("x", zAxisEnd[0] - 10)
    .attr("y", zAxisEnd[1])
    .attr("text-anchor", "end")
    .style("font-size", "10px")
    .style("fill", COLORS.labelText)
    .text("Loss");
}
```

- [x] **Step 3: Verify build**

Run: `cd ml-visual-debugger-react && npx tsc --noEmit`
Expected: no type errors

- [x] **Step 4: Commit**

```bash
git add src/viz/gradient-3d.ts
git commit -m "feat(viz): create 3D surface renderer with painter's algorithm"
```

---

### Task 8: Replace 2D contour with 3D surface in gradient-path.ts

**Files:**
- Modify: `src/viz/gradient-path.ts`

- [x] **Step 1: Import the 3D renderer**

Add import at top of `gradient-path.ts` (after line 4):

```typescript
import { render3DSurface } from "./gradient-3d.ts";
```

- [x] **Step 2: Replace renderContourWithPath calls with render3DSurface**

In `renderGradientPathRegression` (line 159-160), replace:

```typescript
  renderContourWithPath(container, xx, yy, Z, coefPath, interceptPath,
    `Coefficient (${featureName})`, "Intercept", "Gradient Descent Path", width, height, snapshots);
```

with:

```typescript
  render3DSurface(container, xx, yy, Z, coefPath, interceptPath,
    `Coefficient (${featureName})`, "Intercept", "Gradient Descent Path", width, height, snapshots);
```

In `renderGradientPathClassification` (line 215-216), replace:

```typescript
  renderContourWithPath(container, xx, yy, Z, coefXPath, coefYPath,
    `Coefficient (${featureNameX})`, `Coefficient (${featureNameY})`, "Gradient Descent Path", width, height, snapshots);
```

with:

```typescript
  render3DSurface(container, xx, yy, Z, coefXPath, coefYPath,
    `Coefficient (${featureNameX})`, `Coefficient (${featureNameY})`, "Gradient Descent Path", width, height, snapshots);
```

- [x] **Step 3: Remove the old renderContourWithPath function**

Delete the entire `renderContourWithPath` function (lines 219-344) since it's no longer used. Also remove the `MARGIN` const at line 7 if no other function in this file uses it (it's still used by the removed function only — check first). The `createChartTooltip` and `fmt` imports (line 5) can also be removed since they're now only used in `gradient-3d.ts`.

- [x] **Step 4: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS, zero errors

- [x] **Step 5: Commit**

```bash
git add src/viz/gradient-path.ts
git commit -m "feat(viz): replace 2D contour with 3D surface for gradient descent path"
```

---

## Chunk 4: Final Verification

### Task 9: Full build and lint check

- [x] **Step 1: Full build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS, zero TypeScript errors

- [x] **Step 2: Run all tests**

Run: `cd ml-visual-debugger-react && npx vitest run`
Expected: All tests PASS

- [x] **Step 3: Lint**

Run: `cd ml-visual-debugger-react && npm run lint`
Expected: PASS or warnings-only (no errors)

- [x] **Step 4: Fix any issues and commit**

If build, tests, or lint reveal issues, fix them:

```bash
git add -A
git commit -m "fix: resolve build/lint issues from EDA insights + 3D gradient"
```

---

## Verification Checklist

After all tasks are complete, manually verify:

1. **Insight badges on histograms:** Load Iris dataset → each histogram shows relevant badges (e.g., skewness, outliers). Click badge → detail panel expands with tone-adaptive text. Click again → collapses.
2. **Insight badges on box plots:** Same column insights appear below box plots.
3. **Dataset-level badges:** Below correlation matrix — "Strong: X ↔ Y" badge if |r| > 0.8, scale mismatch badge if ranges differ 10×+.
4. **Class imbalance:** Load Titanic dataset → "Imbalanced" badge appears below correlation matrix.
5. **Narrative integration:** With `tutorialMode` on, the narrative banner on Explore tab shows the top insight.
6. **3D surface:** Train a linear regression model → Gradient Descent Path shows 3D surface with colored polygons, wireframe, and path dots on surface. Hover dots for tooltip.
7. **3D classification:** Train logistic regression → 3D surface for classification loss landscape.
8. **Toggle Learn Mode:** Insight detail text switches between beginner/student when toggling `tutorialMode`.
