import { create } from "zustand";
import type { RawDataset, PreparedData, TaskType } from "../engine/types.ts";

interface DatasetState {
  // Raw data
  rawDataset: RawDataset | null;
  fileName: string | null;

  // Target / task config
  targetColumn: string | null;
  taskType: TaskType;
  selectedFeatures: string[];
  testSize: number;
  scaleFeatures: boolean;

  // Prepared data (after preprocessing)
  preparedData: PreparedData | null;

  // Actions
  setRawDataset: (dataset: RawDataset, fileName: string) => void;
  setTargetColumn: (column: string) => void;
  setTaskType: (type: TaskType) => void;
  setSelectedFeatures: (features: string[]) => void;
  setTestSize: (size: number) => void;
  setScaleFeatures: (scale: boolean) => void;
  setPreparedData: (data: PreparedData) => void;
  reset: () => void;
}

const initialState = {
  rawDataset: null,
  fileName: null,
  targetColumn: null,
  taskType: "classification" as TaskType,
  selectedFeatures: [] as string[],
  testSize: 0.2,
  scaleFeatures: true,
  preparedData: null,
};

export const useDatasetStore = create<DatasetState>((set) => ({
  ...initialState,

  setRawDataset: (dataset, fileName) =>
    set({
      rawDataset: dataset,
      fileName,
      targetColumn: null,
      selectedFeatures: dataset.numericColumns,
      preparedData: null,
    }),

  setTargetColumn: (column) =>
    set((state) => ({
      targetColumn: column,
      selectedFeatures: (state.rawDataset?.numericColumns ?? []).filter(
        (c) => c !== column
      ),
      preparedData: null,
    })),

  setTaskType: (type) => set({ taskType: type, preparedData: null }),

  setSelectedFeatures: (features) =>
    set({ selectedFeatures: features, preparedData: null }),

  setTestSize: (size) => set({ testSize: size, preparedData: null }),

  setScaleFeatures: (scale) =>
    set({ scaleFeatures: scale, preparedData: null }),

  setPreparedData: (data) => set({ preparedData: data }),

  reset: () => set(initialState),
}));
