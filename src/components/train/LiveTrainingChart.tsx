import { useRef, useState, useEffect } from "react";
import { renderLossChart } from "../../viz/loss-chart.ts";
import type { TrainingSnapshot } from "../../engine/types.ts";

interface Props {
  snapshots: TrainingSnapshot[];
}

export function LiveTrainingChart({ snapshots }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderTick, setRenderTick] = useState(0);
  const lastRenderedCount = useRef(0);

  // Throttle: re-render every 5 new snapshots
  useEffect(() => {
    if (snapshots.length - lastRenderedCount.current >= 5 || snapshots.length <= 1) {
      lastRenderedCount.current = snapshots.length;
      setRenderTick((t) => t + 1);
    }
  }, [snapshots.length]);

  useEffect(() => {
    if (containerRef.current && snapshots.length > 0) {
      renderLossChart(containerRef.current, snapshots, 500, 200);
    }
  }, [renderTick, snapshots]);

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
