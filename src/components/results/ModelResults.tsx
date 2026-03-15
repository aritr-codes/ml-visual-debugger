import { useRef, useEffect, useMemo, useCallback } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import type { InstanceSource } from "../../store/ui-store.ts";
import {
  renderConfusionMatrix,
  renderROCCurve,
  renderActualVsPredicted,
  renderResiduals,
  renderResidualDistribution,
  computeClassificationMetrics,
  computeRegressionMetrics,
} from "../../viz/metrics-plots.ts";
import type { ChartInteractionOptions } from "../../viz/metrics-plots.ts";
import { CVSummary } from "./CVSummary.tsx";
import { InlineExplanation } from "./InlineExplanation.tsx";
import { InstanceBrowser } from "./InstanceBrowser.tsx";
import { Card } from "../ui/Card.tsx";
import { Badge } from "../ui/Badge.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Trophy } from "lucide-react";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";
import { SmartAnnotation } from "../shared/SmartAnnotation.tsx";
import { useNarrative } from "../../hooks/useNarrative.ts";

export function ModelResults() {
  const result = useTrainingStore((s) => s.currentResult);
  const lastCVResult = useTrainingStore((s) => s.lastCVResult);
  const prepared = useDatasetStore((s) => s.preparedData);
  const tutorialMode = useUIStore((s) => s.tutorialMode);
  const selectedInstance = useUIStore((s) => s.selectedInstance);
  const setSelectedInstance = useUIStore((s) => s.setSelectedInstance);

  const { annotations } = useNarrative("results");

  const plot1Ref = useRef<HTMLDivElement>(null);
  const plot2Ref = useRef<HTMLDivElement>(null);
  const plot3Ref = useRef<HTMLDivElement>(null);

  const predictions = useMemo(() => {
    if (!result || !prepared) return null;
    const yPred = result.finalModel.predict(prepared.XTest);
    return { yPred };
  }, [result, prepared]);

  const metrics = useMemo(() => {
    if (!predictions || !prepared) return null;
    if (prepared.taskType === "classification") {
      return {
        type: "classification" as const,
        ...computeClassificationMetrics(prepared.yTest, predictions.yPred),
      };
    }
    return {
      type: "regression" as const,
      ...computeRegressionMetrics(prepared.yTest, predictions.yPred),
    };
  }, [predictions, prepared]);

  const handlePointClick = useCallback(
    (index: number, source: InstanceSource) => {
      const isAlreadySelected = selectedInstance?.index === index;
      setSelectedInstance(isAlreadySelected ? null : { index, source });
    },
    [selectedInstance, setSelectedInstance]
  );

  useEffect(() => {
    if (!predictions || !prepared || !result) return;

    const interaction: ChartInteractionOptions = {
      onPointClick: (index) => handlePointClick(index, "scatter"),
      selectedIndex: selectedInstance?.index ?? null,
    };

    if (prepared.taskType === "classification") {
      if (plot1Ref.current) {
        const cmInteraction: ChartInteractionOptions = {
          onPointClick: (index) => handlePointClick(index, "confusion"),
          selectedIndex: selectedInstance?.index ?? null,
        };
        renderConfusionMatrix(plot1Ref.current, prepared.yTest, predictions.yPred, undefined, undefined, undefined, tutorialMode, cmInteraction);
      }
      if (plot2Ref.current && result.finalModel.predictProba) {
        const proba = result.finalModel.predictProba(prepared.XTest);
        renderROCCurve(plot2Ref.current, prepared.yTest, proba, undefined, undefined, undefined, tutorialMode);
      } else if (plot2Ref.current) {
        plot2Ref.current.innerHTML =
          '<div class="text-text-dim text-center py-8 text-sm">ROC curve requires probability predictions (predictProba).</div>';
      }
    } else {
      if (plot1Ref.current) renderActualVsPredicted(plot1Ref.current, prepared.yTest, predictions.yPred, undefined, undefined, interaction);
      if (plot2Ref.current) {
        const residInteraction: ChartInteractionOptions = {
          onPointClick: (index) => handlePointClick(index, "residual"),
          selectedIndex: selectedInstance?.index ?? null,
        };
        renderResiduals(plot2Ref.current, prepared.yTest, predictions.yPred, undefined, undefined, residInteraction);
      }
      if (plot3Ref.current) renderResidualDistribution(plot3Ref.current, prepared.yTest, predictions.yPred);
    }
  }, [predictions, prepared, result, tutorialMode, selectedInstance, handlePointClick]);

  if (!result || !prepared) {
    return <EmptyState icon={Trophy} message="Train a model first to see results." />;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <NarrativeBanner tab="results" />
      {/* CV Summary */}
      {lastCVResult && (
        <CVSummary cvResult={lastCVResult} taskType={prepared.taskType} />
      )}

      {/* Metrics summary */}
      <Card glow>
        <div className="flex items-center gap-3 mb-4">
          <h3 className="text-sm font-semibold text-violet-400">
            {result.algorithm.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
          </h3>
          <Badge variant={prepared.taskType === "classification" ? "violet" : "green"}>
            {prepared.taskType}
          </Badge>
          <span className="text-xs text-text-dim font-mono">
            {result.trainingTime.toFixed(0)}ms
          </span>
          {result.earlyStopEpoch && (
            <Badge variant="amber">
              Early stop @ {result.earlyStopEpoch}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {metrics?.type === "classification" ? (
            <>
              <MetricCard label="Accuracy" value={metrics.accuracy} />
              <MetricCard label="Precision" value={metrics.precision} />
              <MetricCard label="Recall" value={metrics.recall} />
              <MetricCard label="F1 Score" value={metrics.f1} />
            </>
          ) : metrics?.type === "regression" ? (
            <>
              <MetricCard label="R²" value={metrics.r2} />
              <MetricCard label="RMSE" value={metrics.rmse} fmt="fixed" />
              <MetricCard label="MAE" value={metrics.mae} fmt="fixed" />
              <MetricCard label="MSE" value={metrics.mse} fmt="fixed" />
            </>
          ) : null}
        </div>
        {annotations.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {annotations.map((anno, i) => (
              <SmartAnnotation key={i} type={anno.type} text={anno.text} variant={anno.variant} />
            ))}
          </div>
        )}
      </Card>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card><div ref={plot1Ref} /></Card>
        <Card><div ref={plot2Ref} /></Card>
      </div>

      {prepared.taskType === "regression" && (
        <Card><div ref={plot3Ref} /></Card>
      )}

      {/* Inline Explanation (shown when instance selected) */}
      <InlineExplanation />

      {/* Instance Browser */}
      <InstanceBrowser />

      <div className="text-xs text-text-dim">
        Evaluated on {prepared.XTest.length} test samples &middot;{" "}
        {prepared.featureNames.length} features
        {selectedInstance && (
          <> &middot; Selected: Instance #{selectedInstance.index} ({selectedInstance.source})</>
        )}
      </div>
    </div>
  );
}

function MetricCard({ label, value, fmt = "percent" }: { label: string; value: number; fmt?: "percent" | "fixed" }) {
  const display = fmt === "percent" ? (value * 100).toFixed(1) + "%" : value.toFixed(4);
  return (
    <div className="glass-card p-3 text-center">
      <div className="text-[10px] text-text-dim uppercase tracking-wider mb-1">{label}</div>
      <div className="text-xl font-bold font-mono text-violet-400">{display}</div>
    </div>
  );
}
