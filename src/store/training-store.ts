import { create } from "zustand";
import type {
  TrainingResult,
  RunHistoryEntry,
} from "../engine/types.ts";

const MAX_RUN_HISTORY = 10;

interface TrainingState {
  // Current training
  selectedAlgorithm: string;
  hyperparams: Record<string, number | string>;
  isTraining: boolean;
  trainingProgress: number; // 0-1
  currentResult: TrainingResult | null;

  // Run history
  runHistory: RunHistoryEntry[];

  // Actions
  setSelectedAlgorithm: (algorithm: string) => void;
  setHyperparams: (params: Record<string, number | string>) => void;
  setIsTraining: (training: boolean) => void;
  setTrainingProgress: (progress: number) => void;
  setCurrentResult: (result: TrainingResult) => void;
  addToHistory: (entry: RunHistoryEntry) => void;
  clearHistory: () => void;
  reset: () => void;
}

export const useTrainingStore = create<TrainingState>((set) => ({
  selectedAlgorithm: "logistic_regression",
  hyperparams: {},
  isTraining: false,
  trainingProgress: 0,
  currentResult: null,
  runHistory: [],

  setSelectedAlgorithm: (algorithm) =>
    set({ selectedAlgorithm: algorithm, hyperparams: {} }),

  setHyperparams: (params) => set({ hyperparams: params }),
  setIsTraining: (training) => set({ isTraining: training }),
  setTrainingProgress: (progress) => set({ trainingProgress: progress }),
  setCurrentResult: (result) => set({ currentResult: result }),

  addToHistory: (entry) =>
    set((state) => ({
      runHistory: [entry, ...state.runHistory].slice(0, MAX_RUN_HISTORY),
    })),

  clearHistory: () => set({ runHistory: [] }),

  reset: () =>
    set({
      selectedAlgorithm: "logistic_regression",
      hyperparams: {},
      isTraining: false,
      trainingProgress: 0,
      currentResult: null,
    }),
}));
