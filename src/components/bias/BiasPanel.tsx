import { useState, useRef, useEffect, useCallback } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { computeBiasMetrics } from "../../engine/bias/fairness.ts";
import {
  renderGroupSizes,
  renderClassificationBias,
  renderRegressionBias,
  renderPredictionDistribution,
} from "../../viz/bias-plots.ts";
import { makeGroups } from "../../engine/bias/fairness.ts";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { Select } from "../ui/Select.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Scale } from "lucide-react";
import type { BiasReport } from "../../engine/types.ts";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";

export function BiasPanel() {
  const result = useTrainingStore((s) => s.currentResult);
  const prepared = useDatasetStore((s) => s.preparedData);
  const addToast = useUIStore((s) => s.addToast);

  const [report, setReport] = useState<BiasReport | null>(null);
  const [computing, setComputing] = useState(false);
  const [featureIdx, setFeatureIdx] = useState(0);

  const sizesRef = useRef<HTMLDivElement>(null);
  const metricsRef = useRef<HTMLDivElement>(null);
  const distRef = useRef<HTMLDivElement>(null);

  const canCompute =
    result && prepared && prepared.XTest.length > 0 && prepared.featureNames.length > 0;

  const runBias = useCallback(() => {
    if (!result || !prepared) return;
    setComputing(true);

    setTimeout(() => {
      const idx = Math.min(featureIdx, prepared.featureNames.length - 1);
      const sensitiveFeature = prepared.featureNames[idx];
      const sensitiveValues = prepared.XTest.map((row) => row[idx]);

      const biasReport = computeBiasMetrics(
        result.finalModel,
        prepared.XTest,
        prepared.yTest,
        sensitiveValues,
        sensitiveFeature,
        prepared.taskType
      );
      setReport(biasReport);
      setComputing(false);
      addToast({ type: "success", message: `Bias analysis complete for ${sensitiveFeature}` });
    }, 50);
  }, [result, prepared, featureIdx, addToast]);

  useEffect(() => {
    if (!report || !result || !prepared) return;

    if (sizesRef.current) renderGroupSizes(sizesRef.current, report);

    if (metricsRef.current) {
      if (report.taskType === "classification") {
        renderClassificationBias(metricsRef.current, report);
      } else {
        renderRegressionBias(metricsRef.current, report);
      }
    }

    if (distRef.current) {
      const idx = Math.min(featureIdx, prepared.featureNames.length - 1);
      const sensitiveValues = prepared.XTest.map((row) => row[idx]);
      const { groupIds, groupLabels } = makeGroups(
        sensitiveValues,
        prepared.featureNames[idx]
      );
      const yPred = result.finalModel.predict(prepared.XTest);
      renderPredictionDistribution(
        distRef.current,
        yPred,
        groupIds,
        groupLabels
      );
    }
  }, [report, result, prepared, featureIdx]);

  if (!canCompute) {
    return <EmptyState icon={Scale} message="Train a model first to analyze bias and fairness." />;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <NarrativeBanner tab="bias" />
      {/* Controls */}
      <div className="flex items-center gap-4 flex-wrap">
        <Button variant="primary" size="sm" onClick={runBias} disabled={computing}>
          {computing
            ? "Analyzing..."
            : report
              ? "Recompute Bias"
              : "Analyze Bias"}
        </Button>

        <Select
          label="Sensitive feature"
          value={featureIdx}
          onChange={(e) => setFeatureIdx(Number(e.target.value))}
          className="w-40"
        >
          {prepared?.featureNames.map((name, i) => (
            <option key={i} value={i}>
              {name}
            </option>
          ))}
        </Select>
      </div>

      {/* Summary metrics */}
      {report && (
        <div className="glass-card p-3 text-sm space-y-1">
          <div className="flex gap-6 flex-wrap">
            <span className="text-text-secondary">
              Task: <span className="font-medium text-violet-400">{report.taskType}</span>
            </span>
            <span className="text-text-secondary">
              Groups: <span className="font-medium text-violet-400">{report.groupLabels.length}</span>
            </span>
            {report.demographicParityDiff != null && (
              <span className="text-text-secondary">
                Demographic Parity Diff:{" "}
                <span
                  className={`font-mono font-medium ${
                    report.demographicParityDiff > 0.1
                      ? "text-red-400"
                      : "text-green-400"
                  }`}
                >
                  {report.demographicParityDiff.toFixed(4)}
                </span>
              </span>
            )}
            {report.equalizedOddsDiff != null && (
              <span className="text-text-secondary">
                Equalized Odds Diff:{" "}
                <span
                  className={`font-mono font-medium ${
                    report.equalizedOddsDiff > 0.1
                      ? "text-red-400"
                      : "text-green-400"
                  }`}
                >
                  {report.equalizedOddsDiff.toFixed(4)}
                </span>
              </span>
            )}
          </div>
          {report.demographicParityDiff != null &&
            report.demographicParityDiff > 0.1 && (
              <p className="text-amber-400 text-xs mt-1">
                Demographic parity difference &gt; 0.1 suggests potential bias
                across groups.
              </p>
            )}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card><div ref={sizesRef} /></Card>
        <Card><div ref={distRef} /></Card>
      </div>

      <Card><div ref={metricsRef} /></Card>
    </div>
  );
}
