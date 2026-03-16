import * as d3 from "d3";
import { heatmapColorScale, COLORS, sampleIndices } from "./colors.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

const MARGIN = { top: 10, right: 10, bottom: 10, left: 10 };
const WIDTH = 400;
const HEIGHT = 400;
const BOUNDS = { xMin: -1.5, xMax: 1.5, yMin: -1.5, yMax: 1.5 };

/**
 * Render the playground's main decision boundary visualization.
 * Uses a pre-computed output grid (from PlaygroundMLP.getOutputGrid).
 */
export function renderPlaygroundBoundary(
  container: HTMLElement,
  outputGrid: Float64Array,
  resolution: number,
  XData: number[][],
  yData: number[],
  isClassification: boolean
): void {
  d3.select(container).html("");

  const w = WIDTH - MARGIN.left - MARGIN.right;
  const h = HEIGHT - MARGIN.top - MARGIN.bottom;
  const { xMin, xMax, yMin, yMax } = BOUNDS;

  const xScale = d3.scaleLinear().domain([xMin, xMax]).range([0, w]);
  const yScale = d3.scaleLinear().domain([yMin, yMax]).range([h, 0]);
  const colorScale = heatmapColorScale();

  // Canvas heatmap
  const canvas = d3.select(container)
    .append("canvas")
    .attr("width", w)
    .attr("height", h)
    .style("position", "absolute")
    .style("left", `${MARGIN.left}px`)
    .style("top", `${MARGIN.top}px`)
    .style("border-radius", "4px");

  const ctx = canvas.node()!.getContext("2d")!;
  const imgData = ctx.createImageData(resolution, resolution);

  // Normalize grid for coloring
  let gMin = Infinity, gMax = -Infinity;
  if (!isClassification) {
    for (let i = 0; i < outputGrid.length; i++) {
      if (outputGrid[i] < gMin) gMin = outputGrid[i];
      if (outputGrid[i] > gMax) gMax = outputGrid[i];
    }
  }

  for (let i = 0; i < outputGrid.length; i++) {
    let value: number;
    if (isClassification) {
      value = outputGrid[i]; // already in [-1, 1]
    } else {
      const range = gMax - gMin || 1;
      value = ((outputGrid[i] - gMin) / range) * 2 - 1;
    }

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

  // SVG overlay for data points
  const svg = d3.select(container)
    .append("svg")
    .attr("width", WIDTH)
    .attr("height", HEIGHT)
    .style("position", "absolute")
    .style("left", "0")
    .style("top", "0");

  const g = svg.append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const tooltip = createChartTooltip(container);

  const pgSampled = sampleIndices(XData.length);
  const XSampled = pgSampled.map(i => XData[i]);
  const ySampled = pgSampled.map(i => yData[i]);

  if (isClassification) {
    const classes = [...new Set(yData)].sort((a, b) => a - b);
    const classColor = (c: number) => COLORS.classColors[classes.indexOf(c) % COLORS.classColors.length];

    g.selectAll("circle")
      .data(XSampled)
      .join("circle")
      .attr("cx", (row) => xScale(row[0]))
      .attr("cy", (row) => yScale(row[1]))
      .attr("r", 3.5)
      .attr("fill", (_, i) => classColor(ySampled[i]))
      .attr("stroke", COLORS.background)
      .attr("stroke-width", 0.8)
      .attr("opacity", 0.9)
      .on("mousemove", (event: MouseEvent, row) => {
        const i = XSampled.indexOf(row);
        tooltip.show(
          event.offsetX,
          event.offsetY,
          `<span class="tt-label">(${fmt(row[0])}, ${fmt(row[1])})</span>` +
          ` — <span class="tt-dim">Class:</span> <span class="tt-value">${ySampled[i]}</span>`
        );
      })
      .on("mouseleave", () => tooltip.hide());
  } else {
    // Regression: color by target value
    const yMin = Math.min(...yData);
    const yMax = Math.max(...yData);
    const range = yMax - yMin || 1;

    g.selectAll("circle")
      .data(XSampled)
      .join("circle")
      .attr("cx", (row) => xScale(row[0]))
      .attr("cy", (row) => yScale(row[1]))
      .attr("r", 3.5)
      .attr("fill", (_, i) => colorScale(((ySampled[i] - yMin) / range) * 2 - 1))
      .attr("stroke", COLORS.background)
      .attr("stroke-width", 0.8)
      .attr("opacity", 0.9)
      .on("mousemove", (event: MouseEvent, row) => {
        const i = XSampled.indexOf(row);
        tooltip.show(
          event.offsetX,
          event.offsetY,
          `<span class="tt-label">(${fmt(row[0])}, ${fmt(row[1])})</span>` +
          ` — <span class="tt-dim">Value:</span> <span class="tt-value">${fmt(ySampled[i])}</span>`
        );
      })
      .on("mouseleave", () => tooltip.hide());
  }

  (container as HTMLElement).style.position = "relative";
  (container as HTMLElement).style.width = `${WIDTH}px`;
  (container as HTMLElement).style.height = `${HEIGHT}px`;
}
