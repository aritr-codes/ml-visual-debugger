import { mean, std, shuffle, createRng } from "../math.ts";
import type { RawDataset, PreparedData, TaskType } from "../types.ts";

export interface PreprocessConfig {
  targetColumn: string;
  featureColumns: string[];
  testSize: number; // 0-1
  scaleFeatures: boolean;
  taskType: TaskType;
  seed?: number;
}

/**
 * Prepare raw dataset for training: extract features, encode labels,
 * scale, and split into train/test.
 */
export function prepareData(
  raw: RawDataset,
  config: PreprocessConfig
): PreparedData {
  const { targetColumn, featureColumns, testSize, scaleFeatures, taskType, seed } = config;

  // Extract feature matrix (numeric only)
  const X: number[][] = [];
  const y: number[] = [];

  // Encode categorical target for classification
  let labelMap: Map<string | number, number> | null = null;
  if (taskType === "classification") {
    const uniqueLabels = [...new Set(raw.rows.map((r) => r[targetColumn]))];
    labelMap = new Map(uniqueLabels.map((l, i) => [l, i]));
  }

  for (const row of raw.rows) {
    const featureRow: number[] = [];
    let valid = true;

    for (const col of featureColumns) {
      const v = row[col];
      const num = typeof v === "number" ? v : Number(v);
      if (isNaN(num)) {
        valid = false;
        break;
      }
      featureRow.push(num);
    }

    if (!valid) continue;

    const target = row[targetColumn];
    if (target === null || target === undefined || target === "") continue;

    if (taskType === "classification") {
      y.push(labelMap!.get(target) ?? 0);
    } else {
      const num = typeof target === "number" ? target : Number(target);
      if (isNaN(num)) continue;
      y.push(num);
    }

    X.push(featureRow);
  }

  if (X.length === 0) {
    throw new Error("No valid data rows after preprocessing");
  }

  // Shuffle
  const rng = createRng(seed ?? 42);
  const indices = Array.from({ length: X.length }, (_, i) => i);
  shuffle(indices, rng);

  const shuffledX = indices.map((i) => X[i]);
  const shuffledY = indices.map((i) => y[i]);

  // Split
  const splitIdx = Math.floor(shuffledX.length * (1 - testSize));
  let XTrain = shuffledX.slice(0, splitIdx);
  let XTest = shuffledX.slice(splitIdx);
  const yTrain = shuffledY.slice(0, splitIdx);
  const yTest = shuffledY.slice(splitIdx);

  // Scale
  let scaler: PreparedData["scaler"] = undefined;
  if (scaleFeatures) {
    const nFeatures = featureColumns.length;
    const means = new Array(nFeatures);
    const stds = new Array(nFeatures);

    for (let j = 0; j < nFeatures; j++) {
      const col = XTrain.map((row) => row[j]);
      means[j] = mean(col);
      stds[j] = std(col) || 1; // avoid division by zero
    }

    scaler = { means, stds };
    XTrain = scaleMatrix(XTrain, means, stds);
    XTest = scaleMatrix(XTest, means, stds);
  }

  return {
    XTrain,
    XTest,
    yTrain,
    yTest,
    featureNames: featureColumns,
    taskType,
    scaler,
  };
}

function scaleMatrix(
  X: number[][],
  means: number[],
  stds: number[]
): number[][] {
  return X.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));
}

/** Apply scaler to new data */
export function applyScaler(
  X: number[][],
  scaler: { means: number[]; stds: number[] }
): number[][] {
  return scaleMatrix(X, scaler.means, scaler.stds);
}

/** Inverse-transform scaled data */
export function inverseScaler(
  X: number[][],
  scaler: { means: number[]; stds: number[] }
): number[][] {
  return X.map((row) => row.map((v, j) => v * scaler.stds[j] + scaler.means[j]));
}
