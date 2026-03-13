import { useRef, useCallback, useEffect } from "react";
import { usePlaygroundStore } from "../store/playground-store.ts";
import { PlaygroundMLP } from "../engine/trainers/mlp.ts";
import type { NeuronOutput, NetworkWeightInfo } from "../engine/trainers/mlp.ts";
import { generateSyntheticDataset, isClassificationDataset } from "../engine/data/synthetic.ts";

export interface PlaygroundSnapshot {
  epoch: number;
  loss: number;
  outputGrid: Float64Array;
  neuronOutputs: NeuronOutput[];
  networkInfo: NetworkWeightInfo;
  accuracy?: number;
}

const GRID_RESOLUTION = 30;
const GRID_BOUNDS = { xMin: -1.5, xMax: 1.5, yMin: -1.5, yMax: 1.5 };

/**
 * Hook that manages the playground MLP engine + animation loop.
 * Returns current snapshot data and control functions.
 */
export function usePlayground() {
  const {
    datasetType, numSamples, noise, seed,
    hiddenLayers, activation, learningRate,
    isPlaying, setIsPlaying, setEpoch, setLoss,
  } = usePlaygroundStore();

  const mlpRef = useRef<PlaygroundMLP | null>(null);
  const dataRef = useRef<{ X: number[][]; y: number[] }>({ X: [], y: [] });
  const animRef = useRef<number | null>(null);
  const snapshotRef = useRef<PlaygroundSnapshot | null>(null);
  const onUpdateRef = useRef<((snap: PlaygroundSnapshot) => void) | null>(null);

  const isClassification = isClassificationDataset(datasetType);

  // Regenerate data + reset network when config changes
  const resetNetwork = useCallback(() => {
    const dataset = generateSyntheticDataset({ type: datasetType, numSamples, noise, seed });
    dataRef.current = { X: dataset.features, y: dataset.labels };

    const layerSizes = [2, ...hiddenLayers, 1];
    mlpRef.current = new PlaygroundMLP(layerSizes, activation, isClassification, `pg-${seed}`);

    setEpoch(0);
    setLoss(0);

    // Compute initial snapshot
    const snap = computeSnapshot(mlpRef.current);
    snapshotRef.current = snap;
    onUpdateRef.current?.(snap);
  }, [datasetType, numSamples, noise, seed, hiddenLayers, activation, isClassification, setEpoch, setLoss]);

  // Initialize on mount and when config changes
  useEffect(() => {
    resetNetwork();
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [resetNetwork]);

  // Animation loop
  useEffect(() => {
    if (!isPlaying) {
      if (animRef.current) {
        cancelAnimationFrame(animRef.current);
        animRef.current = null;
      }
      return;
    }

    const animate = () => {
      const mlp = mlpRef.current;
      if (!mlp) return;

      const { X, y } = dataRef.current;
      const loss = mlp.step(X, y, learningRate);

      setEpoch(mlp.epoch);
      setLoss(loss);

      const snap = computeSnapshot(mlp);
      snapshotRef.current = snap;
      onUpdateRef.current?.(snap);

      animRef.current = requestAnimationFrame(animate);
    };

    animRef.current = requestAnimationFrame(animate);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [isPlaying, learningRate, setEpoch, setLoss]);

  const stepOnce = useCallback(() => {
    const mlp = mlpRef.current;
    if (!mlp) return;

    const { X, y } = dataRef.current;
    const loss = mlp.step(X, y, learningRate);

    setEpoch(mlp.epoch);
    setLoss(loss);

    const snap = computeSnapshot(mlp);
    snapshotRef.current = snap;
    onUpdateRef.current?.(snap);
  }, [learningRate, setEpoch, setLoss]);

  const togglePlay = useCallback(() => {
    setIsPlaying(!isPlaying);
  }, [isPlaying, setIsPlaying]);

  return {
    snapshot: snapshotRef,
    data: dataRef,
    isClassification,
    resetNetwork,
    stepOnce,
    togglePlay,
    onUpdateRef,
  };
}

function computeSnapshot(mlp: PlaygroundMLP): PlaygroundSnapshot {
  const { xMin, xMax, yMin, yMax } = GRID_BOUNDS;
  const outputGrid = mlp.getOutputGrid(xMin, xMax, yMin, yMax, GRID_RESOLUTION);
  const neuronOutputs = mlp.getNeuronGrids(xMin, xMax, yMin, yMax, GRID_RESOLUTION);
  const networkInfo = mlp.getWeights();

  return {
    epoch: mlp.epoch,
    loss: 0,
    outputGrid,
    neuronOutputs,
    networkInfo,
  };
}
