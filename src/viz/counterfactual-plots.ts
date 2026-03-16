/**
 * Counterfactual visualization plots using D3.js.
 *
 * - Grouped bar: original vs counterfactual feature values
 * - Change magnitude: horizontal bars showing direction + size of changes
 */

import * as d3 from "d3";
import type { Counterfactual } from "../engine/types.ts";
import { COLORS } from "./colors.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

const MARGIN = { top: 20, right: 30, bottom: 40, left: 130 };

/**
 * Render a grouped bar chart comparing original vs counterfactual feature values.
 */
export function renderCounterfactualComparison(
  container: HTMLElement,
  cf: Counterfactual,
  width = 600,
  height?: number
): void {
  const { changes } = cf;
  if (changes.length === 0) {
    d3.select(container).html(
      `<p style="color:${COLORS.labelText};text-align:center;padding:20px">No counterfactual changes found.</p>`
    );
    return;
  }

  const n = changes.length;
  if (!height) height = Math.max(200, n * 40 + MARGIN.top + MARGIN.bottom);

  d3.select(container).html("");

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  const features = changes.map((c) => c.feature);

  // Y scale: grouped bands
  const y0 = d3.scaleBand<string>().domain(features).range([0, h]).padding(0.25);
  const y1 = d3
    .scaleBand<string>()
    .domain(["original", "counterfactual"])
    .range([0, y0.bandwidth()])
    .padding(0.05);

  // X scale: covers all values
  const allVals = changes.flatMap((c) => [c.from, c.to]);
  const xMin = Math.min(0, ...allVals);
  const xMax = Math.max(0, ...allVals);
  const xScale = d3.scaleLinear().domain([xMin, xMax]).range([0, w]).nice();

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const colorOriginal = "#636EFA";
  const colorCF = "#EF553B";

  // Tooltip
  const tooltip = createChartTooltip(container);

  for (const change of changes) {
    const gy = y0(change.feature) ?? 0;
    const orig = change.from;
    const cf = change.to;
    const feature = change.feature;

    // Original bar
    g.append("rect")
      .attr("x", xScale(Math.min(0, orig)))
      .attr("y", gy + (y1("original") ?? 0))
      .attr("width", Math.abs(xScale(orig) - xScale(0)))
      .attr("height", y1.bandwidth())
      .attr("fill", colorOriginal)
      .attr("rx", 2)
      .style("cursor", "pointer")
      .on("mousemove", (event: MouseEvent) => {
        tooltip.show(
          event.offsetX,
          event.offsetY,
          `<span class="tt-label">${feature}</span> — Original: <span class="tt-value">${fmt(orig)}</span>, CF: <span class="tt-dim">${fmt(cf)}</span>`
        );
      })
      .on("mouseleave", () => tooltip.hide());

    // Counterfactual bar
    g.append("rect")
      .attr("x", xScale(Math.min(0, cf)))
      .attr("y", gy + (y1("counterfactual") ?? 0))
      .attr("width", Math.abs(xScale(cf) - xScale(0)))
      .attr("height", y1.bandwidth())
      .attr("fill", colorCF)
      .attr("rx", 2)
      .style("cursor", "pointer")
      .on("mousemove", (event: MouseEvent) => {
        tooltip.show(
          event.offsetX,
          event.offsetY,
          `<span class="tt-label">${feature}</span> — Original: <span class="tt-value">${fmt(orig)}</span>, CF: <span class="tt-dim">${fmt(cf)}</span>`
        );
      })
      .on("mouseleave", () => tooltip.hide());
  }

  // Y axis
  g.append("g").call(d3.axisLeft(y0)).selectAll("text").style("font-size", "11px").each(function() {
    const el = d3.select(this);
    const text = el.text();
    if (text.length > 14) el.text(text.slice(0, 14) + "…");
  });

  // X axis
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(xScale).ticks(6))
    .selectAll("text")
    .style("font-size", "10px");

  g.append("text")
    .attr("x", w / 2)
    .attr("y", h + 32)
    .attr("text-anchor", "middle")
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .text("Feature value");

  // Legend
  const legend = g.append("g").attr("transform", `translate(${w - 180},-5)`);
  legend.append("rect").attr("width", 10).attr("height", 10).attr("fill", colorOriginal);
  legend.append("text").attr("x", 14).attr("y", 9).text("Original").style("font-size", "10px").attr("fill", COLORS.axisText);
  legend.append("rect").attr("x", 80).attr("width", 10).attr("height", 10).attr("fill", colorCF);
  legend.append("text").attr("x", 94).attr("y", 9).text("Counterfactual").style("font-size", "10px").attr("fill", COLORS.axisText);
}

/**
 * Render horizontal bar chart showing change magnitude and direction per feature.
 */
export function renderCounterfactualChanges(
  container: HTMLElement,
  cf: Counterfactual,
  width = 600,
  height?: number
): void {
  const { changes } = cf;
  if (changes.length === 0) {
    d3.select(container).html(
      `<p style="color:${COLORS.labelText};text-align:center;padding:20px">No changes found.</p>`
    );
    return;
  }

  const n = changes.length;
  if (!height) height = Math.max(180, n * 28 + MARGIN.top + MARGIN.bottom);

  d3.select(container).html("");

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  // Sort by absolute change ascending
  const sorted = [...changes].sort(
    (a, b) => Math.abs(a.to - a.from) - Math.abs(b.to - b.from)
  );
  const changeVals = sorted.map((c) => c.to - c.from);

  const xExtent = d3.max(changeVals.map(Math.abs)) ?? 1;
  const xScale = d3.scaleLinear().domain([-xExtent * 1.2, xExtent * 1.2]).range([0, w]);

  const yScale = d3
    .scaleBand<string>()
    .domain(sorted.map((c) => c.feature))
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

  // Zero line
  g.append("line")
    .attr("x1", xScale(0))
    .attr("x2", xScale(0))
    .attr("y1", 0)
    .attr("y2", h)
    .attr("stroke", COLORS.gridLine);

  // Tooltip
  const tooltip = createChartTooltip(container);

  // Bars
  for (let i = 0; i < sorted.length; i++) {
    const change = changeVals[i];
    const feature = sorted[i].feature;
    const orig = sorted[i].from;
    const cfVal = sorted[i].to;
    const delta = change;

    g.append("rect")
      .attr("x", change >= 0 ? xScale(0) : xScale(change))
      .attr("y", yScale(feature) ?? 0)
      .attr("width", Math.abs(xScale(change) - xScale(0)))
      .attr("height", yScale.bandwidth())
      .attr("fill", change >= 0 ? "#00CC96" : "#EF553B")
      .attr("rx", 2)
      .style("cursor", "pointer")
      .on("mousemove", (event: MouseEvent) => {
        tooltip.show(
          event.offsetX,
          event.offsetY,
          `<span class="tt-label">${feature}</span>: <span class="tt-dim">${fmt(orig)}</span> → <span class="tt-value">${fmt(cfVal)}</span> (Δ = <span class="tt-dim">${delta >= 0 ? "+" : ""}${fmt(delta)}</span>)`
        );
      })
      .on("mouseleave", () => tooltip.hide());

    // Label
    g.append("text")
      .attr("x", change >= 0 ? xScale(change) + 4 : xScale(change) - 4)
      .attr("y", (yScale(feature) ?? 0) + yScale.bandwidth() / 2)
      .attr("dy", "0.35em")
      .attr("text-anchor", change >= 0 ? "start" : "end")
      .attr("fill", COLORS.axisText)
      .style("font-size", "10px")
      .text(`${change >= 0 ? "+" : ""}${change.toFixed(3)}`);
  }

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
    .text("Feature change needed");
}
