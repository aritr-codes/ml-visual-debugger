/**
 * LIME visualization plots using D3.js.
 *
 * - Horizontal bar chart of feature contributions
 * - Local model fidelity indicator
 */

import * as d3 from "d3";
import { COLORS } from "./colors.ts";
import type { LimeExplanation } from "../engine/types.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

const MARGIN = { top: 20, right: 40, bottom: 40, left: 140 };

/**
 * Render a horizontal bar chart of LIME feature weights.
 * Positive contributions push prediction higher, negative push lower.
 */
export function renderLimeBar(
  container: HTMLElement,
  explanation: LimeExplanation,
  width = 600,
  height?: number
): void {
  const { featureNames, weights } = explanation;
  const nFeatures = featureNames.length;

  if (!height) height = Math.max(200, nFeatures * 26 + MARGIN.top + MARGIN.bottom);

  d3.select(container).html("");

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  // Sort by absolute weight (ascending so largest at top)
  const indexed = featureNames.map((name, i) => ({
    name,
    weight: weights[i],
    absWeight: Math.abs(weights[i]),
  }));
  indexed.sort((a, b) => a.absWeight - b.absWeight);

  const xExtent = d3.max(indexed, (d) => d.absWeight) ?? 1;
  const xScale = d3
    .scaleLinear()
    .domain([-xExtent * 1.15, xExtent * 1.15])
    .range([0, w]);

  const yScale = d3
    .scaleBand<string>()
    .domain(indexed.map((d) => d.name))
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
    .attr("stroke", COLORS.gridLine)
    .attr("stroke-width", 1);

  // Tooltip
  const tooltip = createChartTooltip(container);

  // Bars
  g.selectAll("rect")
    .data(indexed)
    .join("rect")
    .attr("x", (d) => (d.weight >= 0 ? xScale(0) : xScale(d.weight)))
    .attr("y", (d) => yScale(d.name) ?? 0)
    .attr("width", (d) => Math.abs(xScale(d.weight) - xScale(0)))
    .attr("height", yScale.bandwidth())
    .attr("fill", (d) => (d.weight >= 0 ? COLORS.shapPositive : COLORS.shapNegative))
    .attr("rx", 2)
    .style("cursor", "pointer")
    .on("mousemove", (event: MouseEvent, d) => {
      tooltip.show(
        event.offsetX,
        event.offsetY,
        `<span class="tt-label">${d.name}</span>: weight <span class="tt-value">${fmt(d.weight)}</span>`
      );
    })
    .on("mouseleave", () => tooltip.hide());

  // Weight labels
  g.selectAll(".weight-label")
    .data(indexed)
    .join("text")
    .attr("class", "weight-label")
    .attr("x", (d) =>
      d.weight >= 0 ? xScale(d.weight) + 4 : xScale(d.weight) - 4
    )
    .attr("y", (d) => (yScale(d.name) ?? 0) + yScale.bandwidth() / 2)
    .attr("dy", "0.35em")
    .attr("text-anchor", (d) => (d.weight >= 0 ? "start" : "end"))
    .attr("fill", COLORS.axisText)
    .style("font-size", "10px")
    .text((d) => d.weight.toFixed(4));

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
    .text("Feature contribution");
}

/**
 * Render a compact LIME fidelity indicator showing R² and local prediction.
 */
export function renderLimeFidelity(
  container: HTMLElement,
  explanation: LimeExplanation,
  width = 300,
  height = 60
): void {
  d3.select(container).html("");

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg.append("g").attr("transform", "translate(10, 15)");

  // R² bar
  const barWidth = 120;
  const r2 = Math.max(0, Math.min(1, explanation.r2));
  const r2Color = r2 > 0.7 ? "#22c55e" : r2 > 0.4 ? "#eab308" : "#ef4444";

  g.append("text")
    .attr("x", 0)
    .attr("y", 0)
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .text("Local fidelity (R²):");

  g.append("rect")
    .attr("x", 130)
    .attr("y", -10)
    .attr("width", barWidth)
    .attr("height", 14)
    .attr("fill", COLORS.surface)
    .attr("rx", 3);

  g.append("rect")
    .attr("x", 130)
    .attr("y", -10)
    .attr("width", barWidth * r2)
    .attr("height", 14)
    .attr("fill", r2Color)
    .attr("rx", 3);

  g.append("text")
    .attr("x", 130 + barWidth + 6)
    .attr("y", 0)
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .style("font-weight", "bold")
    .text(r2.toFixed(3));

  // Local prediction
  g.append("text")
    .attr("x", 0)
    .attr("y", 28)
    .attr("fill", COLORS.axisText)
    .style("font-size", "11px")
    .text(`Local prediction: ${explanation.localPrediction.toFixed(4)}`);
}
