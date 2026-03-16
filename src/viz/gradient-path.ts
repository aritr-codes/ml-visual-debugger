import * as d3 from "d3";
import { dot, sigmoid } from "../engine/math.ts";
import type { TrainingSnapshot } from "../engine/types.ts";
import { render3DSurface } from "./gradient-3d.ts";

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

  render3DSurface(container, xx, yy, Z, coefPath, interceptPath,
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

  render3DSurface(container, xx, yy, Z, coefXPath, coefYPath,
    `Coefficient (${featureNameX})`, `Coefficient (${featureNameY})`, "Gradient Descent Path", width, height, snapshots);
}

