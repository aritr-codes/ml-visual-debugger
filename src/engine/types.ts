// ── Core Training Types ─────────────────────────────────────────────────────

export type TaskType = "classification" | "regression";

export interface TrainingSnapshot {
  iteration: number;
  parameters: Record<string, unknown>;
  metrics: Record<string, number>;
  metadata: Record<string, unknown>;
}

export interface TrainingResult {
  finalModel: TrainedModel;
  snapshots: TrainingSnapshot[];
  trainingTime: number;
  algorithm: string;
  taskType: TaskType;
  hyperparams: Record<string, number | string>;
  earlyStopEpoch?: number;
}

export interface TrainedModel {
  algorithm: string;
  taskType: TaskType;
  predict(X: number[][]): number[];
  predictProba?(X: number[][]): number[][];
}

export interface HyperparamSpec {
  value: number;
  min: number;
  max: number;
  step: number;
  description: string;
}

export type ProgressCallback = (
  current: number,
  total: number,
  snapshot?: TrainingSnapshot
) => void;

// ── Dataset Types ───────────────────────────────────────────────────────────

export interface Dataset {
  features: number[][];
  labels: number[];
  featureNames: string[];
  labelName: string;
}

export interface PreparedData {
  XTrain: number[][];
  XTest: number[][];
  yTrain: number[];
  yTest: number[];
  featureNames: string[];
  taskType: TaskType;
  scaler?: { means: number[]; stds: number[] };
}

export interface RawDataset {
  columns: string[];
  rows: Record<string, string | number>[];
  numericColumns: string[];
  categoricalColumns: string[];
}

// ── Run History ─────────────────────────────────────────────────────────────

export interface RunHistoryEntry {
  id: string;
  name: string;
  timestamp: number;
  algorithm: string;
  taskType: TaskType;
  metrics: Record<string, number>;
  trainingTime: number;
  hyperparams: Record<string, number | string>;
  result: TrainingResult;
  cvResult?: CVResult;
}

// ── Early Stopping ────────────────────────────────────────────────────────

export interface EarlyStoppingConfig {
  enabled: boolean;
  patience: number;
  minDelta: number;
  validationSplit: number;
}

// ── Cross-Validation ──────────────────────────────────────────────────────

export interface CrossValidationConfig {
  enabled: boolean;
  k: number;
}

export interface CVResult {
  foldMetrics: Record<string, number>[];
  meanMetrics: Record<string, number>;
  stdMetrics: Record<string, number>;
  bestFoldIndex: number;
  bestFoldResult: TrainingResult;
}

// ── Experiment Config ───────────────────────────────────────────────────────

export interface ExperimentConfig {
  algorithm: string;
  hyperparams: Record<string, number | string>;
  selectedFeatures: string[];
  testSize: number;
  scaleFeatures: boolean;
}

// ── Explainability Types ────────────────────────────────────────────────────

export interface ShapValues {
  featureNames: string[];
  values: number[][]; // (samples × features)
  baseValue: number;
}

export interface LimeExplanation {
  featureNames: string[];
  weights: number[];
  intercept: number;
  localPrediction: number;
  r2: number;
}

export interface Counterfactual {
  original: number[];
  counterfactual: number[];
  featureNames: string[];
  changes: { feature: string; from: number; to: number; magnitude: number }[];
  distance: number;
}

// ── Bias Types ──────────────────────────────────────────────────────────────

export interface ClassificationGroupMetrics {
  groupName: string;
  count: number;
  positiveRate: number;
  accuracy: number;
  truePositiveRate: number;
  falsePositiveRate: number;
}

export interface RegressionGroupMetrics {
  groupName: string;
  count: number;
  meanPrediction: number;
  meanError: number;
  meanAbsError: number;
}

export interface BiasReport {
  sensitiveFeature: string;
  taskType: TaskType;
  groupLabels: string[];
  groupSizes: number[];
  // Classification
  classificationGroups?: ClassificationGroupMetrics[];
  demographicParityDiff?: number;
  equalizedOddsDiff?: number;
  // Regression
  regressionGroups?: RegressionGroupMetrics[];
}

// ── Synthetic Dataset Types ─────────────────────────────────────────────────

export type SyntheticDatasetType =
  | "circle"
  | "xor"
  | "spiral"
  | "gaussian"
  | "reg-plane"
  | "reg-gaussian";

export interface SyntheticDatasetConfig {
  type: SyntheticDatasetType;
  numSamples: number;
  noise: number;
  seed: number;
}
