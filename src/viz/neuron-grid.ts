import * as d3 from "d3";
import { heatmapColorScale, COLORS } from "./colors.ts";
import type { NeuronOutput, NetworkWeightInfo } from "../engine/trainers/mlp.ts";

/**
 * Render per-neuron activation heatmap grids.
 * Each hidden neuron gets a small canvas showing its activation pattern over 2D input space.
 */
export function renderNeuronGrids(
  container: HTMLElement,
  neuronOutputs: NeuronOutput[],
  outputGrid: Float64Array,
  networkInfo: NetworkWeightInfo,
  resolution: number
): void {
  d3.select(container).html("");

  const cellSize = 60;
  const gap = 8;
  const colorScale = heatmapColorScale();

  // Group neurons by layer
  const layerMap = new Map<number, NeuronOutput[]>();
  for (const no of neuronOutputs) {
    if (!layerMap.has(no.layerIdx)) layerMap.set(no.layerIdx, []);
    layerMap.get(no.layerIdx)!.push(no);
  }

  const wrapper = d3.select(container)
    .append("div")
    .style("display", "flex")
    .style("align-items", "flex-start")
    .style("gap", `${gap * 2}px`)
    .style("overflow-x", "auto")
    .style("padding", "8px 0");

  // Input layer label
  const inputCol = wrapper.append("div")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("align-items", "center")
    .style("gap", `${gap}px`);

  inputCol.append("div")
    .style("font-size", "10px")
    .style("font-weight", "600")
    .style("color", COLORS.primary)
    .text("Input");

  for (let i = 0; i < networkInfo.layerSizes[0]; i++) {
    inputCol.append("div")
      .style("width", `${cellSize}px`)
      .style("height", `${cellSize}px`)
      .style("border", `2px solid ${COLORS.gridLine}`)
      .style("border-radius", "4px")
      .style("display", "flex")
      .style("align-items", "center")
      .style("justify-content", "center")
      .style("font-size", "10px")
      .style("color", COLORS.axisText)
      .text(i === 0 ? "x₁" : "x₂");
  }

  // Hidden layers
  const sortedLayers = [...layerMap.keys()].sort((a, b) => a - b);
  for (const layerIdx of sortedLayers) {
    const neurons = layerMap.get(layerIdx)!;
    const col = wrapper.append("div")
      .style("display", "flex")
      .style("flex-direction", "column")
      .style("align-items", "center")
      .style("gap", `${gap}px`);

    col.append("div")
      .style("font-size", "10px")
      .style("font-weight", "600")
      .style("color", COLORS.primary)
      .text(`Hidden ${layerIdx}`);

    for (const neuron of neurons) {
      const canvas = col.append("canvas")
        .attr("width", cellSize)
        .attr("height", cellSize)
        .style("border", `2px solid ${COLORS.gridLine}`)
        .style("border-radius", "4px");

      renderGridToCanvas(canvas.node()!, neuron.grid, resolution, cellSize, colorScale);
    }
  }

  // Output layer
  const outputCol = wrapper.append("div")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("align-items", "center")
    .style("gap", `${gap}px`);

  outputCol.append("div")
    .style("font-size", "10px")
    .style("font-weight", "600")
    .style("color", COLORS.primary)
    .text("Output");

  const outputCanvas = outputCol.append("canvas")
    .attr("width", cellSize)
    .attr("height", cellSize)
    .style("border", `2px solid ${COLORS.primary}`)
    .style("border-radius", "4px");

  renderGridToCanvas(outputCanvas.node()!, outputGrid, resolution, cellSize, colorScale);
}

function renderGridToCanvas(
  canvas: HTMLCanvasElement,
  grid: Float64Array,
  resolution: number,
  displaySize: number,
  colorScale: d3.ScaleLinear<string, string>
): void {
  // Find min/max for normalization
  let gMin = Infinity, gMax = -Infinity;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] < gMin) gMin = grid[i];
    if (grid[i] > gMax) gMax = grid[i];
  }
  const range = gMax - gMin || 1;

  // Render to temp canvas at resolution, then scale up
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = resolution;
  tempCanvas.height = resolution;
  const tempCtx = tempCanvas.getContext("2d")!;
  const imgData = tempCtx.createImageData(resolution, resolution);

  for (let i = 0; i < grid.length; i++) {
    const normalized = ((grid[i] - gMin) / range) * 2 - 1; // map to [-1, 1]
    const color = d3.color(colorScale(normalized))! as d3.RGBColor;
    const idx = i * 4;
    imgData.data[idx] = color.r;
    imgData.data[idx + 1] = color.g;
    imgData.data[idx + 2] = color.b;
    imgData.data[idx + 3] = 220;
  }

  tempCtx.putImageData(imgData, 0, 0);

  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tempCanvas, 0, 0, displaySize, displaySize);
}
