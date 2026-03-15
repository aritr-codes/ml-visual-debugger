import { useEffect, useRef, useCallback } from "react";
import { usePlaygroundStore } from "../../store/playground-store.ts";
import { usePlayground } from "../../hooks/usePlayground.ts";
import type { PlaygroundSnapshot } from "../../hooks/usePlayground.ts";
import { renderNeuronGrids } from "../../viz/neuron-grid.ts";
import { renderNetworkDiagram } from "../../viz/network-diagram.ts";
import { renderPlaygroundBoundary } from "../../viz/playground-boundary.ts";
import { getDatasetLabel } from "../../engine/data/synthetic.ts";
import type { SyntheticDatasetType } from "../../engine/types.ts";
import type { PlaygroundActivation } from "../../store/playground-store.ts";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { Select } from "../ui/Select.tsx";
import { Slider } from "../ui/Slider.tsx";
import { Play, Pause, StepForward, RotateCcw } from "lucide-react";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";

const CLASSIFICATION_DATASETS: SyntheticDatasetType[] = ["circle", "xor", "spiral", "gaussian"];

export function PlaygroundMode() {
  const store = usePlaygroundStore();
  const { snapshot, data, isClassification, resetNetwork, stepOnce, togglePlay, onUpdateRef } = usePlayground();

  const boundaryRef = useRef<HTMLDivElement>(null);
  const neuronRef = useRef<HTMLDivElement>(null);
  const networkRef = useRef<HTMLDivElement>(null);

  // Render callback
  const renderAll = useCallback((snap: PlaygroundSnapshot) => {
    if (boundaryRef.current) {
      renderPlaygroundBoundary(
        boundaryRef.current,
        snap.outputGrid,
        30,
        data.current.X,
        data.current.y,
        isClassification
      );
    }
    if (neuronRef.current) {
      renderNeuronGrids(
        neuronRef.current,
        snap.neuronOutputs,
        snap.outputGrid,
        snap.networkInfo,
        30
      );
    }
    if (networkRef.current) {
      renderNetworkDiagram(networkRef.current, snap.networkInfo);
    }
  }, [data, isClassification]);

  // Wire up update callback
  useEffect(() => {
    onUpdateRef.current = renderAll;
    // Render initial state
    if (snapshot.current) renderAll(snapshot.current);
  }, [renderAll, onUpdateRef, snapshot]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <NarrativeBanner tab="playground" />
      {/* Top controls bar */}
      <Card>
        <div className="flex items-center gap-4 flex-wrap">
          {/* Play / Pause / Step */}
          <div className="flex items-center gap-2">
            {store.isPlaying ? (
              <Button variant="danger" size="sm" icon={Pause} onClick={togglePlay}>Pause</Button>
            ) : (
              <Button variant="primary" size="sm" icon={Play} onClick={togglePlay}>Play</Button>
            )}
            <Button variant="secondary" size="sm" icon={StepForward} onClick={stepOnce} disabled={store.isPlaying}>
              Step
            </Button>
            <Button variant="ghost" size="sm" icon={RotateCcw} onClick={resetNetwork}>Reset</Button>
          </div>

          {/* Epoch + Loss display */}
          <div className="flex items-center gap-4 text-sm">
            <span className="text-text-muted">Epoch: <span className="font-mono text-violet-400">{store.epoch}</span></span>
            <span className="text-text-muted">Loss: <span className="font-mono text-violet-400">{store.loss.toFixed(4)}</span></span>
          </div>

          {/* Learning rate */}
          <Select
            value={store.learningRate}
            onChange={(e) => store.setLearningRate(Number(e.target.value))}
            className="w-24"
          >
            <option value={0.001}>LR: 0.001</option>
            <option value={0.003}>LR: 0.003</option>
            <option value={0.01}>LR: 0.01</option>
            <option value={0.03}>LR: 0.03</option>
            <option value={0.1}>LR: 0.1</option>
            <option value={0.3}>LR: 0.3</option>
            <option value={1}>LR: 1</option>
          </Select>

          {/* Activation */}
          <Select
            value={store.activation}
            onChange={(e) => store.setActivation(e.target.value as PlaygroundActivation)}
            className="w-28"
          >
            <option value="tanh">Tanh</option>
            <option value="relu">ReLU</option>
            <option value="sigmoid">Sigmoid</option>
            <option value="linear">Linear</option>
          </Select>
        </div>
      </Card>

      <div className="flex gap-4">
        {/* Left sidebar: dataset + architecture */}
        <div className="w-56 flex-shrink-0 space-y-4">
          {/* Dataset picker */}
          <Card>
            <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest mb-3">Dataset</h3>
            <div className="grid grid-cols-2 gap-1.5">
              {CLASSIFICATION_DATASETS.map((type) => (
                <button
                  key={type}
                  onClick={() => store.setDatasetType(type)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer ${
                    store.datasetType === type
                      ? "bg-violet-600 text-white"
                      : "bg-void-800 text-text-muted hover:bg-void-700 hover:text-text-secondary"
                  }`}
                >
                  {getDatasetLabel(type)}
                </button>
              ))}
            </div>

            <div className="mt-3 space-y-2">
              <Slider
                label="Noise"
                min={0}
                max={0.5}
                step={0.01}
                value={store.noise}
                onChange={(v) => store.setNoise(v)}
              />
              <Slider
                label="Samples"
                min={50}
                max={500}
                step={50}
                value={store.numSamples}
                onChange={(v) => store.setNumSamples(v)}
              />
            </div>
          </Card>

          {/* Architecture controls */}
          <Card>
            <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest mb-3">Architecture</h3>
            <div className="space-y-2">
              {store.hiddenLayers.map((size, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-xs text-text-dim w-8 font-mono">H{idx + 1}</span>
                  <button
                    onClick={() => store.removeNeuron(idx)}
                    className="w-6 h-6 bg-void-800 border border-void-700 rounded text-xs text-text-muted hover:bg-void-700 hover:text-text-secondary flex items-center justify-center transition-colors cursor-pointer"
                  >
                    -
                  </button>
                  <span className="text-sm font-mono w-4 text-center text-violet-400">{size}</span>
                  <button
                    onClick={() => store.addNeuron(idx)}
                    className="w-6 h-6 bg-void-800 border border-void-700 rounded text-xs text-text-muted hover:bg-void-700 hover:text-text-secondary flex items-center justify-center transition-colors cursor-pointer"
                  >
                    +
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={store.addLayer}
                disabled={store.hiddenLayers.length >= 6}
                className="flex-1"
              >
                + Layer
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={store.removeLayer}
                disabled={store.hiddenLayers.length <= 1}
                className="flex-1"
              >
                - Layer
              </Button>
            </div>
          </Card>
        </div>

        {/* Main visualization area */}
        <div className="flex-1 space-y-4">
          <Card>
            <h3 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Decision Boundary</h3>
            <div ref={boundaryRef} />
          </Card>

          <Card>
            <h3 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Per-Neuron Activations</h3>
            <div ref={neuronRef} />
          </Card>

          <Card>
            <h3 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Network Topology</h3>
            <div ref={networkRef} />
          </Card>
        </div>
      </div>
    </div>
  );
}
