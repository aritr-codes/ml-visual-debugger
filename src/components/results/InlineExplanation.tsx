import { useRef, useEffect, useMemo } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { computeKernelShap } from "../../engine/explain/shap.ts";
import { limeExplain } from "../../engine/explain/lime.ts";
import { renderShapForce } from "../../viz/shap-plots.ts";
import { renderLimeBar } from "../../viz/lime-plots.ts";
import { Card } from "../ui/Card.tsx";
import { X } from "lucide-react";

export function InlineExplanation() {
  const selectedInstance = useUIStore((s) => s.selectedInstance);
  const setSelectedInstance = useUIStore((s) => s.setSelectedInstance);
  const result = useTrainingStore((s) => s.currentResult);
  const prepared = useDatasetStore((s) => s.preparedData);

  const shapRef = useRef<HTMLDivElement>(null);
  const limeRef = useRef<HTMLDivElement>(null);

  const explanation = useMemo(() => {
    if (!selectedInstance || !result || !prepared) return null;

    const idx = selectedInstance.index;
    const instance = prepared.XTest[idx];
    if (!instance) return null;

    // Compute single-instance SHAP
    const shapValues = computeKernelShap(
      result.finalModel,
      [instance],
      prepared.XTrain.slice(0, 50),
      prepared.featureNames
    );

    // Compute LIME
    const limeResult = limeExplain(
      result.finalModel,
      instance,
      prepared.XTrain,
      prepared.featureNames
    );

    return { shapValues, limeResult, instance, idx };
  }, [selectedInstance, result, prepared]);

  useEffect(() => {
    if (!explanation) return;

    if (shapRef.current) {
      renderShapForce(
        shapRef.current,
        explanation.shapValues.values[0],
        explanation.shapValues.featureNames,
        explanation.instance,
        explanation.shapValues.baseValue
      );
    }

    if (limeRef.current) {
      renderLimeBar(limeRef.current, explanation.limeResult);
    }
  }, [explanation]);

  if (!explanation || !prepared) return null;

  return (
    <Card className="animate-tab-enter">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest">
          Instance #{explanation.idx} Explanation
        </h3>
        <button
          onClick={() => setSelectedInstance(null)}
          className="text-text-dim hover:text-text-muted transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* Feature values */}
      <div className="flex flex-wrap gap-2 mb-4">
        {prepared.featureNames.map((name, i) => (
          <div key={name} className="glass-card px-2 py-1 text-xs">
            <span className="text-text-muted">{name}: </span>
            <span className="font-mono text-violet-400">
              {explanation.instance[i]?.toFixed(3)}
            </span>
          </div>
        ))}
      </div>

      {/* Side-by-side SHAP + LIME */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <h4 className="text-[10px] text-text-dim uppercase tracking-wider mb-2">
            SHAP Force Plot
          </h4>
          <div ref={shapRef} className="min-h-[120px]" />
        </div>
        <div>
          <h4 className="text-[10px] text-text-dim uppercase tracking-wider mb-2">
            LIME Weights
          </h4>
          <div ref={limeRef} className="min-h-[120px]" />
        </div>
      </div>
    </Card>
  );
}
