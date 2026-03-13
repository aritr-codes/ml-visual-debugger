import * as d3 from "d3";
import { COLORS } from "./colors.ts";
import { dot, sigmoid } from "../engine/math.ts";
import type { TrainingSnapshot } from "../engine/types.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

const MARGIN = { top: 30, right: 20, bottom: 40, left: 60 };

/**
 * Gradient descent path on a loss contour surface.
 * Port of core/viz/gradient.py — shows how parameters traverse the loss landscape.
 */

/** Compute MSE loss surface for regression (coef vs intercept) */
function computeRegressionLossSurface(
  X: number[][],
  y: number[],
  coefIdx: number,
  coefRange: [number, number],
  interceptRange: [number, number],
  resolution: number
): { xx: number[][]; yy: number[][]; Z: number[][] } {
  const coefVals = d3.range(resolution).map((i) =>
    coefRange[0] + (i / (resolution - 1)) * (coefRange[1] - coefRange[0])
  );
  const interceptVals = d3.range(resolution).map((i) =>
    interceptRange[0] + (i / (resolution - 1)) * (interceptRange[1] - interceptRange[0])
  );

  const xx: number[][] = [];
  const yy: number[][] = [];
  const Z: number[][] = [];
  const n = X.length;

  for (let iy = 0; iy < resolution; iy++) {
    const rowX: number[] = [];
    const rowY: number[] = [];
    const rowZ: number[] = [];
    for (let ix = 0; ix < resolution; ix++) {
      const c = coefVals[ix];
      const b = interceptVals[iy];
      rowX.push(c);
      rowY.push(b);

      // MSE = mean((X[:,idx] * c + b - y)^2)
      let mse = 0;
      for (let i = 0; i < n; i++) {
        const pred = X[i][coefIdx] * c + b;
        mse += (pred - y[i]) ** 2;
      }
      rowZ.push(mse / n);
    }
    xx.push(rowX);
    yy.push(rowY);
    Z.push(rowZ);
  }

  return { xx, yy, Z };
}

/** Compute log-loss surface for classification (coef[0] vs coef[1]) */
function computeClassificationLossSurface(
  X: number[][],
  y: number[],
  coefIdxX: number,
  coefIdxY: number,
  xRange: [number, number],
  yRange: [number, number],
  baseCoef: number[],
  baseIntercept: number,
  resolution: number
): { xx: number[][]; yy: number[][]; Z: number[][] } {
  const xVals = d3.range(resolution).map((i) =>
    xRange[0] + (i / (resolution - 1)) * (xRange[1] - xRange[0])
  );
  const yVals = d3.range(resolution).map((i) =>
    yRange[0] + (i / (resolution - 1)) * (yRange[1] - yRange[0])
  );

  const n = X.length;
  const xx: number[][] = [];
  const yy: number[][] = [];
  const Z: number[][] = [];

  for (let iy = 0; iy < resolution; iy++) {
    const rowX: number[] = [];
    const rowY: number[] = [];
    const rowZ: number[] = [];
    for (let ix = 0; ix < resolution; ix++) {
      const cx = xVals[ix];
      const cy = yVals[iy];
      rowX.push(cx);
      rowY.push(cy);

      // Compute log-loss with modified coefficients
      const modCoef = [...baseCoef];
      modCoef[coefIdxX] = cx;
      modCoef[coefIdxY] = cy;

      let logLoss = 0;
      for (let i = 0; i < n; i++) {
        const logit = dot(modCoef, X[i]) + baseIntercept;
        const p = sigmoid(logit);
        const pc = Math.max(1e-15, Math.min(1 - 1e-15, p));
        logLoss += -(y[i] * Math.log(pc) + (1 - y[i]) * Math.log(1 - pc));
      }
      rowZ.push(logLoss / n);
    }
    xx.push(rowX);
    yy.push(rowY);
    Z.push(rowZ);
  }

  return { xx, yy, Z };
}

/**
 * Render gradient descent path for regression.
 * Shows MSE loss contour with optimization path.
 */
export function renderGradientPathRegression(
  container: HTMLElement,
  snapshots: TrainingSnapshot[],
  X: number[][],
  y: number[],
  coefIdx = 0,
  featureName = "Feature",
  width = 500,
  height = 400,
  resolution = 40
): void {
  if (snapshots.length === 0) return;

  // Extract path
  const coefPath = snapshots.map((s) => {
    const c = s.parameters.coef;
    return (Array.isArray(c) ? c[coefIdx] : c) as number;
  });
  const interceptPath = snapshots.map((s) => {
    const b = s.parameters.intercept;
    return (typeof b === "number" ? b : (b as number[])[0]) as number;
  });

  // Ranges with padding
  const cMin = Math.min(...coefPath);
  const cMax = Math.max(...coefPath);
  const iMin = Math.min(...interceptPath);
  const iMax = Math.max(...interceptPath);
  const cPad = Math.max(0.5, (cMax - cMin) * 0.3);
  const iPad = Math.max(0.5, (iMax - iMin) * 0.3);

  const { xx, yy, Z } = computeRegressionLossSurface(
    X, y, coefIdx,
    [cMin - cPad, cMax + cPad],
    [iMin - iPad, iMax + iPad],
    resolution
  );

  renderContourWithPath(container, xx, yy, Z, coefPath, interceptPath,
    `Coefficient (${featureName})`, "Intercept", "Gradient Descent Path", width, height, snapshots);
}

/**
 * Render gradient descent path for classification.
 * Shows log-loss contour with optimization path over two coefficients.
 */
export function renderGradientPathClassification(
  container: HTMLElement,
  snapshots: TrainingSnapshot[],
  X: number[][],
  y: number[],
  coefIdxX = 0,
  coefIdxY = 1,
  featureNameX = "Coef 1",
  featureNameY = "Coef 2",
  width = 500,
  height = 400,
  resolution = 40
): void {
  if (snapshots.length === 0) return;

  // Extract paths from first class row
  const coefXPath = snapshots.map((s) => {
    const c = s.parameters.coef as number[] | number[][];
    const row = Array.isArray(c[0]) ? (c as number[][])[0] : (c as number[]);
    return row[coefIdxX];
  });
  const coefYPath = snapshots.map((s) => {
    const c = s.parameters.coef as number[] | number[][];
    const row = Array.isArray(c[0]) ? (c as number[][])[0] : (c as number[]);
    return row[coefIdxY];
  });

  const cxMin = Math.min(...coefXPath);
  const cxMax = Math.max(...coefXPath);
  const cyMin = Math.min(...coefYPath);
  const cyMax = Math.max(...coefYPath);
  const cxPad = Math.max(0.5, (cxMax - cxMin) * 0.3);
  const cyPad = Math.max(0.5, (cyMax - cyMin) * 0.3);

  // Use final coef as base
  const finalSnap = snapshots[snapshots.length - 1];
  const finalCoefRaw = finalSnap.parameters.coef as number[] | number[][];
  const baseCoef = Array.isArray(finalCoefRaw[0]) ? (finalCoefRaw as number[][])[0] : (finalCoefRaw as number[]);
  const baseInterceptRaw = finalSnap.parameters.intercept;
  const baseIntercept = Array.isArray(baseInterceptRaw) ? (baseInterceptRaw as number[])[0] : (baseInterceptRaw as number);

  const { xx, yy, Z } = computeClassificationLossSurface(
    X, y, coefIdxX, coefIdxY,
    [cxMin - cxPad, cxMax + cxPad],
    [cyMin - cyPad, cyMax + cyPad],
    baseCoef, baseIntercept, resolution
  );

  renderContourWithPath(container, xx, yy, Z, coefXPath, coefYPath,
    `Coefficient (${featureNameX})`, `Coefficient (${featureNameY})`, "Gradient Descent Path", width, height, snapshots);
}

/** Shared rendering: contour + path */
function renderContourWithPath(
  container: HTMLElement,
  xx: number[][], yy: number[][], Z: number[][],
  pathX: number[], pathY: number[],
  xLabel: string, yLabel: string, title: string,
  width: number, height: number,
  snapshots?: TrainingSnapshot[]
): void {
  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;
  const resolution = Z.length;

  const xMin = xx[0][0];
  const xMax = xx[0][resolution - 1];
  const yMin = yy[0][0];
  const yMax = yy[resolution - 1][0];

  const xScale = d3.scaleLinear().domain([xMin, xMax]).range([0, w]);
  const yScale = d3.scaleLinear().domain([yMin, yMax]).range([h, 0]);

  // Flatten Z for contour generator
  const zFlat = Z.flat();
  const zExtent = d3.extent(zFlat) as [number, number];

  d3.select(container).html("");

  // Canvas for loss surface
  const canvas = d3.select(container)
    .append("canvas")
    .attr("width", w)
    .attr("height", h)
    .style("position", "absolute")
    .style("left", `${MARGIN.left}px`)
    .style("top", `${MARGIN.top}px`);

  const ctx = canvas.node()!.getContext("2d")!;
  const colorScale = d3.scaleSequential(d3.interpolateInferno).domain([zExtent[1], zExtent[0]]);

  for (let iy = 0; iy < resolution; iy++) {
    for (let ix = 0; ix < resolution; ix++) {
      const px = (ix / (resolution - 1)) * w;
      const py = ((resolution - 1 - iy) / (resolution - 1)) * h;
      ctx.fillStyle = colorScale(Z[iy][ix]);
      ctx.globalAlpha = 0.6;
      ctx.fillRect(px, py, w / resolution + 1, h / resolution + 1);
    }
  }

  // SVG overlay for path + axes
  const svg = d3.select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("position", "absolute")
    .style("left", "0")
    .style("top", "0");

  const g = svg.append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  // Path line
  const line = d3.line<number>()
    .x((_, i) => xScale(pathX[i]))
    .y((_, i) => yScale(pathY[i]));

  g.append("path")
    .datum(d3.range(pathX.length))
    .attr("fill", "none")
    .attr("stroke", COLORS.primary)
    .attr("stroke-width", 2)
    .attr("d", line);

  // Path points
  const tooltip = createChartTooltip(container);

  g.selectAll(".path-dot")
    .data(d3.range(pathX.length))
    .join("circle")
    .attr("class", "path-dot")
    .attr("cx", (i) => xScale(pathX[i]))
    .attr("cy", (i) => yScale(pathY[i]))
    .attr("r", 2.5)
    .attr("fill", COLORS.primary)
    .attr("cursor", "crosshair")
    .on("mouseenter", (event: MouseEvent, i: number) => {
      const snap = snapshots?.[i];
      const loss = snap ? (snap.metrics["loss"] ?? snap.metrics[Object.keys(snap.metrics)[0]] ?? 0) : 0;
      tooltip.show(event.offsetX, event.offsetY,
        `<div class="tt-label">Step ${i + 1}</div>` +
        `<div><span class="tt-dim">Loss:</span> <span class="tt-value">${fmt(loss)}</span></div>`
      );
    })
    .on("mousemove", (event: MouseEvent) => tooltip.show(event.offsetX, event.offsetY))
    .on("mouseleave", () => tooltip.hide());

  // Start marker
  g.append("circle")
    .attr("cx", xScale(pathX[0]))
    .attr("cy", yScale(pathY[0]))
    .attr("r", 6)
    .attr("fill", "yellow")
    .attr("stroke", COLORS.axisText)
    .attr("stroke-width", 1);

  // End marker
  g.append("circle")
    .attr("cx", xScale(pathX[pathX.length - 1]))
    .attr("cy", yScale(pathY[pathY.length - 1]))
    .attr("r", 6)
    .attr("fill", "red")
    .attr("stroke", COLORS.axisText)
    .attr("stroke-width", 1);

  // Axes
  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(xScale).ticks(6)).selectAll("text").style("font-size", "10px");
  g.append("g").call(d3.axisLeft(yScale).ticks(6)).selectAll("text").style("font-size", "10px");

  svg.append("text").attr("x", MARGIN.left + w / 2).attr("y", height - 4).attr("text-anchor", "middle").style("font-size", "11px").text(xLabel);
  svg.append("text").attr("transform", "rotate(-90)").attr("x", -(MARGIN.top + h / 2)).attr("y", 14).attr("text-anchor", "middle").style("font-size", "11px").text(yLabel);
  svg.append("text").attr("x", MARGIN.left + w / 2).attr("y", 16).attr("text-anchor", "middle").style("font-size", "12px").style("font-weight", "bold").text(title);

  (container as HTMLElement).style.position = "relative";
  (container as HTMLElement).style.width = `${width}px`;
  (container as HTMLElement).style.height = `${height}px`;
}
