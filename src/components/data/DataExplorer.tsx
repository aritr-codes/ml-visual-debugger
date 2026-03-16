import { useMemo } from "react";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { getNumericColumn } from "../../engine/data/parser.ts";
import { corrcoef, mean, std, min, max } from "../../engine/math.ts";
import { useD3 } from "../../hooks/useD3.ts";
import {
  renderHistogram,
  renderScatter,
  renderCorrelationMatrix,
  renderBoxPlot,
} from "../../viz/eda-plots.ts";
import { EmptyState } from "../ui/EmptyState.tsx";
import { BarChart3 } from "lucide-react";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";
import { detectAllInsights } from "../../engine/data/eda-insights.ts";
import type { Insight } from "../../engine/data/eda-insights.ts";
import { InsightBadges } from "./InsightBadges.tsx";

export function DataExplorer() {
  const { rawDataset, targetColumn } = useDatasetStore();

  const numericCols = useMemo(
    () => rawDataset?.numericColumns ?? [],
    [rawDataset]
  );

  // Compute basic stats
  const stats = useMemo(() => {
    if (!rawDataset) return [];
    return numericCols.map((col) => {
      const vals = getNumericColumn(rawDataset, col).filter((v) => !isNaN(v));
      return {
        name: col,
        mean: mean(vals),
        std: std(vals),
        min: min(vals),
        max: max(vals),
        count: vals.length,
      };
    });
  }, [rawDataset, numericCols]);

  // Correlation matrix
  const correlations = useMemo(() => {
    if (!rawDataset || numericCols.length < 2) return null;
    const columns = numericCols.map((col) =>
      getNumericColumn(rawDataset, col)
    );
    const n = columns.length;
    const matrix: number[][] = [];
    for (let i = 0; i < n; i++) {
      const row: number[] = [];
      for (let j = 0; j < n; j++) {
        row.push(corrcoef(columns[i], columns[j]));
      }
      matrix.push(row);
    }
    return matrix;
  }, [rawDataset, numericCols]);

  // Compute insights for all columns
  const allInsights = useMemo<Insight[]>(() => {
    if (!rawDataset) return [];
    const numericColumnData = numericCols.map((col) => ({
      name: col,
      values: getNumericColumn(rawDataset, col),
    }));
    const targetValues = targetColumn
      ? rawDataset.rows.map((r) => r[targetColumn])
      : undefined;
    return detectAllInsights({
      numericColumns: numericColumnData,
      totalRowCount: rawDataset.rows.length,
      targetValues: targetValues as (string | number)[] | undefined,
    });
  }, [rawDataset, numericCols, targetColumn]);

  // Filter insights per column for badge rendering
  const columnInsights = useMemo(() => {
    const map = new Map<string, Insight[]>();
    for (const col of numericCols) {
      map.set(col, allInsights.filter((i) => i.scope === "column" && i.column === col));
    }
    return map;
  }, [allInsights, numericCols]);

  const datasetInsights = useMemo(
    () => allInsights.filter((i) => i.scope === "dataset"),
    [allInsights]
  );

  if (!rawDataset) {
    return (
      <EmptyState icon={BarChart3} message="Upload a dataset first to explore it." />
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <NarrativeBanner tab="explore" />
      {/* Summary stats table */}
      <section>
        <h2 className="text-sm font-semibold text-text-primary mb-3">Summary Statistics</h2>
        <div className="overflow-x-auto rounded-lg border border-border-subtle">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-subtle">
                {["Column", "Count", "Mean", "Std", "Min", "Max"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-2.5 text-left text-[10px] font-medium text-text-dim uppercase tracking-wider"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.name} className="border-b border-void-800/50 hover:bg-void-800/30">
                  <td className="px-4 py-2 font-medium text-text-primary">{s.name}</td>
                  <td className="px-4 py-2 text-text-secondary font-mono">{s.count}</td>
                  <td className="px-4 py-2 text-text-secondary font-mono">{s.mean.toFixed(3)}</td>
                  <td className="px-4 py-2 text-text-secondary font-mono">{s.std.toFixed(3)}</td>
                  <td className="px-4 py-2 text-text-secondary font-mono">{s.min.toFixed(3)}</td>
                  <td className="px-4 py-2 text-text-secondary font-mono">{s.max.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Histograms */}
      <section>
        <h2 className="text-sm font-semibold text-text-primary mb-3">Distributions</h2>
        <div className="flex flex-wrap gap-4">
          {numericCols.map((col) => (
            <HistogramChart key={col} column={col} insights={columnInsights.get(col) ?? []} />
          ))}
        </div>
      </section>

      {/* Box plots */}
      <section>
        <h2 className="text-sm font-semibold text-text-primary mb-3">Box Plots</h2>
        <div className="flex flex-wrap gap-4">
          {numericCols.map((col) => (
            <BoxPlotChart key={col} column={col} insights={columnInsights.get(col) ?? []} />
          ))}
        </div>
      </section>

      {/* Correlation matrix */}
      {correlations && numericCols.length >= 2 && (
        <section>
          <h2 className="text-sm font-semibold text-text-primary mb-3">Correlation Matrix</h2>
          <CorrelationChart
            correlations={correlations}
            labels={numericCols}
          />
          <InsightBadges insights={datasetInsights} />
        </section>
      )}

      {/* Scatter matrix (first 4 numeric cols) */}
      {numericCols.length >= 2 && (
        <section>
          <h2 className="text-sm font-semibold text-text-primary mb-3">Scatter Plots</h2>
          <div className="flex flex-wrap gap-4">
            {numericCols.slice(0, 4).map((colX, i) =>
              numericCols.slice(i + 1, 4).map((colY) => (
                <ScatterChart
                  key={`${colX}-${colY}`}
                  colX={colX}
                  colY={colY}
                  targetColumn={targetColumn}
                />
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}

// ── Sub-components with D3 hooks ───────────────────────────────────────────

function HistogramChart({ column, insights }: { column: string; insights: Insight[] }) {
  const rawDataset = useDatasetStore((s) => s.rawDataset);
  const values = useMemo(
    () => (rawDataset ? getNumericColumn(rawDataset, column) : []),
    [rawDataset, column]
  );

  const ref = useD3<HTMLDivElement>(
    (el) => renderHistogram(el, values, column),
    [values, column]
  );

  return (
    <div className="glass-card p-3">
      <div ref={ref} />
      <InsightBadges insights={insights} />
    </div>
  );
}

function BoxPlotChart({ column, insights }: { column: string; insights: Insight[] }) {
  const rawDataset = useDatasetStore((s) => s.rawDataset);
  const values = useMemo(
    () => (rawDataset ? getNumericColumn(rawDataset, column) : []),
    [rawDataset, column]
  );

  const ref = useD3<HTMLDivElement>(
    (el) => renderBoxPlot(el, values, column),
    [values, column]
  );

  return (
    <div className="glass-card p-3">
      <div ref={ref} />
      <InsightBadges insights={insights} />
    </div>
  );
}

function CorrelationChart({
  correlations,
  labels,
}: {
  correlations: number[][];
  labels: string[];
}) {
  const size = Math.min(500, 80 + labels.length * 40);
  const ref = useD3<HTMLDivElement>(
    (el) => renderCorrelationMatrix(el, correlations, labels, size, size),
    [correlations, labels, size]
  );

  return (
    <div ref={ref} className="glass-card p-3 inline-block" />
  );
}

function ScatterChart({
  colX,
  colY,
  targetColumn,
}: {
  colX: string;
  colY: string;
  targetColumn: string | null;
}) {
  const rawDataset = useDatasetStore((s) => s.rawDataset);

  const { xVals, yVals, classLabels } = useMemo(() => {
    if (!rawDataset) return { xVals: [], yVals: [], classLabels: undefined };
    const xVals = getNumericColumn(rawDataset, colX);
    const yVals = getNumericColumn(rawDataset, colY);
    let classLabels: number[] | undefined;
    if (targetColumn) {
      const targetVals = rawDataset.rows.map((r) => r[targetColumn]);
      const uniqueLabels = [...new Set(targetVals)];
      classLabels = targetVals.map((v) => uniqueLabels.indexOf(v));
    }
    return { xVals, yVals, classLabels };
  }, [rawDataset, colX, colY, targetColumn]);

  const ref = useD3<HTMLDivElement>(
    (el) => renderScatter(el, xVals, yVals, colX, colY, classLabels),
    [xVals, yVals, colX, colY, classLabels]
  );

  return (
    <div ref={ref} className="glass-card p-3" />
  );
}
