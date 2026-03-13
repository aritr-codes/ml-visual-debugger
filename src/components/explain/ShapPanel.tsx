import { useState, useRef, useEffect, useCallback } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { computeKernelShap } from "../../engine/explain/shap.ts";
import {
  renderShapBeeswarm,
  renderShapBar,
  renderShapForce,
  renderShapDependence,
} from "../../viz/shap-plots.ts";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { Select } from "../ui/Select.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Lightbulb } from "lucide-react";
import type { ShapValues } from "../../engine/types.ts";

type PlotType = "beeswarm" | "bar" | "force" | "dependence";

export function ShapPanel() {
  const result = useTrainingStore((s) => s.currentResult);
  const prepared = useDatasetStore((s) => s.preparedData);
  const addToast = useUIStore((s) => s.addToast);
  const tutorialMode = useUIStore((s) => s.tutorialMode);

  const [shapResult, setShapResult] = useState<ShapValues | null>(null);
  const [computing, setComputing] = useState(false);
  const [plotType, setPlotType] = useState<PlotType>("beeswarm");
  const [instanceIdx, setInstanceIdx] = useState(0);
  const [featureIdx, setFeatureIdx] = useState(0);

  const plotRef = useRef<HTMLDivElement>(null);

  const canCompute = result && prepared && prepared.XTest.length > 0;

  const runShap = useCallback(() => {
    if (!result || !prepared) return;
    setComputing(true);

    setTimeout(() => {
      const shapValues = computeKernelShap(
        result.finalModel,
        prepared.XTest.slice(0, 100),
        prepared.XTrain.slice(0, 50),
        prepared.featureNames
      );
      setShapResult(shapValues);
      setComputing(false);
      addToast({ type: "success", message: `SHAP values computed for ${shapValues.values.length} samples` });
    }, 50);
  }, [result, prepared, addToast]);

  useEffect(() => {
    if (!shapResult || !plotRef.current || !prepared) return;

    const container = plotRef.current;
    const featureValues = prepared.XTest.slice(0, shapResult.values.length);

    switch (plotType) {
      case "beeswarm":
        renderShapBeeswarm(container, shapResult, featureValues, undefined, undefined, tutorialMode);
        break;
      case "bar":
        renderShapBar(container, shapResult);
        break;
      case "force":
        renderShapForce(
          container,
          shapResult.values[instanceIdx] ?? shapResult.values[0],
          shapResult.featureNames,
          featureValues[instanceIdx] ?? featureValues[0],
          shapResult.baseValue
        );
        break;
      case "dependence":
        renderShapDependence(
          container,
          shapResult,
          featureValues,
          featureIdx
        );
        break;
    }
  }, [shapResult, plotType, instanceIdx, featureIdx, prepared, tutorialMode]);

  if (!canCompute) {
    return <EmptyState icon={Lightbulb} message="Train a model first to compute SHAP explanations." />;
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <Button variant="primary" size="sm" onClick={runShap} disabled={computing}>
          {computing ? "Computing..." : shapResult ? "Recompute SHAP" : "Compute SHAP Values"}
        </Button>

        {shapResult && (
          <>
            <div className="inline-flex bg-void-800 rounded-lg p-0.5">
              {(["beeswarm", "bar", "force", "dependence"] as PlotType[]).map(
                (type) => (
                  <button
                    key={type}
                    onClick={() => setPlotType(type)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-all duration-200 cursor-pointer ${
                      plotType === type
                        ? "bg-violet-600 text-white shadow-sm"
                        : "text-text-muted hover:text-text-secondary"
                    }`}
                  >
                    {type}
                  </button>
                )
              )}
            </div>

            {plotType === "force" && (
              <div className="flex items-center gap-2 text-sm">
                <label className="text-text-dim text-xs">Instance:</label>
                <input
                  type="number"
                  min={0}
                  max={shapResult.values.length - 1}
                  value={instanceIdx}
                  onChange={(e) => setInstanceIdx(Number(e.target.value))}
                  className="w-16 bg-void-800 border border-void-700 text-text-primary rounded-lg px-2 py-1 text-sm font-mono focus:border-violet-400 focus:ring-2 focus:ring-violet-500/50 focus:outline-none"
                />
              </div>
            )}

            {plotType === "dependence" && prepared && (
              <Select
                value={featureIdx}
                onChange={(e) => setFeatureIdx(Number(e.target.value))}
                className="w-36"
              >
                {prepared.featureNames.map((name, i) => (
                  <option key={i} value={i}>
                    {name}
                  </option>
                ))}
              </Select>
            )}
          </>
        )}
      </div>

      {/* Info */}
      {shapResult && (
        <div className="text-xs text-text-dim">
          Computed on {shapResult.values.length} test samples &middot;{" "}
          Base value: <span className="font-mono text-violet-400">{shapResult.baseValue.toFixed(4)}</span> &middot;{" "}
          {shapResult.featureNames.length} features
        </div>
      )}

      {/* Plot */}
      <Card><div ref={plotRef} className="min-h-[200px]" /></Card>
    </div>
  );
}
