import * as d3 from "d3";

/**
 * Shared color scales and palettes for dark theme.
 * Void + Violet design system.
 */

export const COLORS = {
  // Heatmap: orange → zinc-700 → blue (dark-adapted neutral)
  heatmapNegative: "#f59322",
  heatmapNeutral: "#3f3f46",
  heatmapPositive: "#0877bd",

  // Data point classes (violet-first, high saturation for dark bg)
  classColors: ["#a78bfa", "#f59322", "#22d3ee", "#f472b6", "#34d399"],

  // UI
  primary: "#a78bfa",
  background: "#09090b",
  surface: "#18181b",
  border: "#3f3f46",

  // Charts
  trainLoss: "#a1a1aa",
  testLoss: "#fafafa",

  // Positive/Negative for SHAP (high contrast on dark)
  shapPositive: "#f472b6",
  shapNegative: "#38bdf8",

  // D3 axis/label colors for dark backgrounds
  axisText: "#a1a1aa",
  axisTick: "#52525b",
  gridLine: "#27272a",
  labelText: "#71717a",
};

/** Decision boundary heatmap color scale: [-1, 0, +1] → orange, zinc, blue */
export function heatmapColorScale(): d3.ScaleLinear<string, string> {
  return d3
    .scaleLinear<string>()
    .domain([-1, 0, 1])
    .range([COLORS.heatmapNegative, COLORS.heatmapNeutral, COLORS.heatmapPositive])
    .clamp(true);
}

/** Color scale for class labels */
export function classColorScale(): (i: number) => string {
  return (i: number) => COLORS.classColors[i % COLORS.classColors.length];
}

/** Diverging color scale for correlation matrix (dark-adapted) */
export function correlationColorScale(): d3.ScaleLinear<string, string> {
  return d3
    .scaleLinear<string>()
    .domain([-1, 0, 1])
    .range(["#2166ac", "#3f3f46", "#b2182b"])
    .clamp(true);
}

/** Downsample parallel arrays to at most maxN items using stride-based sampling, preserving first and last. */
export function sampleIndices(totalLength: number, maxN = 1000): number[] {
  if (totalLength <= maxN) return Array.from({ length: totalLength }, (_, i) => i);
  const indices: number[] = [0];
  const step = (totalLength - 1) / (maxN - 1);
  for (let i = 1; i < maxN - 1; i++) {
    indices.push(Math.round(i * step));
  }
  indices.push(totalLength - 1);
  return indices;
}
