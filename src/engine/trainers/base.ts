import type {
  TaskType,
  TrainingSnapshot,
  TrainingResult,
  HyperparamSpec,
  ProgressCallback,
} from "../types.ts";

/**
 * Abstract Trainer interface. All algorithm implementations must conform to this shape.
 * Port of core/training/base_trainer.py.
 */
export interface Trainer {
  /** Human-readable algorithm name */
  readonly name: string;

  /** Internal algorithm key */
  readonly key: string;

  /** Supported task types */
  readonly taskTypes: TaskType[];

  /** Default hyperparameters with ranges and descriptions */
  getDefaultHyperparams(): Record<string, HyperparamSpec>;

  /** Train the model, capturing snapshots at intervals */
  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback,
    shouldStop?: () => boolean
  ): TrainingResult;
}

/**
 * Helper to create a TrainingResult from accumulated snapshots.
 */
export function buildTrainingResult(
  finalModel: TrainingResult["finalModel"],
  snapshots: TrainingSnapshot[],
  startTime: number,
  algorithm: string,
  taskType: TaskType,
  hyperparams: Record<string, number | string>
): TrainingResult {
  return {
    finalModel,
    snapshots,
    trainingTime: (performance.now() - startTime) / 1000,
    algorithm,
    taskType,
    hyperparams,
  };
}
