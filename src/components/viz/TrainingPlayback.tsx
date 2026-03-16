import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useD3 } from "../../hooks/useD3.ts";
import { renderBoundary, renderModelBoundary } from "../../viz/boundary.ts";
import { renderLossChart, renderCoefficientChart } from "../../viz/loss-chart.ts";
import { renderGradientPathRegression, renderGradientPathClassification } from "../../viz/gradient-path.ts";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { Select } from "../ui/Select.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Play, Pause, SkipBack, SkipForward, RotateCcw, Eye } from "lucide-react";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";

export function TrainingPlayback() {
  const currentResult = useTrainingStore((s) => s.currentResult);
  const preparedData = useDatasetStore((s) => s.preparedData);
  const featureNames = preparedData?.featureNames ?? [];

  const [snapshotIdx, setSnapshotIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(100);
  const animRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);

  const snapshots = currentResult?.snapshots ?? [];
  const totalSnapshots = snapshots.length;

  useEffect(() => {
    if (!isPlaying || totalSnapshots === 0) return;

    const animate = (timestamp: number) => {
      if (timestamp - lastTimeRef.current >= playSpeed) {
        lastTimeRef.current = timestamp;
        setSnapshotIdx((prev) => {
          if (prev >= totalSnapshots - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }
      animRef.current = requestAnimationFrame(animate);
    };

    animRef.current = requestAnimationFrame(animate);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [isPlaying, playSpeed, totalSnapshots]);

  const play = useCallback(() => {
    if (snapshotIdx >= totalSnapshots - 1) setSnapshotIdx(0);
    setIsPlaying(true);
  }, [snapshotIdx, totalSnapshots]);

  const pause = useCallback(() => setIsPlaying(false), []);
  const stepForward = useCallback(() => setSnapshotIdx((i) => Math.min(i + 1, totalSnapshots - 1)), [totalSnapshots]);
  const stepBack = useCallback(() => setSnapshotIdx((i) => Math.max(i - 1, 0)), []);
  const reset = useCallback(() => { setIsPlaying(false); setSnapshotIdx(0); }, []);

  if (!currentResult || totalSnapshots === 0) {
    return (
      <EmptyState icon={Eye} message="Train a model first to see the visualization." />
    );
  }

  const currentSnapshot = snapshots[snapshotIdx];
  const isClassification = currentResult.taskType === "classification";
  const hasCoef = currentSnapshot.parameters.coef !== undefined;
  const hasModel = currentSnapshot.parameters.model !== undefined;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <NarrativeBanner tab="viz" />
      {/* Controls */}
      <Card>
        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={reset}>Reset</Button>
          <Button variant="secondary" size="sm" icon={SkipBack} onClick={stepBack} />
          {isPlaying ? (
            <Button variant="danger" size="sm" icon={Pause} onClick={pause}>Pause</Button>
          ) : (
            <Button variant="primary" size="sm" icon={Play} onClick={play}>Play</Button>
          )}
          <Button variant="secondary" size="sm" icon={SkipForward} onClick={stepForward} />

          <input
            type="range"
            min={0}
            max={totalSnapshots - 1}
            value={snapshotIdx}
            onChange={(e) => { setIsPlaying(false); setSnapshotIdx(Number(e.target.value)); }}
            className="slider-void flex-1 min-w-[200px]"
          />

          <span className="text-xs text-text-muted font-mono min-w-[80px] text-right">
            {snapshotIdx + 1} / {totalSnapshots}
          </span>

          <Select
            value={playSpeed}
            onChange={(e) => setPlaySpeed(Number(e.target.value))}
            className="w-24"
          >
            <option value={200}>0.5x</option>
            <option value={100}>1x</option>
            <option value={50}>2x</option>
            <option value={25}>4x</option>
          </Select>
        </div>

        {/* Metrics display */}
        <div className="flex gap-4 mt-3 text-sm flex-wrap">
          <span className="text-text-secondary">
            Iteration: <span className="font-mono text-violet-400">{currentSnapshot.iteration}</span>
          </span>
          {Object.entries(currentSnapshot.metrics).map(([key, val]) => (
            <span key={key} className="text-text-muted">
              {key}: <span className="font-mono text-violet-400">{val.toFixed(4)}</span>
            </span>
          ))}
          <span className="text-text-dim ml-auto font-mono text-xs">
            {currentResult.algorithm} | {currentResult.trainingTime.toFixed(2)}s
          </span>
        </div>
      </Card>

      {/* Visualization panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isClassification && hasCoef && preparedData && (
          <Card>
            <h3 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Decision Boundary</h3>
            <BoundaryPanel snapshot={currentSnapshot} XTrain={preparedData.XTrain} yTrain={preparedData.yTrain} featureNames={featureNames} />
          </Card>
        )}
        {isClassification && !hasCoef && hasModel && preparedData && (
          <Card>
            <h3 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Decision Boundary</h3>
            <ModelBoundaryPanel snapshot={currentSnapshot} XTrain={preparedData.XTrain} yTrain={preparedData.yTrain} featureNames={featureNames} />
          </Card>
        )}

        <Card>
          <h3 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Training Metrics</h3>
          <LossPanel snapshots={snapshots.slice(0, snapshotIdx + 1)} earlyStopEpoch={currentResult?.earlyStopEpoch} />
        </Card>

        {hasCoef && (
          <Card>
            <h3 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Coefficient Evolution</h3>
            <CoefficientPanel snapshots={snapshots.slice(0, snapshotIdx + 1)} featureNames={featureNames} />
          </Card>
        )}

        {hasCoef && preparedData && (
          <Card>
            <h3 className="text-xs font-semibold text-text-dim uppercase tracking-widest mb-3">Gradient Descent Path</h3>
            <GradientPanel snapshots={snapshots.slice(0, snapshotIdx + 1)} XTrain={preparedData.XTrain} yTrain={preparedData.yTrain} taskType={currentResult.taskType} featureNames={featureNames} />
          </Card>
        )}
      </div>
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Pick two feature indices with highest variance for boundary visualization. */
function pickBoundaryFeatures(XTrain: number[][], featureNames: string[]): { featureX: number; featureY: number; featureNameX: string; featureNameY: string } {
  if (XTrain.length === 0 || XTrain[0].length < 2) {
    return { featureX: 0, featureY: Math.min(1, (XTrain[0]?.length ?? 1) - 1), featureNameX: featureNames[0] ?? "Feature 1", featureNameY: featureNames[1] ?? "Feature 2" };
  }

  const nFeatures = XTrain[0].length;
  const variances: { idx: number; variance: number }[] = [];

  for (let f = 0; f < nFeatures; f++) {
    const vals = XTrain.map(row => row[f]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((a, v) => a + (v - mean) ** 2, 0) / vals.length;
    variances.push({ idx: f, variance });
  }

  variances.sort((a, b) => b.variance - a.variance);
  const fx = variances[0].idx;
  const fy = variances[1].idx;

  return {
    featureX: fx,
    featureY: fy,
    featureNameX: featureNames[fx] ?? `Feature ${fx + 1}`,
    featureNameY: featureNames[fy] ?? `Feature ${fy + 1}`,
  };
}

// ── Sub-components ─────────────────────────────────────────────────────────

function BoundaryPanel({ snapshot, XTrain, yTrain, featureNames }: {
  snapshot: NonNullable<ReturnType<typeof useTrainingStore.getState>["currentResult"]>["snapshots"][0];
  XTrain: number[][]; yTrain: number[]; featureNames: string[];
}) {
  const features = useMemo(() => pickBoundaryFeatures(XTrain, featureNames), [XTrain, featureNames]);
  const ref = useD3<HTMLDivElement>(
    (el) => renderBoundary(el, snapshot, XTrain, yTrain, features),
    [snapshot, XTrain, yTrain, features]
  );
  return <div ref={ref} />;
}

function ModelBoundaryPanel({ snapshot, XTrain, yTrain, featureNames }: {
  snapshot: NonNullable<ReturnType<typeof useTrainingStore.getState>["currentResult"]>["snapshots"][0];
  XTrain: number[][]; yTrain: number[]; featureNames: string[];
}) {
  const features = useMemo(() => pickBoundaryFeatures(XTrain, featureNames), [XTrain, featureNames]);
  const ref = useD3<HTMLDivElement>(
    (el) => {
      const model = snapshot.parameters.model as { predict: (X: number[][]) => number[] };
      renderModelBoundary(el, model.predict, XTrain, yTrain, snapshot.iteration, snapshot.metrics, features);
    },
    [snapshot, XTrain, yTrain, features]
  );
  return <div ref={ref} />;
}

function LossPanel({ snapshots, earlyStopEpoch }: { snapshots: { iteration: number; metrics: Record<string, number> }[]; earlyStopEpoch?: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useD3<HTMLDivElement>((el) => renderLossChart(el, snapshots as any, undefined, undefined, earlyStopEpoch), [snapshots, earlyStopEpoch]);
  return <div ref={ref} />;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function CoefficientPanel({ snapshots, featureNames }: { snapshots: any[]; featureNames: string[] }) {
  const ref = useD3<HTMLDivElement>((el) => renderCoefficientChart(el, snapshots, featureNames), [snapshots, featureNames]);
  return <div ref={ref} />;
}

function GradientPanel({ snapshots, XTrain, yTrain, taskType, featureNames }: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  snapshots: any[]; XTrain: number[][]; yTrain: number[]; taskType: string; featureNames: string[];
}) {
  const ref = useD3<HTMLDivElement>(
    (el) => {
      if (snapshots.length < 2) return;
      if (taskType === "regression") {
        renderGradientPathRegression(el, snapshots, XTrain, yTrain, 0, featureNames[0] ?? "Feature");
      } else {
        if (featureNames.length >= 2) {
          renderGradientPathClassification(el, snapshots, XTrain, yTrain, 0, 1, featureNames[0] ?? "Coef 1", featureNames[1] ?? "Coef 2");
        }
      }
    },
    [snapshots, XTrain, yTrain, taskType, featureNames]
  );
  return <div ref={ref} />;
}
