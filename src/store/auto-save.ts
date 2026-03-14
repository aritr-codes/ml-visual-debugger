import { useDatasetStore } from "./dataset-store.ts";
import { useTrainingStore } from "./training-store.ts";
import {
  saveSession,
  serializeHistoryEntry,
  type PersistedSession,
} from "../engine/persistence.ts";

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function debouncedSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const ds = useDatasetStore.getState();
    const ts = useTrainingStore.getState();

    const session: PersistedSession = {
      version: 1,
      dataset: ds.rawDataset
        ? {
            rawDataset: ds.rawDataset,
            fileName: ds.fileName ?? "",
            targetColumn: ds.targetColumn,
            taskType: ds.taskType,
            selectedFeatures: ds.selectedFeatures,
            testSize: ds.testSize,
            scaleFeatures: ds.scaleFeatures,
          }
        : null,
      training: {
        selectedAlgorithm: ts.selectedAlgorithm,
        hyperparams: ts.hyperparams,
        runHistory: ts.runHistory.map(serializeHistoryEntry),
      },
    };
    saveSession(session);
  }, 500);
}

// Subscribe to meaningful dataset changes
useDatasetStore.subscribe((state, prevState) => {
  if (
    state.rawDataset !== prevState.rawDataset ||
    state.targetColumn !== prevState.targetColumn ||
    state.taskType !== prevState.taskType ||
    state.selectedFeatures !== prevState.selectedFeatures ||
    state.testSize !== prevState.testSize ||
    state.scaleFeatures !== prevState.scaleFeatures
  ) {
    debouncedSave();
  }
});

// Subscribe to meaningful training changes
useTrainingStore.subscribe((state, prevState) => {
  if (
    state.selectedAlgorithm !== prevState.selectedAlgorithm ||
    state.hyperparams !== prevState.hyperparams ||
    state.runHistory !== prevState.runHistory
  ) {
    debouncedSave();
  }
});
