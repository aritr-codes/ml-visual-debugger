import { useRef, useEffect } from "react";
import { renderLossChart } from "../../viz/loss-chart.ts";
import type { TrainingSnapshot } from "../../engine/types.ts";

interface Props {
  snapshots: TrainingSnapshot[];
  earlyStopEpoch?: number;
}

export function LiveTrainingChart({ snapshots, earlyStopEpoch }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lastRenderedCount = useRef(0);

  useEffect(() => {
    const shouldRender =
      snapshots.length - lastRenderedCount.current >= 5 || snapshots.length <= 1;

    if (shouldRender && containerRef.current && snapshots.length > 0) {
      lastRenderedCount.current = snapshots.length;
      renderLossChart(containerRef.current, snapshots, 500, 200, earlyStopEpoch);
    }
  }, [snapshots, earlyStopEpoch]);

  if (snapshots.length === 0) return null;

  return (
    <div className="glass-card p-4 animate-tab-enter">
      <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest mb-2">
        Training Progress
      </h3>
      <div ref={containerRef} className="min-h-[200px]" />
    </div>
  );
}
