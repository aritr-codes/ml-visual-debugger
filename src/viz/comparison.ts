/**
 * D3 run comparison visualizations: radar chart and multi-run loss overlay.
 */

import * as d3 from "d3";
import { COLORS } from "./colors.ts";
import type { RunHistoryEntry, TrainingSnapshot } from "../engine/types.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

const RUN_COLORS = [...COLORS.classColors, "#67e8f9", "#f9a8d4", "#86efac", "#fde68a"];

// ── Radar chart ──────────────────────────────────────────────────────────────

export function renderRadarChart(
  container: HTMLDivElement,
  runs: RunHistoryEntry[],
  metricKeys: string[],
  width = 400,
  height = 400
) {
  container.innerHTML = "";
  if (runs.length === 0 || metricKeys.length === 0) return;

  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(cx, cy) - 50;
  const angleSlice = (2 * Math.PI) / metricKeys.length;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg.append("g").attr("transform", `translate(${cx},${cy})`);

  // Normalize each metric to [0, 1] across runs
  const ranges: { min: number; max: number }[] = metricKeys.map((key) => {
    const vals = runs.map((r) => r.metrics[key] ?? 0);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    return { min, max: max === min ? max + 1 : max };
  });

  const normalize = (val: number, idx: number) =>
    (val - ranges[idx].min) / (ranges[idx].max - ranges[idx].min);

  // Grid rings
  const levels = 5;
  for (let lv = 1; lv <= levels; lv++) {
    const r = (radius * lv) / levels;
    const points = metricKeys.map((_, i) => {
      const angle = angleSlice * i - Math.PI / 2;
      return `${r * Math.cos(angle)},${r * Math.sin(angle)}`;
    });
    g.append("polygon")
      .attr("points", points.join(" "))
      .attr("fill", "none")
      .attr("stroke", COLORS.gridLine)
      .attr("stroke-width", 0.5);
  }

  // Axes
  metricKeys.forEach((key, i) => {
    const angle = angleSlice * i - Math.PI / 2;
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);

    g.append("line")
      .attr("x1", 0)
      .attr("y1", 0)
      .attr("x2", x)
      .attr("y2", y)
      .attr("stroke", COLORS.gridLine)
      .attr("stroke-width", 0.5);

    g.append("text")
      .attr("x", (radius + 14) * Math.cos(angle))
      .attr("y", (radius + 14) * Math.sin(angle))
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "middle")
      .attr("font-size", 10)
      .attr("fill", COLORS.axisText)
      .text(key);
  });

  const tooltip = createChartTooltip(container);

  // Run polygons
  runs.forEach((run, ri) => {
    const color = RUN_COLORS[ri % RUN_COLORS.length];
    const points = metricKeys.map((key, i) => {
      const val = normalize(run.metrics[key] ?? 0, i);
      const r = val * radius;
      const angle = angleSlice * i - Math.PI / 2;
      return `${r * Math.cos(angle)},${r * Math.sin(angle)}`;
    });

    g.append("polygon")
      .attr("points", points.join(" "))
      .attr("fill", color)
      .attr("fill-opacity", 0.15)
      .attr("stroke", color)
      .attr("stroke-width", 1.5);

    // Dots
    metricKeys.forEach((key, i) => {
      const val = normalize(run.metrics[key] ?? 0, i);
      const r = val * radius;
      const angle = angleSlice * i - Math.PI / 2;
      const rawVal = run.metrics[key] ?? 0;
      g.append("circle")
        .attr("cx", r * Math.cos(angle))
        .attr("cy", r * Math.sin(angle))
        .attr("r", 4)
        .attr("fill", color)
        .style("cursor", "pointer")
        .on("mousemove", (event: MouseEvent) => {
          tooltip.show(
            event.offsetX,
            event.offsetY,
            `<span class="tt-dim">${key}:</span> <span class="tt-value">${fmt(rawVal)}</span>`
          );
        })
        .on("mouseleave", () => tooltip.hide());
    });
  });

  // Title
  svg
    .append("text")
    .attr("x", cx)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text("Metrics Comparison");

  // Legend
  const legend = svg
    .append("g")
    .attr("transform", `translate(10,${height - runs.length * 16 - 5})`);

  runs.forEach((run, i) => {
    const ly = i * 16;
    const color = RUN_COLORS[i % RUN_COLORS.length];
    legend
      .append("rect")
      .attr("x", 0)
      .attr("y", ly)
      .attr("width", 12)
      .attr("height", 12)
      .attr("fill", color)
      .attr("rx", 2);
    legend
      .append("text")
      .attr("x", 16)
      .attr("y", ly + 10)
      .attr("font-size", 10)
      .attr("fill", COLORS.axisText)
      .text(run.name.length > 25 ? run.name.slice(0, 22) + "..." : run.name);
  });
}

// ── Multi-run loss overlay ──────────────────────────────────────────────────

export function renderLossOverlay(
  container: HTMLDivElement,
  runs: RunHistoryEntry[],
  metricKey = "loss",
  width = 600,
  height = 300
) {
  container.innerHTML = "";
  if (runs.length === 0) return;

  const MARGIN = { top: 30, right: 20, bottom: 40, left: 55 };
  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  // Collect all snapshots
  const allSnapshots = runs.map((r) => r.result.snapshots);
  const maxIter = d3.max(allSnapshots.flat(), (s) => s.iteration) ?? 1;
  const allVals = allSnapshots
    .flat()
    .map((s) => s.metrics[metricKey])
    .filter((v) => v !== undefined);

  if (allVals.length === 0) {
    container.innerHTML =
      '<div class="text-gray-400 text-center py-8 text-sm">No matching metric found in snapshots.</div>';
    return;
  }

  const x = d3.scaleLinear().domain([0, maxIter]).range([0, w]);
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(allVals) ?? 1])
    .nice()
    .range([h, 0]);

  // Grid lines
  g.append("g")
    .attr("class", "grid")
    .call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickSize(-w)
        .tickFormat(() => "")
    )
    .selectAll("line")
    .attr("stroke", COLORS.gridLine);

  g.selectAll(".grid .domain").remove();

  // Lines
  const lineGen = d3
    .line<TrainingSnapshot>()
    .x((s) => x(s.iteration))
    .y((s) => y(s.metrics[metricKey] ?? 0))
    .curve(d3.curveMonotoneX);

  const lossTooltip = createChartTooltip(container);

  allSnapshots.forEach((snapshots, ri) => {
    const filtered = snapshots.filter(
      (s) => s.metrics[metricKey] !== undefined
    );
    if (filtered.length === 0) return;
    const color = RUN_COLORS[ri % RUN_COLORS.length];
    g.append("path")
      .datum(filtered)
      .attr("fill", "none")
      .attr("stroke", color)
      .attr("stroke-width", 1.5)
      .attr("d", lineGen);

    // Overlay circles for hover tooltips
    g.selectAll(`.dot-run-${ri}`)
      .data(filtered)
      .join("circle")
      .attr("class", `dot-run-${ri}`)
      .attr("cx", (s) => x(s.iteration))
      .attr("cy", (s) => y(s.metrics[metricKey] ?? 0))
      .attr("r", 3)
      .attr("fill", color)
      .attr("opacity", 0)
      .style("cursor", "pointer")
      .on("mousemove", (event: MouseEvent, s) => {
        lossTooltip.show(
          event.offsetX,
          event.offsetY,
          `<span class="tt-dim">Iter ${s.iteration} — ${metricKey}:</span> ` +
          `<span class="tt-value">${fmt(s.metrics[metricKey] ?? 0)}</span>`
        );
      })
      .on("mouseover", function () {
        d3.select(this).attr("opacity", 1);
      })
      .on("mouseout", function () {
        d3.select(this).attr("opacity", 0);
        lossTooltip.hide();
      });
  });

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(8))
    .selectAll("text")
    .attr("font-size", 10);

  g.append("g")
    .call(d3.axisLeft(y).ticks(5))
    .selectAll("text")
    .attr("font-size", 10);

  // Axis labels
  svg
    .append("text")
    .attr("x", MARGIN.left + w / 2)
    .attr("y", height - 5)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("fill", COLORS.axisText)
    .text("Iteration");

  svg
    .append("text")
    .attr("x", 14)
    .attr("y", MARGIN.top + h / 2)
    .attr("text-anchor", "middle")
    .attr("transform", `rotate(-90, 14, ${MARGIN.top + h / 2})`)
    .attr("font-size", 11)
    .attr("fill", COLORS.axisText)
    .text(metricKey);

  // Title
  svg
    .append("text")
    .attr("x", MARGIN.left + w / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text("Training Loss Comparison");

  // Legend
  const legend = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left + 10},${MARGIN.top + 5})`);

  runs.forEach((run, i) => {
    const ly = i * 16;
    const color = RUN_COLORS[i % RUN_COLORS.length];
    legend
      .append("line")
      .attr("x1", 0)
      .attr("y1", ly + 6)
      .attr("x2", 16)
      .attr("y2", ly + 6)
      .attr("stroke", color)
      .attr("stroke-width", 2);
    legend
      .append("text")
      .attr("x", 20)
      .attr("y", ly + 10)
      .attr("font-size", 10)
      .attr("fill", COLORS.axisText)
      .text(run.name.length > 30 ? run.name.slice(0, 27) + "..." : run.name);
  });
}
