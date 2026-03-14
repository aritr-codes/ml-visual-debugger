import * as d3 from "d3";
import { COLORS } from "./colors.ts";
import type { TrainingSnapshot } from "../engine/types.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

const MARGIN = { top: 30, right: 20, bottom: 40, left: 60 };

/**
 * Render a loss curve (and optionally other metrics) as an SVG line chart.
 * Port of core/viz/loss.py.
 */
export function renderLossChart(
  container: HTMLElement,
  snapshots: TrainingSnapshot[],
  width = 500,
  height = 300,
  earlyStopEpoch?: number
): void {
  if (snapshots.length === 0) return;

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  const iterations = snapshots.map((s) => s.iteration);

  // Collect all metric keys
  const metricKeys = new Set<string>();
  for (const s of snapshots) {
    for (const k of Object.keys(s.metrics)) metricKeys.add(k);
  }

  const svg = d3.select(container)
    .html("")
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg.append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const x = d3.scaleLinear()
    .domain(d3.extent(iterations) as [number, number])
    .range([0, w]);

  const allValues = snapshots.flatMap((s) => Object.values(s.metrics));
  const y = d3.scaleLinear()
    .domain([0, d3.max(allValues)! * 1.1])
    .nice()
    .range([h, 0]);

  // Grid lines
  g.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).ticks(5).tickSize(-w).tickFormat(() => ""))
    .selectAll("line")
    .attr("stroke", COLORS.gridLine)
    .attr("stroke-dasharray", "2,2");
  g.selectAll(".grid .domain").remove();

  // Metric lines
  const lineColors: Record<string, string> = {
    loss: COLORS.trainLoss,
    accuracy: "#0877bd",
    r2: "#00cc96",
    margin_width: "#ab63fa",
  };

  const metricArray = [...metricKeys];
  for (const metric of metricArray) {
    const values = snapshots.map((s) => s.metrics[metric] ?? 0);
    const line = d3.line<number>()
      .x((_, i) => x(iterations[i]))
      .y((d) => y(d))
      .curve(d3.curveMonotoneX);

    g.append("path")
      .datum(values)
      .attr("fill", "none")
      .attr("stroke", lineColors[metric] ?? COLORS.labelText)
      .attr("stroke-width", 2)
      .attr("d", line);
  }

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(6))
    .selectAll("text").style("font-size", "10px");

  g.append("g")
    .call(d3.axisLeft(y).ticks(5))
    .selectAll("text").style("font-size", "10px");

  // Labels
  svg.append("text")
    .attr("x", MARGIN.left + w / 2)
    .attr("y", height - 4)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Iteration");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(MARGIN.top + h / 2))
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Value");

  svg.append("text")
    .attr("x", MARGIN.left + w / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .style("font-weight", "bold")
    .text("Training Metrics");

  // Legend
  const legend = g.append("g")
    .attr("transform", `translate(${w - 100}, 0)`);

  metricArray.forEach((metric, i) => {
    const item = legend.append("g")
      .attr("transform", `translate(0, ${i * 18})`);
    item.append("rect")
      .attr("width", 12).attr("height", 12)
      .attr("fill", lineColors[metric] ?? COLORS.labelText);
    item.append("text")
      .attr("x", 16).attr("y", 10)
      .style("font-size", "10px")
      .text(metric);
  });

  // Tooltip overlay circles
  const tooltip = createChartTooltip(container);

  for (const metric of metricArray) {
    g.selectAll(null)
      .data(snapshots.map((s, i) => ({ val: s.metrics[metric] ?? 0, idx: i })))
      .enter()
      .append("circle")
      .attr("cx", (d) => x(iterations[d.idx]))
      .attr("cy", (d) => y(d.val))
      .attr("r", 6)
      .attr("fill", "transparent")
      .attr("cursor", "crosshair")
      .on("mouseenter", (event: MouseEvent, d: { val: number; idx: number }) => {
        const iter = iterations[d.idx];
        const lines = metricArray.map(
          (m) => `<div><span class="tt-label">${m}:</span> <span class="tt-value">${fmt(snapshots[d.idx].metrics[m] ?? 0)}</span></div>`
        );
        tooltip.show(event.offsetX, event.offsetY,
          `<div class="tt-label">Epoch ${iter}</div>${lines.join("")}`
        );
      })
      .on("mousemove", (event: MouseEvent) => tooltip.show(event.offsetX, event.offsetY))
      .on("mouseleave", () => tooltip.hide());
  }

  // Early stop marker
  if (earlyStopEpoch !== undefined) {
    const stopX = x(earlyStopEpoch);
    g.append("line")
      .attr("x1", stopX)
      .attr("y1", 0)
      .attr("x2", stopX)
      .attr("y2", h)
      .attr("stroke", "#ef4444")
      .attr("stroke-dasharray", "6,3")
      .attr("stroke-width", 1.5);

    g.append("text")
      .attr("x", stopX + 4)
      .attr("y", 12)
      .attr("font-size", 9)
      .attr("fill", "#ef4444")
      .text(`Early stop (epoch ${earlyStopEpoch})`);
  }
}

/**
 * Render coefficient evolution chart.
 * Shows how each weight changes over training.
 */
export function renderCoefficientChart(
  container: HTMLElement,
  snapshots: TrainingSnapshot[],
  featureNames: string[],
  width = 500,
  height = 300
): void {
  if (snapshots.length === 0) return;

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  // Extract coefficients — handle both flat array and 2D array
  const coefSeries: number[][] = []; // [feature_idx][snapshot_idx]
  const sample = snapshots[0].parameters.coef;
  const is2D = Array.isArray(sample) && Array.isArray(sample[0]);
  const coefRow = is2D ? (sample as number[][])[0] : (sample as number[]);
  const nFeatures = coefRow.length;

  for (let j = 0; j < nFeatures; j++) {
    coefSeries.push(
      snapshots.map((s) => {
        const c = s.parameters.coef;
        const row = Array.isArray(c) && Array.isArray(c[0]) ? (c as number[][])[0] : (c as number[]);
        return row[j];
      })
    );
  }

  const iterations = snapshots.map((s) => s.iteration);
  const allVals = coefSeries.flat();

  const svg = d3.select(container)
    .html("")
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg.append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const x = d3.scaleLinear()
    .domain(d3.extent(iterations) as [number, number])
    .range([0, w]);

  const yExtent = d3.extent(allVals) as [number, number];
  const yPad = (yExtent[1] - yExtent[0]) * 0.1 || 0.1;
  const y = d3.scaleLinear()
    .domain([yExtent[0] - yPad, yExtent[1] + yPad])
    .range([h, 0]);

  const colors = ["#636EFA", "#EF553B", "#00CC96", "#AB63FA", "#FFA15A", "#19D3F3", "#FF6692"];

  for (let j = 0; j < nFeatures; j++) {
    const line = d3.line<number>()
      .x((_, i) => x(iterations[i]))
      .y((d) => y(d))
      .curve(d3.curveMonotoneX);

    g.append("path")
      .datum(coefSeries[j])
      .attr("fill", "none")
      .attr("stroke", colors[j % colors.length])
      .attr("stroke-width", 2)
      .attr("d", line);
  }

  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(6)).selectAll("text").style("font-size", "10px");
  g.append("g").call(d3.axisLeft(y).ticks(5)).selectAll("text").style("font-size", "10px");

  svg.append("text").attr("x", MARGIN.left + w / 2).attr("y", 16).attr("text-anchor", "middle").style("font-size", "12px").style("font-weight", "bold").text("Coefficient Evolution");

  // Legend
  const legend = g.append("g").attr("transform", `translate(${w - 120}, 0)`);
  for (let j = 0; j < Math.min(nFeatures, 7); j++) {
    const name = featureNames[j] ?? `Coef ${j}`;
    const item = legend.append("g").attr("transform", `translate(0, ${j * 16})`);
    item.append("rect").attr("width", 10).attr("height", 10).attr("fill", colors[j % colors.length]);
    item.append("text").attr("x", 14).attr("y", 9).style("font-size", "9px").text(name.length > 12 ? name.slice(0, 12) + "…" : name);
  }

  // Tooltip overlay circles
  const coefTooltip = createChartTooltip(container);

  for (let j = 0; j < nFeatures; j++) {
    const featureName = featureNames[j] ?? `Coef ${j}`;
    g.selectAll(null)
      .data(snapshots.map((_s, i) => ({ val: coefSeries[j][i], idx: i })))
      .enter()
      .append("circle")
      .attr("cx", (d) => x(iterations[d.idx]))
      .attr("cy", (d) => y(d.val))
      .attr("r", 6)
      .attr("fill", "transparent")
      .attr("cursor", "crosshair")
      .on("mouseenter", (event: MouseEvent, d: { val: number; idx: number }) => {
        const iter = iterations[d.idx];
        coefTooltip.show(event.offsetX, event.offsetY,
          `<div class="tt-label">Epoch ${iter}</div>` +
          `<div><span class="tt-label">${featureName}:</span> <span class="tt-value">${fmt(d.val)}</span></div>`
        );
      })
      .on("mousemove", (event: MouseEvent) => coefTooltip.show(event.offsetX, event.offsetY))
      .on("mouseleave", () => coefTooltip.hide());
  }
}
