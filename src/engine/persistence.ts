import { get, set, del } from "idb-keyval";
import type { RawDataset, TaskType, TrainingResult, RunHistoryEntry } from "./types.ts";

const SESSION_KEY = "ml-debugger-session";
const CURRENT_VERSION = 1;

// ── Serializable subset of RunHistoryEntry ────────────────────────────────

export type SerializedRunHistoryEntry = Omit<RunHistoryEntry, "result"> & {
  result: Omit<TrainingResult, "finalModel">;
};

// ── Persisted session shape ───────────────────────────────────────────────

export interface PersistedSession {
  version: number;
  dataset: {
    rawDataset: RawDataset;
    fileName: string;
    targetColumn: string | null;
    taskType: TaskType;
    selectedFeatures: string[];
    testSize: number;
    scaleFeatures: boolean;
  } | null;
  training: {
    selectedAlgorithm: string;
    hyperparams: Record<string, number | string>;
    runHistory: SerializedRunHistoryEntry[];
  };
}

// ── Public API ────────────────────────────────────────────────────────────

export async function saveSession(session: PersistedSession): Promise<void> {
  try {
    await set(SESSION_KEY, session);
  } catch {
    // IndexedDB unavailable — silently ignore
  }
}

export async function loadSession(): Promise<PersistedSession | null> {
  try {
    const stored = await get<PersistedSession>(SESSION_KEY);
    if (!stored || stored.version !== CURRENT_VERSION) return null;
    return stored;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  try {
    await del(SESSION_KEY);
  } catch {
    // silently ignore
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────

/** Strip non-serializable finalModel from a RunHistoryEntry */
export function serializeHistoryEntry(entry: RunHistoryEntry): SerializedRunHistoryEntry {
  const { result, ...rest } = entry;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { finalModel, ...serializableResult } = result;
  return { ...rest, result: serializableResult };
}

/** Restore a SerializedRunHistoryEntry — sets finalModel to a dummy that throws */
export function deserializeHistoryEntry(entry: SerializedRunHistoryEntry): RunHistoryEntry {
  const dummyModel = {
    algorithm: entry.algorithm,
    taskType: entry.taskType,
    predict: () => { throw new Error("Model not available — retrain to get predictions"); },
    predictProba: undefined,
  };
  return {
    ...entry,
    result: { ...entry.result, finalModel: dummyModel },
  };
}

// ── Tutorial mode (localStorage) ──────────────────────────────────────────

const TUTORIAL_KEY = "ml-debugger-tutorial-mode";

export function saveTutorialMode(enabled: boolean): void {
  try {
    localStorage.setItem(TUTORIAL_KEY, JSON.stringify(enabled));
  } catch {
    // silently ignore
  }
}

export function loadTutorialMode(): boolean {
  try {
    const val = localStorage.getItem(TUTORIAL_KEY);
    return val ? JSON.parse(val) === true : false;
  } catch {
    return false;
  }
}
