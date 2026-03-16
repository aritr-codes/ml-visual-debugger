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
    // Generate pseudo-normal data using central limit theorem (sum of uniforms)
    const values: number[] = [];
    const rng = (seed: number) => {
      let s = seed;
      return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    };
    const rand = rng(42);
    for (let i = 0; i < 500; i++) {
      let sum = 0;
      for (let j = 0; j < 12; j++) sum += rand();
      values.push(sum - 6); // approx N(0,1)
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
    // Two clusters at 25 and 75 with anchor points at 0 and 100 to keep them in interior bins
    const values = [
      0,   // anchor low
      100, // anchor high
      ...Array(50).fill(0).map((_, i) => 23 + (i % 5)),   // cluster near 25
      ...Array(50).fill(0).map((_, i) => 73 + (i % 5)),   // cluster near 75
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
