import type { CVResult, TaskType } from "../../engine/types.ts";
import { Card } from "../ui/Card.tsx";
import { Badge } from "../ui/Badge.tsx";

interface Props {
  cvResult: CVResult;
  taskType: TaskType;
}

export function CVSummary({ cvResult, taskType }: Props) {
  const primaryKey = taskType === "classification" ? "accuracy" : "r2";
  const secondaryKey = taskType === "classification" ? "f1" : "rmse";
  const k = cvResult.foldMetrics.length;

  const fmtPct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const fmtVal = (v: number, key: string) =>
    ["accuracy", "precision", "recall", "f1", "r2"].includes(key)
      ? fmtPct(v)
      : v.toFixed(4);

  return (
    <Card glow>
      <div className="flex items-center gap-2 mb-4">
        <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest">
          {k}-Fold Cross-Validation
        </h3>
        <Badge variant="violet">Best: Fold {cvResult.bestFoldIndex + 1}</Badge>
      </div>

      {/* Mean ± Std */}
      <div className="flex gap-4 mb-4">
        <div className="glass-card p-3 flex-1 text-center">
          <div className="text-[10px] text-text-dim uppercase tracking-wider mb-1">
            {primaryKey}
          </div>
          <div className="text-xl font-bold font-mono text-violet-400">
            {fmtVal(cvResult.meanMetrics[primaryKey], primaryKey)}
          </div>
          <div className="text-xs text-text-muted font-mono">
            ± {fmtVal(cvResult.stdMetrics[primaryKey], primaryKey)}
          </div>
        </div>
        {cvResult.meanMetrics[secondaryKey] !== undefined && (
          <div className="glass-card p-3 flex-1 text-center">
            <div className="text-[10px] text-text-dim uppercase tracking-wider mb-1">
              {secondaryKey}
            </div>
            <div className="text-xl font-bold font-mono text-violet-400">
              {fmtVal(cvResult.meanMetrics[secondaryKey], secondaryKey)}
            </div>
            <div className="text-xs text-text-muted font-mono">
              ± {fmtVal(cvResult.stdMetrics[secondaryKey], secondaryKey)}
            </div>
          </div>
        )}
      </div>

      {/* Per-fold bars */}
      <div className="text-[10px] text-text-dim uppercase tracking-wider mb-2">
        Per-Fold {primaryKey}
      </div>
      <div className="space-y-1">
        {cvResult.foldMetrics.map((metrics, i) => {
          const val = metrics[primaryKey];
          const isBest = i === cvResult.bestFoldIndex;
          // Scale bar width: use 80-100% range for visual clarity
          const minVal = Math.min(...cvResult.foldMetrics.map((m) => m[primaryKey]));
          const maxVal = Math.max(...cvResult.foldMetrics.map((m) => m[primaryKey]));
          const range = maxVal - minVal || 0.01;
          const pct = 80 + ((val - minVal) / range) * 20;

          return (
            <div key={i} className="flex items-center gap-2">
              <span className="text-xs text-text-muted font-mono w-12">
                Fold {i + 1}
              </span>
              <div className="flex-1 h-4 bg-void-800 rounded overflow-hidden">
                <div
                  className={`h-full rounded transition-all ${
                    isBest
                      ? "bg-violet-500/70 border border-violet-400"
                      : "bg-violet-500/30"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span
                className={`text-xs font-mono w-14 text-right ${
                  isBest ? "text-violet-400 font-semibold" : "text-text-muted"
                }`}
              >
                {fmtVal(val, primaryKey)}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
