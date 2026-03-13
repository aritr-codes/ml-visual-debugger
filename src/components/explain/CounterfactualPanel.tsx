import { useState, useRef, useEffect, useCallback } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { findCounterfactual } from "../../engine/explain/counterfactual.ts";
import {
  renderCounterfactualComparison,
  renderCounterfactualChanges,
} from "../../viz/counterfactual-plots.ts";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Lightbulb } from "lucide-react";
import type { Counterfactual } from "../../engine/types.ts";

export function CounterfactualPanel() {
  const result = useTrainingStore((s) => s.currentResult);
  const prepared = useDatasetStore((s) => s.preparedData);
  const addToast = useUIStore((s) => s.addToast);

  const [cfResult, setCfResult] = useState<Counterfactual | null>(null);
  const [computing, setComputing] = useState(false);
  const [instanceIdx, setInstanceIdx] = useState(0);

  const compRef = useRef<HTMLDivElement>(null);
  const changesRef = useRef<HTMLDivElement>(null);

  const canCompute = result && prepared && prepared.XTest.length > 0;

  const runCF = useCallback(() => {
    if (!result || !prepared) return;
    const idx = Math.min(instanceIdx, prepared.XTest.length - 1);
    setComputing(true);

    setTimeout(() => {
      const cf = findCounterfactual(
        result.finalModel,
        prepared.XTest[idx],
        prepared.featureNames,
        prepared.XTrain
      );
      setCfResult(cf);
      setComputing(false);
      if (cf.changes.length > 0) {
        addToast({ type: "success", message: `Counterfactual found — ${cf.changes.length} feature changes` });
      } else {
        addToast({ type: "warning", message: "No single-feature counterfactual found" });
      }
    }, 50);
  }, [result, prepared, instanceIdx, addToast]);

  useEffect(() => {
    if (!cfResult) return;
    if (compRef.current) renderCounterfactualComparison(compRef.current, cfResult);
    if (changesRef.current) renderCounterfactualChanges(changesRef.current, cfResult);
  }, [cfResult]);

  if (!canCompute) {
    return <EmptyState icon={Lightbulb} message="Train a model first to find counterfactual explanations." />;
  }

  const originalPred = cfResult
    ? result!.finalModel.predict([cfResult.original])[0]
    : null;
  const cfPred =
    cfResult && cfResult.changes.length > 0
      ? result!.finalModel.predict([cfResult.counterfactual])[0]
      : null;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <Button variant="primary" size="sm" onClick={runCF} disabled={computing}>
          {computing
            ? "Searching..."
            : cfResult
            ? "Find New Counterfactual"
            : "Find Counterfactual"}
        </Button>

        <div className="flex items-center gap-2 text-sm">
          <label className="text-text-dim text-xs">Test instance:</label>
          <input
            type="number"
            min={0}
            max={(prepared?.XTest.length ?? 1) - 1}
            value={instanceIdx}
            onChange={(e) => setInstanceIdx(Number(e.target.value))}
            className="w-16 bg-void-800 border border-void-700 text-text-primary rounded-lg px-2 py-1 text-sm font-mono focus:border-violet-400 focus:ring-2 focus:ring-violet-500/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Prediction summary */}
      {cfResult && (
        <div className="glass-card p-3 text-sm space-y-1">
          <div className="flex gap-6">
            <span className="text-text-secondary">
              Original prediction:{" "}
              <span className="font-mono text-violet-400 font-medium">
                {originalPred != null ? originalPred.toFixed(4) : "\u2014"}
              </span>
            </span>
            {cfPred != null && (
              <span className="text-text-secondary">
                Counterfactual prediction:{" "}
                <span className="font-mono text-red-400 font-medium">{cfPred.toFixed(4)}</span>
              </span>
            )}
          </div>
          {cfResult.changes.length === 0 && (
            <p className="text-amber-400 text-xs">
              No single-feature change found that alters the prediction.
            </p>
          )}
          {cfResult.changes.length > 0 && (
            <p className="text-text-dim text-xs">
              Found {cfResult.changes.length} possible feature changes
              (sorted by minimal change needed).
            </p>
          )}
        </div>
      )}

      {/* Plots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <h4 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">
            Original vs Counterfactual
          </h4>
          <div ref={compRef} />
        </Card>
        <Card>
          <h4 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Feature Changes Needed</h4>
          <div ref={changesRef} />
        </Card>
      </div>
    </div>
  );
}
