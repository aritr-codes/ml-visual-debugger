import type { TaskType, CVResult, SyntheticDatasetType } from "../types.ts";
import type { PlaygroundActivation } from "../../store/playground-store.ts";
import type { TabId } from "../../store/ui-store.ts";

export type ToneMode = "beginner" | "student";

export interface NarrativeFragment {
  summary: string;
  detail: string;
  priority: number;
  source: "rule" | "template" | "tip";
}

export interface SmartAnnotationData {
  type: "badge" | "hint" | "warning";
  text: string;
  variant?: "green" | "amber" | "red" | "violet";
  target?: string;
}

export interface NarrativeOutput {
  banner: NarrativeFragment | null;
  annotations: SmartAnnotationData[];
}

export interface AppSnapshot {
  hasData: boolean;
  fileName: string | null;
  rowCount: number;
  featureCount: number;
  targetColumn: string | null;
  taskType: TaskType;
  classBalance: Record<string, number> | null;
  missingValues: number;
  selectedFeatures: string[];
  testSize: number;
  selectedAlgorithm: string;
  isTraining: boolean;
  trainingProgress: number;
  hasResult: boolean;
  currentMetrics: Record<string, number> | null;
  runCount: number;
  earlyStopEnabled: boolean;
  cvEnabled: boolean;
  cvResult: CVResult | null;
  tutorialMode: boolean;
  playgroundDataset: SyntheticDatasetType;
  playgroundEpoch: number;
  playgroundLoss: number;
  playgroundIsPlaying: boolean;
  playgroundLayers: number[];
  playgroundActivation: PlaygroundActivation;
  topInsight?: { badge: string; detail: string };
}

export type NarrativeRule = (
  state: AppSnapshot,
  tone: ToneMode
) => NarrativeFragment | null;

export type AnnotationRule = (
  state: AppSnapshot,
  tone: ToneMode
) => SmartAnnotationData[];

export type { TabId };
