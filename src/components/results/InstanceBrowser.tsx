import { useState, useMemo } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { Card } from "../ui/Card.tsx";
import { ChevronDown, ChevronUp } from "lucide-react";

const PAGE_SIZE = 10;

type SortKey = "index" | "true" | "predicted" | "error" | "confidence";
type SortDir = "asc" | "desc";

interface InstanceRow {
  index: number;
  trueVal: number;
  predVal: number;
  error: number;
  correct: boolean;
  confidence?: number;
}

export function InstanceBrowser() {
  const result = useTrainingStore((s) => s.currentResult);
  const prepared = useDatasetStore((s) => s.preparedData);
  const selectedInstance = useUIStore((s) => s.selectedInstance);
  const setSelectedInstance = useUIStore((s) => s.setSelectedInstance);

  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);
  const [sortKey, setSortKey] = useState<SortKey>("index");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [filter, setFilter] = useState<"all" | "correct" | "wrong" | "high-error">("all");

  const rows = useMemo<InstanceRow[]>(() => {
    if (!result || !prepared) return [];

    const yPred = result.finalModel.predict(prepared.XTest);
    const isClassification = prepared.taskType === "classification";

    let probas: number[][] | null = null;
    if (isClassification && result.finalModel.predictProba) {
      probas = result.finalModel.predictProba(prepared.XTest);
    }

    return prepared.yTest.map((trueVal, i) => ({
      index: i,
      trueVal,
      predVal: yPred[i],
      error: Math.abs(trueVal - yPred[i]),
      correct: isClassification ? trueVal === yPred[i] : true,
      confidence: probas ? Math.max(...probas[i]) : undefined,
    }));
  }, [result, prepared]);

  const filteredRows = useMemo(() => {
    if (!prepared) return rows;
    let filtered = rows;

    if (filter === "correct") {
      filtered = rows.filter((r) => r.correct);
    } else if (filter === "wrong") {
      filtered = rows.filter((r) => !r.correct);
    } else if (filter === "high-error") {
      const meanError = rows.reduce((s, r) => s + r.error, 0) / rows.length;
      const stdError = Math.sqrt(
        rows.reduce((s, r) => s + (r.error - meanError) ** 2, 0) / rows.length
      );
      const threshold = meanError + stdError;
      filtered = rows.filter((r) => r.error > threshold);
    }

    // Sort
    filtered = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "index": cmp = a.index - b.index; break;
        case "true": cmp = a.trueVal - b.trueVal; break;
        case "predicted": cmp = a.predVal - b.predVal; break;
        case "error": cmp = a.error - b.error; break;
        case "confidence": cmp = (a.confidence ?? 0) - (b.confidence ?? 0); break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return filtered;
  }, [rows, filter, sortKey, sortDir, prepared]);

  const totalPages = Math.ceil(filteredRows.length / PAGE_SIZE);
  const pageRows = filteredRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
    setPage(0);
  };

  if (rows.length === 0) return null;

  const isClassification = prepared?.taskType === "classification";

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <span className="text-text-dim ml-1">&udarr;</span>;
    return <span className="text-violet-400 ml-1">{sortDir === "asc" ? "\u25B2" : "\u25BC"}</span>;
  };

  return (
    <Card>
      {/* Header (always visible) */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center justify-between w-full text-left cursor-pointer"
      >
        <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest">
          Instance Browser &mdash; {rows.length} test samples
        </h3>
        {expanded ? <ChevronUp size={14} className="text-text-dim" /> : <ChevronDown size={14} className="text-text-dim" />}
      </button>

      {expanded && (
        <div className="mt-4">
          {/* Filter buttons */}
          <div className="flex gap-2 mb-3">
            {(isClassification
              ? (["all", "correct", "wrong"] as const)
              : (["all", "high-error"] as const)
            ).map((f) => (
              <button
                key={f}
                onClick={() => { setFilter(f); setPage(0); }}
                className={`px-3 py-1 rounded-md text-xs font-medium capitalize cursor-pointer transition-all ${
                  filter === f
                    ? "bg-violet-600 text-white"
                    : "bg-void-800 text-text-muted hover:text-text-secondary"
                }`}
              >
                {f.replace("-", " ")}
              </button>
            ))}
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-lg border border-border-subtle">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr>
                  <th className="th-cell cursor-pointer" onClick={() => toggleSort("index")}>
                    # <SortIcon col="index" />
                  </th>
                  <th className="th-cell cursor-pointer" onClick={() => toggleSort("true")}>
                    True <SortIcon col="true" />
                  </th>
                  <th className="th-cell cursor-pointer" onClick={() => toggleSort("predicted")}>
                    Predicted <SortIcon col="predicted" />
                  </th>
                  <th className="th-cell cursor-pointer" onClick={() => toggleSort("error")}>
                    {isClassification ? "Status" : "Error"} <SortIcon col="error" />
                  </th>
                  {isClassification && (
                    <th className="th-cell cursor-pointer" onClick={() => toggleSort("confidence")}>
                      Confidence <SortIcon col="confidence" />
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => {
                  const isSelected = selectedInstance?.index === row.index;
                  return (
                    <tr
                      key={row.index}
                      onClick={() =>
                        setSelectedInstance(
                          isSelected ? null : { index: row.index, source: "browser" }
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-violet-500/10 border-l-2 border-l-violet-500"
                          : "hover:bg-violet-500/5"
                      }`}
                    >
                      <td className="td-cell font-mono">{row.index}</td>
                      <td className="td-cell font-mono">{isClassification ? row.trueVal : row.trueVal.toFixed(3)}</td>
                      <td className="td-cell font-mono">{isClassification ? row.predVal : row.predVal.toFixed(3)}</td>
                      <td className="td-cell">
                        {isClassification ? (
                          <span className={`text-xs px-1.5 py-0.5 rounded ${
                            row.correct
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-red-500/15 text-red-400"
                          }`}>
                            {row.correct ? "Correct" : "Wrong"}
                          </span>
                        ) : (
                          <span className="font-mono">{row.error.toFixed(4)}</span>
                        )}
                      </td>
                      {isClassification && (
                        <td className="td-cell font-mono">
                          {row.confidence !== undefined ? (
                            <span className={
                              row.confidence > 0.8
                                ? "text-violet-400"
                                : row.confidence > 0.5
                                  ? "text-amber-400"
                                  : "text-red-400"
                            }>
                              {(row.confidence * 100).toFixed(1)}%
                            </span>
                          ) : "\u2014"}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-3">
              <span className="text-xs text-text-dim">
                {filteredRows.length} of {rows.length} instances
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => setPage(Math.max(0, page - 1))}
                  disabled={page === 0}
                  className="px-2 py-1 rounded text-xs bg-void-800 text-text-muted disabled:opacity-30 cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-2 py-1 text-xs text-text-dim">
                  {page + 1} / {totalPages}
                </span>
                <button
                  onClick={() => setPage(Math.min(totalPages - 1, page + 1))}
                  disabled={page >= totalPages - 1}
                  className="px-2 py-1 rounded text-xs bg-void-800 text-text-muted disabled:opacity-30 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
