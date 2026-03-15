import type { AppSnapshot } from "../narrative-types.ts";

export function makeSnapshot(overrides: Partial<AppSnapshot> = {}): AppSnapshot {
  return {
    hasData: false, fileName: null, rowCount: 0, featureCount: 0,
    targetColumn: null, taskType: "classification", classBalance: null,
    missingValues: 0, selectedFeatures: [], testSize: 0.2,
    selectedAlgorithm: "logistic_regression", isTraining: false,
    trainingProgress: 0, hasResult: false, currentMetrics: null,
    runCount: 0, earlyStopEnabled: false, cvEnabled: false, cvResult: null,
    tutorialMode: false,
    playgroundDataset: "circle", playgroundEpoch: 0, playgroundLoss: 0,
    playgroundIsPlaying: false, playgroundLayers: [4, 4], playgroundActivation: "tanh",
    ...overrides,
  };
}
