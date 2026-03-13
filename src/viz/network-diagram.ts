import * as d3 from "d3";
import { COLORS } from "./colors.ts";
import type { NetworkWeightInfo } from "../engine/trainers/mlp.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

/**
 * Render an SVG network topology diagram with colored edges.
 * Edge color and thickness represent weight magnitude and sign.
 */
export function renderNetworkDiagram(
  container: HTMLElement,
  info: NetworkWeightInfo,
  width = 500,
  height = 300
): void {
  d3.select(container).html("");

  const margin = { top: 20, right: 20, bottom: 20, left: 20 };
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;

  const svg = d3.select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const nLayers = info.layerSizes.length;
  const layerX = (layerIdx: number) => (layerIdx / (nLayers - 1)) * w;

  // Compute y positions for each neuron in each layer
  const nodePositions: { x: number; y: number }[][] = [];
  for (let l = 0; l < nLayers; l++) {
    const nNodes = info.layerSizes[l];
    const positions: { x: number; y: number }[] = [];
    const x = layerX(l);
    for (let i = 0; i < nNodes; i++) {
      const y = nNodes === 1
        ? h / 2
        : (i / (nNodes - 1)) * h;
      positions.push({ x, y });
    }
    nodePositions.push(positions);
  }

  // Find max weight magnitude for scaling
  let maxWeight = 0;
  for (const wt of info.weights) {
    const abs = Math.abs(wt.weight);
    if (abs > maxWeight) maxWeight = abs;
  }
  maxWeight = maxWeight || 1;

  // Weight color scale: negative (orange) → zero (gray) → positive (blue)
  const weightColorScale = d3.scaleLinear<string>()
    .domain([-maxWeight, 0, maxWeight])
    .range([COLORS.heatmapNegative, COLORS.gridLine, COLORS.heatmapPositive])
    .clamp(true);

  const tooltip = createChartTooltip(container);

  // Draw edges
  g.selectAll("line.weight")
    .data(info.weights)
    .join("line")
    .attr("class", "weight")
    .attr("x1", (d) => nodePositions[d.from[0]][d.from[1]].x)
    .attr("y1", (d) => nodePositions[d.from[0]][d.from[1]].y)
    .attr("x2", (d) => nodePositions[d.to[0]][d.to[1]].x)
    .attr("y2", (d) => nodePositions[d.to[0]][d.to[1]].y)
    .attr("stroke", (d) => weightColorScale(d.weight))
    .attr("stroke-width", (d) => Math.max(0.5, (Math.abs(d.weight) / maxWeight) * 3))
    .attr("opacity", 0.7)
    .style("cursor", "pointer")
    .on("mousemove", (event: MouseEvent, d) => {
      tooltip.show(
        event.offsetX,
        event.offsetY,
        `<span class="tt-dim">Weight:</span> <span class="tt-value">${fmt(d.weight)}</span>`
      );
    })
    .on("mouseleave", () => tooltip.hide());

  // Draw nodes
  const nodeRadius = 10;
  for (let l = 0; l < nLayers; l++) {
    const isInput = l === 0;
    const isOutput = l === nLayers - 1;
    const layerLabel = isInput ? "Input" : isOutput ? "Output" : `Hidden ${l}`;

    g.selectAll(`circle.layer-${l}`)
      .data(nodePositions[l])
      .join("circle")
      .attr("class", `layer-${l}`)
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", nodeRadius)
      .attr("fill", isOutput ? COLORS.primary : isInput ? COLORS.background : COLORS.surface)
      .attr("stroke", isInput ? COLORS.primary : isOutput ? COLORS.primary : COLORS.border)
      .attr("stroke-width", 2)
      .style("cursor", "pointer")
      .on("mousemove", (event: MouseEvent) => {
        const el = event.currentTarget as SVGCircleElement;
        const siblings = el.parentElement?.querySelectorAll("circle");
        const n = siblings ? Array.from(siblings).indexOf(el) : 0;
        tooltip.show(
          event.offsetX,
          event.offsetY,
          `<span class="tt-label">${layerLabel}, Neuron ${n + 1}</span>`
        );
      })
      .on("mouseleave", () => tooltip.hide());

    // Layer labels
    const labelY = -10;
    const label = isInput ? "Input" : isOutput ? "Output" : `H${l}`;
    g.append("text")
      .attr("x", layerX(l))
      .attr("y", labelY)
      .attr("text-anchor", "middle")
      .style("font-size", "10px")
      .style("font-weight", "600")
      .style("fill", COLORS.primary)
      .text(label);

    // Node labels for input layer
    if (isInput) {
      g.selectAll(`text.input-${l}`)
        .data(nodePositions[l])
        .join("text")
        .attr("class", `input-${l}`)
        .attr("x", (d) => d.x)
        .attr("y", (d) => d.y + 4)
        .attr("text-anchor", "middle")
        .style("font-size", "9px")
        .style("fill", COLORS.primary)
        .text((_, i) => `x${i + 1}`);
    }
  }
}
