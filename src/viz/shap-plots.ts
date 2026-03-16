/**
 * SHAP visualization plots using D3.js.
 *
 * - Beeswarm (dot) plot: feature importance with value coloring
 * - Bar plot: mean |SHAP| per feature
 * - Force plot: single-instance waterfall
 * - Dependence plot: SHAP value vs feature value scatter
 */

import * as d3 from "d3";
import { COLORS } from "./colors.ts";
import type { ShapValues } from "../engine/types.ts";
import { createChartTooltip, fmt, eduNote } from "./chart-tooltip.ts";

const MARGIN = { top: 20, right: 30, bottom: 40, left: 120 };

// ── Beeswarm Plot ───────────────────────────────────────────────────────────

/**
 * Render a SHAP beeswarm (dot) plot.
 * Each dot = one sample for one feature, positioned by SHAP value,
 * colored by feature value (low=blue, high=red).
 */
export function renderShapBeeswarm(
  container: HTMLElement,
  shapValues: ShapValues,
  featureValues: number[][], // same shape as shapValues.values (samples × features)
  width = 600,
  height?: number,
  tutorialMode?: boolean
): void {
  const { featureNames, values } = shapValues;
  const nFeatures = featureNames.length;
  const nSamples = values.length;

  if (!height) height = Math.max(250, nFeatures * 28 + MARGIN.top + MARGIN.bottom);

  d3.select(container).html("");

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  // Sort features by mean |SHAP|
  const meanAbsShap = featureNames.map((_, j) => {
    let sum = 0;
    for (let i = 0; i < nSamples; i++) sum += Math.abs(values[i][j]);
    return sum / nSamples;
  });
  const sortedIndices = meanAbsShap
    .map((v, i) => ({ v, i }))
    .sort((a, b) => a.v - b.v) // ascending so top feature is at top of y-axis
    .map((d) => d.i);

  // X scale: SHAP value range
  let xMin = Infinity, xMax = -Infinity;
  for (const row of values) {
    for (const v of row) {
      if (v < xMin) xMin = v;
      if (v > xMax) xMax = v;
    }
  }
  const xPad = (xMax - xMin) * 0.1 || 0.1;
  const xScale = d3.scaleLinear().domain([xMin - xPad, xMax + xPad]).range([0, w]);

  // Y scale: feature bands
  const yScale = d3
    .scaleBand<number>()
    .domain(sortedIndices)
    .range([0, h])
    .padding(0.15);

  // Color scale: feature value (normalized per feature)
  const colorScale = d3
    .scaleLinear<string>()
    .domain([0, 1])
    .range([COLORS.shapNegative, COLORS.shapPositive])
    .clamp(true);

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  // Zero line
  g.append("line")
    .attr("x1", xScale(0))
    .attr("x2", xScale(0))
    .attr("y1", 0)
    .attr("y2", h)
    .attr("stroke", COLORS.gridLine)
    .attr("stroke-dasharray", "3,3");

  // Tooltip
  const tooltip = createChartTooltip(container);

  // Dots
  for (const fIdx of sortedIndices) {
    // Normalize feature values for coloring
    const fVals = featureValues.map((row) => row[fIdx]);
    const fMin = Math.min(...fVals);
    const fMax = Math.max(...fVals);
    const fRange = fMax - fMin || 1;

    const bandCenter = (yScale(fIdx) ?? 0) + yScale.bandwidth() / 2;
    const jitterRange = yScale.bandwidth() * 0.35;

    for (let i = 0; i < nSamples; i++) {
      const shapVal = values[i][fIdx];
      const featureVal = fVals[i];
      const normVal = (featureVal - fMin) / fRange;
      // Jitter y to avoid overlap (deterministic based on index)
      const jitter = ((i % 7) - 3) / 3 * jitterRange;
      const feature = featureNames[fIdx];

      g.append("circle")
        .attr("cx", xScale(shapVal))
        .attr("cy", bandCenter + jitter)
        .attr("r", 2.5)
        .attr("fill", colorScale(normVal))
        .attr("opacity", 0.7)
        .style("cursor", "pointer")
        .on("mousemove", (event: MouseEvent) => {
          tooltip.show(
            event.offsetX,
            event.offsetY,
            `<span class="tt-label">${feature}</span> — SHAP: <span class="tt-value">${fmt(shapVal)}</span>, Value: <span class="tt-dim">${fmt(featureVal)}</span>` +
            eduNote(tutorialMode ?? false, "Each dot = one prediction. Color = feature value (blue=low, red=high).")
          );
        })
        .on("mouseleave", () => tooltip.hide());
    }
  }

  // Y axis: feature names
  const yAxis = d3.axisLeft(yScale).tickFormat((d) => {
    const name = featureNames[d as number];
    return name.length > 14 ? name.slice(0, 14) + "…" : name;
  });
  g.append("g").call(yAxis).selectAll("text").style("font-size", "11px");

  // X axis
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(xScale).ticks(6))
    .selectAll("text")
    .style("font-size", "10px");

  // X label
  g.append("text")
    .attr("x", w / 2)
    .attr("y", h + 32)
    .attr("text-anchor", "middle")
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .text("SHAP value (impact on model output)");

  // Color legend
  const legendWidth = 100;
  const legendHeight = 8;
  const legendX = w - legendWidth - 10;
  const legendY = -10;

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient").attr("id", "shap-color-grad");
  gradient.append("stop").attr("offset", "0%").attr("stop-color", COLORS.shapNegative);
  gradient.append("stop").attr("offset", "100%").attr("stop-color", COLORS.shapPositive);

  const legend = g.append("g").attr("transform", `translate(${legendX},${legendY})`);
  legend
    .append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .attr("fill", "url(#shap-color-grad)")
    .attr("rx", 2);
  legend.append("text").attr("x", 0).attr("y", -2).text("Low").style("font-size", "9px").attr("fill", COLORS.labelText);
  legend.append("text").attr("x", legendWidth).attr("y", -2).attr("text-anchor", "end").text("High").style("font-size", "9px").attr("fill", COLORS.labelText);
  legend.append("text").attr("x", legendWidth / 2).attr("y", -2).attr("text-anchor", "middle").text("Feature value").style("font-size", "9px").attr("fill", COLORS.labelText);
}

// ── Bar Plot ────────────────────────────────────────────────────────────────

/**
 * Render a SHAP bar plot: mean |SHAP value| per feature.
 */
export function renderShapBar(
  container: HTMLElement,
  shapValues: ShapValues,
  width = 600,
  height?: number
): void {
  const { featureNames, values } = shapValues;
  const nFeatures = featureNames.length;
  const nSamples = values.length;

  if (!height) height = Math.max(200, nFeatures * 24 + MARGIN.top + MARGIN.bottom);

  d3.select(container).html("");

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  // Mean |SHAP| per feature
  const meanAbsShap = featureNames.map((name, j) => {
    let sum = 0;
    for (let i = 0; i < nSamples; i++) sum += Math.abs(values[i][j]);
    return { name, value: sum / nSamples, idx: j };
  });
  meanAbsShap.sort((a, b) => a.value - b.value); // ascending

  const xScale = d3
    .scaleLinear()
    .domain([0, d3.max(meanAbsShap, (d) => d.value) ?? 1])
    .range([0, w])
    .nice();

  const yScale = d3
    .scaleBand<string>()
    .domain(meanAbsShap.map((d) => d.name))
    .range([0, h])
    .padding(0.2);

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  // Tooltip
  const tooltip = createChartTooltip(container);

  g.selectAll("rect")
    .data(meanAbsShap)
    .join("rect")
    .attr("x", 0)
    .attr("y", (d) => yScale(d.name) ?? 0)
    .attr("width", (d) => xScale(d.value))
    .attr("height", yScale.bandwidth())
    .attr("fill", COLORS.shapPositive)
    .attr("rx", 2)
    .style("cursor", "pointer")
    .on("mousemove", (event: MouseEvent, d) => {
      tooltip.show(
        event.offsetX,
        event.offsetY,
        `<span class="tt-label">${d.name}</span> — Mean |SHAP|: <span class="tt-value">${fmt(d.value)}</span>`
      );
    })
    .on("mouseleave", () => tooltip.hide());

  // Y axis
  g.append("g").call(d3.axisLeft(yScale)).selectAll("text").style("font-size", "11px").each(function() {
    const el = d3.select(this);
    const text = el.text();
    if (text.length > 14) el.text(text.slice(0, 14) + "…");
  });

  // X axis
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(xScale).ticks(5))
    .selectAll("text")
    .style("font-size", "10px");

  g.append("text")
    .attr("x", w / 2)
    .attr("y", h + 32)
    .attr("text-anchor", "middle")
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .text("mean(|SHAP value|)");
}

// ── Force Plot ──────────────────────────────────────────────────────────────

/**
 * Render a SHAP force (waterfall) plot for a single instance.
 * Shows how each feature pushes the prediction from the base value.
 */
export function renderShapForce(
  container: HTMLElement,
  shapValues: number[], // SHAP values for one instance
  featureNames: string[],
  featureValuesRow: number[], // feature values for this instance
  baseValue: number,
  width = 700,
  height = 120
): void {
  d3.select(container).html("");

  const FORCE_MARGIN = { top: 30, right: 20, bottom: 30, left: 20 };
  const w = width - FORCE_MARGIN.left - FORCE_MARGIN.right;
  const h = height - FORCE_MARGIN.top - FORCE_MARGIN.bottom;

  // Sort features by SHAP value (positive first descending, then negative ascending)
  const indexed = shapValues.map((v, i) => ({ v, i }));
  const positive = indexed.filter((d) => d.v >= 0).sort((a, b) => b.v - a.v);
  const negative = indexed.filter((d) => d.v < 0).sort((a, b) => a.v - b.v);
  const sorted = [...positive, ...negative];

  const prediction = baseValue + shapValues.reduce((a, b) => a + b, 0);

  // X scale
  let cumMin = baseValue, cumMax = baseValue;
  let cum = baseValue;
  for (const { v } of sorted) {
    cum += v;
    if (cum < cumMin) cumMin = cum;
    if (cum > cumMax) cumMax = cum;
  }
  const xPad = (cumMax - cumMin) * 0.1 || 0.1;
  const xScale = d3.scaleLinear().domain([cumMin - xPad, cumMax + xPad]).range([0, w]);

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${FORCE_MARGIN.left},${FORCE_MARGIN.top})`);

  const barHeight = Math.min(24, h * 0.6);
  const barY = (h - barHeight) / 2;

  // Tooltip
  const tooltip = createChartTooltip(container);

  // Draw stacked bars
  let x = baseValue;
  for (const { v, i } of sorted) {
    const x0 = xScale(x);
    const x1 = xScale(x + v);
    const barX = Math.min(x0, x1);
    const barW = Math.abs(x1 - x0);
    const feature = featureNames[i];
    const contribution = v;

    if (barW > 1) {
      g.append("rect")
        .attr("x", barX)
        .attr("y", barY)
        .attr("width", barW)
        .attr("height", barHeight)
        .attr("fill", v >= 0 ? COLORS.shapPositive : COLORS.shapNegative)
        .attr("opacity", 0.7)
        .style("cursor", "pointer")
        .on("mousemove", (event: MouseEvent) => {
          tooltip.show(
            event.offsetX,
            event.offsetY,
            `<span class="tt-label">${feature}</span>: <span class="tt-value">${fmt(contribution)}</span>`
          );
        })
        .on("mouseleave", () => tooltip.hide());

      // Label if wide enough
      if (barW > 30) {
        g.append("text")
          .attr("x", barX + barW / 2)
          .attr("y", barY - 3)
          .attr("text-anchor", "middle")
          .attr("fill", COLORS.axisText)
          .style("font-size", "9px")
          .text(`${featureNames[i]}=${featureValuesRow[i].toFixed(2)}`);
      }
    }

    x += v;
  }

  // Base value marker
  g.append("text")
    .attr("x", xScale(baseValue))
    .attr("y", barY + barHeight + 14)
    .attr("text-anchor", "middle")
    .attr("fill", COLORS.labelText)
    .style("font-size", "10px")
    .text(`E[f(x)] = ${baseValue.toFixed(3)}`);

  // Prediction marker
  g.append("text")
    .attr("x", xScale(prediction))
    .attr("y", barY - 6)
    .attr("text-anchor", "middle")
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .style("font-weight", "bold")
    .text(`f(x) = ${prediction.toFixed(3)}`);

  // X axis
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(xScale).ticks(6))
    .selectAll("text")
    .style("font-size", "9px");
}

// ── Dependence Plot ─────────────────────────────────────────────────────────

/**
 * SHAP dependence plot: scatter of feature value vs SHAP value,
 * colored by an interaction feature (auto-selected as highest correlation).
 */
export function renderShapDependence(
  container: HTMLElement,
  shapValues: ShapValues,
  featureValues: number[][],
  featureIdx: number,
  width = 500,
  height = 350
): void {
  const { featureNames, values } = shapValues;
  const nSamples = values.length;

  d3.select(container).html("");

  const DEP_MARGIN = { top: 20, right: 80, bottom: 40, left: 60 };
  const w = width - DEP_MARGIN.left - DEP_MARGIN.right;
  const h = height - DEP_MARGIN.top - DEP_MARGIN.bottom;

  const xVals = featureValues.map((row) => row[featureIdx]);
  const yVals = values.map((row) => row[featureIdx]);

  // Auto-select interaction feature: highest |correlation| with SHAP values
  let bestCorr = -1;
  let interIdx = featureIdx === 0 ? 1 : 0;
  for (let j = 0; j < featureNames.length; j++) {
    if (j === featureIdx) continue;
    const fVals = featureValues.map((row) => row[j]);
    const corr = Math.abs(pearsonCorr(yVals, fVals));
    if (corr > bestCorr) {
      bestCorr = corr;
      interIdx = j;
    }
  }

  const interVals = featureValues.map((row) => row[interIdx]);
  const interMin = Math.min(...interVals);
  const interMax = Math.max(...interVals);
  const interRange = interMax - interMin || 1;

  const colorScale = d3
    .scaleLinear<string>()
    .domain([0, 1])
    .range([COLORS.shapNegative, COLORS.shapPositive]);

  const xScale = d3.scaleLinear().domain(d3.extent(xVals) as [number, number]).range([0, w]).nice();
  const yScale = d3.scaleLinear().domain(d3.extent(yVals) as [number, number]).range([h, 0]).nice();

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${DEP_MARGIN.left},${DEP_MARGIN.top})`);

  // Zero line
  if (yScale.domain()[0] <= 0 && yScale.domain()[1] >= 0) {
    g.append("line")
      .attr("x1", 0)
      .attr("x2", w)
      .attr("y1", yScale(0))
      .attr("y2", yScale(0))
      .attr("stroke", COLORS.gridLine)
      .attr("stroke-dasharray", "3,3");
  }

  // Tooltip
  const tooltip = createChartTooltip(container);

  const feature = featureNames[featureIdx];

  // Dots
  for (let i = 0; i < nSamples; i++) {
    const normInter = (interVals[i] - interMin) / interRange;
    const featureVal = xVals[i];
    const shapVal = yVals[i];

    g.append("circle")
      .attr("cx", xScale(featureVal))
      .attr("cy", yScale(shapVal))
      .attr("r", 3)
      .attr("fill", colorScale(normInter))
      .attr("opacity", 0.7)
      .style("cursor", "pointer")
      .on("mousemove", (event: MouseEvent) => {
        tooltip.show(
          event.offsetX,
          event.offsetY,
          `<span class="tt-label">${feature}</span>: <span class="tt-dim">${fmt(featureVal)}</span> — SHAP: <span class="tt-value">${fmt(shapVal)}</span>`
        );
      })
      .on("mouseleave", () => tooltip.hide());
  }

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(xScale).ticks(6));
  g.append("g").call(d3.axisLeft(yScale).ticks(6));

  // Labels
  g.append("text")
    .attr("x", w / 2)
    .attr("y", h + 32)
    .attr("text-anchor", "middle")
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .text(featureNames[featureIdx]);

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -h / 2)
    .attr("y", -45)
    .attr("text-anchor", "middle")
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .text(`SHAP value for ${featureNames[featureIdx]}`);

  // Interaction legend
  const legendX = w + 10;
  g.append("text")
    .attr("x", legendX)
    .attr("y", 0)
    .attr("fill", COLORS.labelText)
    .style("font-size", "9px")
    .text(featureNames[interIdx]);

  const legendGrad = svg.append("defs").append("linearGradient")
    .attr("id", "dep-color-grad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");
  legendGrad.append("stop").attr("offset", "0%").attr("stop-color", COLORS.shapNegative);
  legendGrad.append("stop").attr("offset", "100%").attr("stop-color", COLORS.shapPositive);

  g.append("rect")
    .attr("x", legendX)
    .attr("y", 10)
    .attr("width", 10)
    .attr("height", 60)
    .attr("fill", "url(#dep-color-grad)");
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function pearsonCorr(a: number[], b: number[]): number {
  const n = a.length;
  let sumA = 0, sumB = 0;
  for (let i = 0; i < n; i++) { sumA += a[i]; sumB += b[i]; }
  const mA = sumA / n, mB = sumB / n;
  let num = 0, dA = 0, dB = 0;
  for (let i = 0; i < n; i++) {
    const dx = a[i] - mA, dy = b[i] - mB;
    num += dx * dy; dA += dx * dx; dB += dy * dy;
  }
  const denom = Math.sqrt(dA * dB);
  return denom === 0 ? 0 : num / denom;
}
