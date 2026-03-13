import { create } from "zustand";
import type { SyntheticDatasetType } from "../engine/types.ts";

export type PlaygroundActivation = "tanh" | "relu" | "sigmoid" | "linear";

interface PlaygroundState {
  // Dataset
  datasetType: SyntheticDatasetType;
  numSamples: number;
  noise: number;
  seed: number;

  // Network architecture
  hiddenLayers: number[];  // e.g. [4, 4] = two hidden layers of 4 neurons each
  activation: PlaygroundActivation;
  learningRate: number;

  // Training state
  isPlaying: boolean;
  epoch: number;
  loss: number;

  // Actions
  setDatasetType: (type: SyntheticDatasetType) => void;
  setNumSamples: (n: number) => void;
  setNoise: (noise: number) => void;
  setSeed: (seed: number) => void;
  setHiddenLayers: (layers: number[]) => void;
  setActivation: (act: PlaygroundActivation) => void;
  setLearningRate: (lr: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setEpoch: (epoch: number) => void;
  setLoss: (loss: number) => void;
  addNeuron: (layerIdx: number) => void;
  removeNeuron: (layerIdx: number) => void;
  addLayer: () => void;
  removeLayer: () => void;
  resetPlayground: () => void;
}

const DEFAULTS = {
  datasetType: "circle" as SyntheticDatasetType,
  numSamples: 200,
  noise: 0.15,
  seed: 42,
  hiddenLayers: [4, 4],
  activation: "tanh" as PlaygroundActivation,
  learningRate: 0.03,
  isPlaying: false,
  epoch: 0,
  loss: 0,
};

export const usePlaygroundStore = create<PlaygroundState>((set) => ({
  ...DEFAULTS,

  setDatasetType: (type) => set({ datasetType: type }),
  setNumSamples: (n) => set({ numSamples: n }),
  setNoise: (noise) => set({ noise }),
  setSeed: (seed) => set({ seed }),
  setHiddenLayers: (layers) => set({ hiddenLayers: layers }),
  setActivation: (act) => set({ activation: act }),
  setLearningRate: (lr) => set({ learningRate: lr }),
  setIsPlaying: (playing) => set({ isPlaying: playing }),
  setEpoch: (epoch) => set({ epoch }),
  setLoss: (loss) => set({ loss }),

  addNeuron: (layerIdx) =>
    set((s) => {
      const layers = [...s.hiddenLayers];
      if (layers[layerIdx] < 8) layers[layerIdx]++;
      return { hiddenLayers: layers };
    }),

  removeNeuron: (layerIdx) =>
    set((s) => {
      const layers = [...s.hiddenLayers];
      if (layers[layerIdx] > 1) layers[layerIdx]--;
      return { hiddenLayers: layers };
    }),

  addLayer: () =>
    set((s) => {
      if (s.hiddenLayers.length >= 6) return s;
      return { hiddenLayers: [...s.hiddenLayers, 4] };
    }),

  removeLayer: () =>
    set((s) => {
      if (s.hiddenLayers.length <= 1) return s;
      return { hiddenLayers: s.hiddenLayers.slice(0, -1) };
    }),

  resetPlayground: () => set(DEFAULTS),
}));
