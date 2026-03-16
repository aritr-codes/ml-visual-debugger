import { useState, useRef, useEffect, useMemo } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { renderRadarChart, renderLossOverlay } from "../../viz/comparison.ts";
import { Card } from "../ui/Card.tsx";
import { Button } from "../ui/Button.tsx";
import { Badge } from "../ui/Badge.tsx";
import { Checkbox } from "../ui/Checkbox.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { History } from "lucide-react";
import type { RunHistoryEntry } from "../../engine/types.ts";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";

export function RunComparison() {
  const runHistory = useTrainingStore((s) => s.runHistory);
  const clearHistory = useTrainingStore((s) => s.clearHistory);

  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const radarRef = useRef<HTMLDivElement>(null);
  const lossRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => new Set(runHistory.map((r) => r.id).filter((id) => !excluded.has(id))),
    [runHistory, excluded]
  );

  const selectedRuns = useMemo(
    () => runHistory.filter((r) => selected.has(r.id)),
    [runHistory, selected]
  );

  const metricKeys = useMemo(() => {
    if (selectedRuns.length === 0) return [];
    const keySets = selectedRuns.map((r) => new Set(Object.keys(r.metrics)));
    const common = [...keySets[0]].filter((k) =>
      keySets.every((s) => s.has(k))
    );
    return common;
  }, [selectedRuns]);

  const snapshotMetricKey = useMemo(() => {
    if (selectedRuns.length === 0) return "loss";
    const firstSnap = selectedRuns[0].result.snapshots[0];
    if (!firstSnap) return "loss";
    const keys = Object.keys(firstSnap.metrics);
    return keys.includes("loss") ? "loss" : keys[0] ?? "loss";
  }, [selectedRuns]);

  useEffect(() => {
    if (selectedRuns.length === 0) return;
    if (radarRef.current && metricKeys.length > 0) {
      renderRadarChart(radarRef.current, selectedRuns, metricKeys);
    }
    if (lossRef.current) {
      renderLossOverlay(lossRef.current, selectedRuns, snapshotMetricKey);
    }
  }, [selectedRuns, metricKeys, snapshotMetricKey]);

  const toggleRun = (id: string) => {
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (runHistory.length === 0) {
    return <EmptyState icon={History} message="No runs in history. Train models to compare them." />;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <NarrativeBanner tab="history" />
      {/* Run selector */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-sm font-semibold text-violet-400">
          Run History ({runHistory.length})
        </h3>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setExcluded(new Set())}
          >
            Select All
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExcluded(new Set(runHistory.map((r) => r.id)))}
          >
            Clear
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={clearHistory}
          >
            Clear History
          </Button>
        </div>
      </div>

      {/* Metrics table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                <th className="text-left p-2 font-medium text-text-dim uppercase tracking-wider text-[10px]"></th>
                <th className="text-left p-2 font-medium text-text-dim uppercase tracking-wider text-[10px]">Name</th>
                <th className="text-left p-2 font-medium text-text-dim uppercase tracking-wider text-[10px]">Algorithm</th>
                <th className="text-left p-2 font-medium text-text-dim uppercase tracking-wider text-[10px]">Task</th>
                <th className="text-right p-2 font-medium text-text-dim uppercase tracking-wider text-[10px]">Time</th>
                {metricKeys.map((k) => (
                  <th key={k} className="text-right p-2 font-medium text-text-dim uppercase tracking-wider text-[10px]">
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {runHistory.map((run) => (
                <RunRow
                  key={run.id}
                  run={run}
                  metricKeys={metricKeys}
                  isSelected={selected.has(run.id)}
                  onToggle={() => toggleRun(run.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Charts */}
      {selectedRuns.length >= 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card><div ref={radarRef} /></Card>
          <Card><div ref={lossRef} /></Card>
        </div>
      )}

      {selectedRuns.length === 1 && (
        <p className="text-xs text-text-dim text-center">
          Select at least 2 runs to see comparison charts.
        </p>
      )}
    </div>
  );
}

function RunRow({
  run,
  metricKeys,
  isSelected,
  onToggle,
}: {
  run: RunHistoryEntry;
  metricKeys: string[];
  isSelected: boolean;
  onToggle: () => void;
}) {
  const algoLabel = run.algorithm.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <tr
      className={`border-t border-void-800/50 cursor-pointer transition-colors hover:bg-void-800/30 ${
        isSelected ? "bg-violet-500/[0.05]" : ""
      }`}
      onClick={onToggle}
    >
      <td className="p-2">
        <Checkbox
          checked={isSelected}
          onChange={() => onToggle()}
          onClick={(e) => e.stopPropagation()}
        />
      </td>
      <td className="p-2 font-medium text-text-secondary">{run.name}</td>
      <td className="p-2 text-text-muted">{algoLabel}</td>
      <td className="p-2">
        <Badge variant={run.taskType === "classification" ? "violet" : "green"}>
          {run.taskType}
        </Badge>
      </td>
      <td className="p-2 text-right text-text-dim font-mono">
        {run.trainingTime.toFixed(0)}ms
      </td>
      {metricKeys.map((k) => (
        <td key={k} className="p-2 text-right font-mono text-violet-400">
          {(run.metrics[k] ?? 0).toFixed(4)}
        </td>
      ))}
    </tr>
  );
}
