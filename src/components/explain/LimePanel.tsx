import { useState, useRef, useEffect, useCallback } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { limeExplain } from "../../engine/explain/lime.ts";
import { renderLimeBar, renderLimeFidelity } from "../../viz/lime-plots.ts";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Lightbulb } from "lucide-react";
import type { LimeExplanation } from "../../engine/types.ts";

export function LimePanel() {
  const result = useTrainingStore((s) => s.currentResult);
  const prepared = useDatasetStore((s) => s.preparedData);
  const addToast = useUIStore((s) => s.addToast);

  const [explanation, setExplanation] = useState<LimeExplanation | null>(null);
  const [computing, setComputing] = useState(false);
  const [instanceIdx, setInstanceIdx] = useState(0);

  const barRef = useRef<HTMLDivElement>(null);
  const fidelityRef = useRef<HTMLDivElement>(null);

  const canCompute = result && prepared && prepared.XTest.length > 0;

  const runLime = useCallback(() => {
    if (!result || !prepared) return;
    const idx = Math.min(instanceIdx, prepared.XTest.length - 1);
    setComputing(true);

    setTimeout(() => {
      const exp = limeExplain(
        result.finalModel,
        prepared.XTest[idx],
        prepared.XTrain,
        prepared.featureNames
      );
      setExplanation(exp);
      setComputing(false);
      addToast({ type: "success", message: `LIME explanation computed — Fidelity: ${(exp.r2 * 100).toFixed(1)}%` });
    }, 50);
  }, [result, prepared, instanceIdx, addToast]);

  useEffect(() => {
    if (!explanation) return;
    if (barRef.current) renderLimeBar(barRef.current, explanation);
    if (fidelityRef.current) renderLimeFidelity(fidelityRef.current, explanation);
  }, [explanation]);

  if (!canCompute) {
    return <EmptyState icon={Lightbulb} message="Train a model first to compute LIME explanations." />;
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <Button variant="primary" size="sm" onClick={runLime} disabled={computing}>
          {computing
            ? "Computing..."
            : explanation
            ? "Recompute LIME"
            : "Explain Instance"}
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
          <span className="text-text-dim text-xs">
            of {prepared?.XTest.length ?? 0}
          </span>
        </div>
      </div>

      {/* Instance feature values */}
      {explanation && prepared && (
        <div className="text-xs text-text-dim flex gap-3 flex-wrap">
          {prepared.featureNames.map((name, i) => (
            <span key={i}>
              <span className="text-text-secondary font-medium">{name}</span>={" "}
              <span className="font-mono text-violet-400">{prepared.XTest[instanceIdx]?.[i]?.toFixed(3) ?? "?"}</span>
            </span>
          ))}
        </div>
      )}

      {/* Fidelity indicator */}
      <div ref={fidelityRef} />

      {/* Bar chart */}
      <Card><div ref={barRef} className="min-h-[200px]" /></Card>
    </div>
  );
}
