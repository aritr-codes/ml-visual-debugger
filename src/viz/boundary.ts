import * as d3 from "d3";
import { heatmapColorScale, COLORS, sampleIndices } from "./colors.ts";
import { dot } from "../engine/math.ts";
import type { TrainingSnapshot } from "../engine/types.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

/**
 * Decision boundary heatmap rendered on Canvas + SVG data point overlay.
 * Port of core/viz/boundary.py — uses Canvas for the heatmap (performance)
 * and SVG circles for interactive data points.
 */

interface BoundaryConfig {
  width: number;
  height: number;
  resolution: number;
  featureX: number;
  featureY: number;
  featureNameX: string;
  featureNameY: string;
  padding: number;
}

const DEFAULT_CONFIG: BoundaryConfig = {
  width: 500,
  height: 400,
  resolution: 80,
  featureX: 0,
  featureY: 1,
  featureNameX: "Feature 1",
  featureNameY: "Feature 2",
  padding: 0.5,
};

const MARGIN = { top: 20, right: 20, bottom: 40, left: 50 };

/**
 * Render decision boundary for a linear model (coef/intercept snapshot).
 * Uses Canvas for heatmap, SVG for data points and axes.
 */
export function renderBoundary(
  container: HTMLElement,
  snapshot: TrainingSnapshot,
  XTrain: number[][],
  yTrain: number[],
  config: Partial<BoundaryConfig> = {}
): void {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const { width, height, resolution, featureX, featureY, padding } = cfg;

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  // Extract coef/intercept
  const coefRaw = snapshot.parameters.coef as number[] | number[][];
  const interceptRaw = snapshot.parameters.intercept as number | number[];

  // Normalize to 2D coef array and 1D intercept array
  const coef = Array.isArray(coefRaw[0]) ? (coefRaw as number[][]) : [coefRaw as number[]];
  const intercept = Array.isArray(interceptRaw) ? (interceptRaw as number[]) : [interceptRaw];
  const isBinary = coef.length === 1;

  // Compute data ranges
  const xVals = XTrain.map((r) => r[featureX]);
  const yVals = XTrain.map((r) => r[featureY]);
  const xMin = Math.min(...xVals) - padding;
  const xMax = Math.max(...xVals) + padding;
  const yMin = Math.min(...yVals) - padding;
  const yMax = Math.max(...yVals) + padding;

  const xScale = d3.scaleLinear().domain([xMin, xMax]).range([0, w]);
  const yScale = d3.scaleLinear().domain([yMin, yMax]).range([h, 0]);

  // Clear container
  d3.select(container).html("");

  // Create Canvas for heatmap
  const canvas = d3.select(container)
    .append("canvas")
    .attr("width", w)
    .attr("height", h)
    .style("position", "absolute")
    .style("left", `${MARGIN.left}px`)
    .style("top", `${MARGIN.top}px`);

  const ctx = canvas.node()!.getContext("2d")!;
  const colorScale = heatmapColorScale();

  // Compute heatmap
  const nFeatures = XTrain[0].length;
  const imgData = ctx.createImageData(resolution, resolution);

  for (let iy = 0; iy < resolution; iy++) {
    for (let ix = 0; ix < resolution; ix++) {
      const gx = xMin + (ix / (resolution - 1)) * (xMax - xMin);
      const gy = yMax - (iy / (resolution - 1)) * (yMax - yMin); // flip y

      // Build point (zeros for non-selected features)
      const point = new Array(nFeatures).fill(0);
      point[featureX] = gx;
      point[featureY] = gy;

      let value: number;
      if (isBinary) {
        // Decision function value → map to [-1, 1]
        const decision = dot(coef[0], point) + intercept[0];
        value = Math.tanh(decision); // compress to [-1, 1]
      } else {
        // Multiclass: argmax class → map to [-1, 1]
        const scores = coef.map((w, c) => dot(w, point) + intercept[c]);
        const maxIdx = scores.indexOf(Math.max(...scores));
        value = (maxIdx / (coef.length - 1)) * 2 - 1; // map class to [-1, 1]
      }

      const color = d3.color(colorScale(value))!;
      const idx = (iy * resolution + ix) * 4;
      imgData.data[idx] = (color as d3.RGBColor).r;
      imgData.data[idx + 1] = (color as d3.RGBColor).g;
      imgData.data[idx + 2] = (color as d3.RGBColor).b;
      imgData.data[idx + 3] = 180; // semi-transparent
    }
  }

  // Draw scaled heatmap
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = resolution;
  tempCanvas.height = resolution;
  tempCanvas.getContext("2d")!.putImageData(imgData, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tempCanvas, 0, 0, w, h);

  // SVG overlay for data points + axes
  const svg = d3.select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("position", "absolute")
    .style("left", "0")
    .style("top", "0");

  const g = svg.append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  // Data points
  const classes = [...new Set(yTrain)].sort((a, b) => a - b);
  const classColor = (c: number) => COLORS.classColors[classes.indexOf(c) % COLORS.classColors.length];

  // Compute predictions for tooltip
  const predictions = XTrain.map((row) => {
    if (isBinary) {
      const decision = dot(coef[0], row) + intercept[0];
      return decision >= 0 ? classes[classes.length - 1] : classes[0];
    } else {
      const scores = coef.map((w, c) => dot(w, row) + intercept[c]);
      return classes[scores.indexOf(Math.max(...scores))];
    }
  });

  const tooltip = createChartTooltip(container);

  const sampled = sampleIndices(XTrain.length);
  const XSampled = sampled.map(i => XTrain[i]);
  const ySampled = sampled.map(i => yTrain[i]);

  g.selectAll("circle")
    .data(XSampled)
    .join("circle")
    .attr("cx", (row) => xScale(row[featureX]))
    .attr("cy", (row) => yScale(row[featureY]))
    .attr("r", 4)
    .attr("fill", (_, i) => classColor(ySampled[i]))
    .attr("stroke", COLORS.background)
    .attr("stroke-width", 1)
    .attr("opacity", 0.85)
    .on("mousemove", (event: MouseEvent, row) => {
      const i = XSampled.indexOf(row);
      const origIdx = sampled[i];
      tooltip.show(
        event.offsetX,
        event.offsetY,
        `<span class="tt-label">Point (${fmt(row[featureX])}, ${fmt(row[featureY])})</span>` +
        ` — <span class="tt-dim">True:</span> <span class="tt-value">${ySampled[i]}</span>` +
        `, <span class="tt-dim">Predicted:</span> <span class="tt-value">${predictions[origIdx]}</span>`
      );
    })
    .on("mouseleave", () => tooltip.hide());

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(xScale).ticks(6))
    .selectAll("text").style("font-size", "10px");

  g.append("g")
    .call(d3.axisLeft(yScale).ticks(6))
    .selectAll("text").style("font-size", "10px");

  // Axis labels
  svg.append("text")
    .attr("x", MARGIN.left + w / 2)
    .attr("y", height - 4)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text(cfg.featureNameX);

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(MARGIN.top + h / 2))
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text(cfg.featureNameY);

  // Metrics annotation
  const metrics = snapshot.metrics;
  const metricText = Object.entries(metrics)
    .map(([k, v]) => `${k}: ${v.toFixed(4)}`)
    .join(" | ");
  svg.append("text")
    .attr("x", MARGIN.left + w / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .style("font-weight", "bold")
    .text(`Iteration ${snapshot.iteration} | ${metricText}`);

  // Set container to relative positioning
  (container as HTMLElement).style.position = "relative";
  (container as HTMLElement).style.width = `${width}px`;
  (container as HTMLElement).style.height = `${height}px`;
}

/**
 * Render boundary for a general model (uses model.predict).
 * For non-linear models (trees, ensemble, MLP, KNN).
 */
export function renderModelBoundary(
  container: HTMLElement,
  predict: (X: number[][]) => number[],
  XTrain: number[][],
  yTrain: number[],
  iteration: number,
  metrics: Record<string, number>,
  config: Partial<BoundaryConfig> = {}
): void {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const { width, height, resolution, featureX, featureY, padding } = cfg;
  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  const xVals = XTrain.map((r) => r[featureX]);
  const yVals = XTrain.map((r) => r[featureY]);
  const xMin = Math.min(...xVals) - padding;
  const xMax = Math.max(...xVals) + padding;
  const yMin = Math.min(...yVals) - padding;
  const yMax = Math.max(...yVals) + padding;

  const xScale = d3.scaleLinear().domain([xMin, xMax]).range([0, w]);
  const yScale = d3.scaleLinear().domain([yMin, yMax]).range([h, 0]);

  d3.select(container).html("");

  // Build grid points
  const nFeatures = XTrain[0].length;
  const gridPoints: number[][] = [];
  const xMeans = new Array(nFeatures).fill(0);
  for (let j = 0; j < nFeatures; j++) {
    xMeans[j] = XTrain.reduce((s, r) => s + r[j], 0) / XTrain.length;
  }

  for (let iy = 0; iy < resolution; iy++) {
    for (let ix = 0; ix < resolution; ix++) {
      const gx = xMin + (ix / (resolution - 1)) * (xMax - xMin);
      const gy = yMax - (iy / (resolution - 1)) * (yMax - yMin);
      const point = [...xMeans];
      point[featureX] = gx;
      point[featureY] = gy;
      gridPoints.push(point);
    }
  }

  const predictions = predict(gridPoints);
  const classes = [...new Set(yTrain)].sort((a, b) => a - b);

  // Canvas heatmap
  const canvas = d3.select(container)
    .append("canvas")
    .attr("width", w)
    .attr("height", h)
    .style("position", "absolute")
    .style("left", `${MARGIN.left}px`)
    .style("top", `${MARGIN.top}px`);

  const ctx = canvas.node()!.getContext("2d")!;
  const colorScale = heatmapColorScale();
  const imgData = ctx.createImageData(resolution, resolution);

  for (let i = 0; i < predictions.length; i++) {
    const classIdx = classes.indexOf(predictions[i]);
    const value = classes.length <= 2
      ? (classIdx === 0 ? -1 : 1)
      : (classIdx / (classes.length - 1)) * 2 - 1;

    const color = d3.color(colorScale(value))! as d3.RGBColor;
    const idx = i * 4;
    imgData.data[idx] = color.r;
    imgData.data[idx + 1] = color.g;
    imgData.data[idx + 2] = color.b;
    imgData.data[idx + 3] = 180;
  }

  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = resolution;
  tempCanvas.height = resolution;
  tempCanvas.getContext("2d")!.putImageData(imgData, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tempCanvas, 0, 0, w, h);

  // SVG overlay
  const svg = d3.select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("position", "absolute")
    .style("left", "0")
    .style("top", "0");

  const g = svg.append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const classColor = (c: number) => COLORS.classColors[classes.indexOf(c) % COLORS.classColors.length];

  // Compute predictions per point for tooltip
  const pointPredictions = predict(XTrain);
  const tooltip2 = createChartTooltip(container);

  const sampled2 = sampleIndices(XTrain.length);
  const XSampled2 = sampled2.map(i => XTrain[i]);
  const ySampled2 = sampled2.map(i => yTrain[i]);

  g.selectAll("circle")
    .data(XSampled2)
    .join("circle")
    .attr("cx", (row) => xScale(row[featureX]))
    .attr("cy", (row) => yScale(row[featureY]))
    .attr("r", 4)
    .attr("fill", (_, i) => classColor(ySampled2[i]))
    .attr("stroke", COLORS.background)
    .attr("stroke-width", 1)
    .attr("opacity", 0.85)
    .on("mousemove", (event: MouseEvent, row) => {
      const i = XSampled2.indexOf(row);
      const origIdx = sampled2[i];
      tooltip2.show(
        event.offsetX,
        event.offsetY,
        `<span class="tt-label">Point (${fmt(row[featureX])}, ${fmt(row[featureY])})</span>` +
        ` — <span class="tt-dim">True:</span> <span class="tt-value">${ySampled2[i]}</span>` +
        `, <span class="tt-dim">Predicted:</span> <span class="tt-value">${pointPredictions[origIdx]}</span>`
      );
    })
    .on("mouseleave", () => tooltip2.hide());

  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(xScale).ticks(6)).selectAll("text").style("font-size", "10px");
  g.append("g").call(d3.axisLeft(yScale).ticks(6)).selectAll("text").style("font-size", "10px");

  svg.append("text").attr("x", MARGIN.left + w / 2).attr("y", height - 4).attr("text-anchor", "middle").style("font-size", "11px").text(cfg.featureNameX);
  svg.append("text").attr("transform", "rotate(-90)").attr("x", -(MARGIN.top + h / 2)).attr("y", 14).attr("text-anchor", "middle").style("font-size", "11px").text(cfg.featureNameY);

  const metricText = Object.entries(metrics).map(([k, v]) => `${k}: ${v.toFixed(4)}`).join(" | ");
  svg.append("text").attr("x", MARGIN.left + w / 2).attr("y", 14).attr("text-anchor", "middle").style("font-size", "11px").style("font-weight", "bold").text(`Iteration ${iteration} | ${metricText}`);

  (container as HTMLElement).style.position = "relative";
  (container as HTMLElement).style.width = `${width}px`;
  (container as HTMLElement).style.height = `${height}px`;
}
