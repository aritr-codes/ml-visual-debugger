import { useCallback, useState } from "react";
import { parseCSV, getUniqueValues } from "../../engine/data/parser.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { Card } from "../ui/Card.tsx";
import { Select } from "../ui/Select.tsx";
import { Button } from "../ui/Button.tsx";
import { Skeleton } from "../ui/Skeleton.tsx";
import { Badge } from "../ui/Badge.tsx";
import { Upload, Trash2 } from "lucide-react";
import { SAMPLE_DATASETS } from "../../engine/data/sample-datasets.ts";
import { clearSession } from "../../engine/persistence.ts";
import { useTrainingStore } from "../../store/training-store.ts";
import { NarrativeBanner } from "../shared/NarrativeBanner.tsx";
import { SmartAnnotation } from "../shared/SmartAnnotation.tsx";
import { useNarrative } from "../../hooks/useNarrative.ts";

export function DataUpload() {
  const { rawDataset, fileName, targetColumn, taskType } = useDatasetStore();
  const {
    setRawDataset,
    setTargetColumn,
    setTaskType,
  } = useDatasetStore();
  const addToast = useUIStore((s) => s.addToast);
  const resetDataset = useDatasetStore((s) => s.reset);
  const resetTraining = useTrainingStore((s) => s.reset);
  const clearHistory = useTrainingStore((s) => s.clearHistory);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { annotations } = useNarrative("data");

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);
      setLoading(true);
      try {
        const dataset = await parseCSV(file);
        setRawDataset(dataset, file.name);
        addToast({ type: "success", message: `Loaded ${file.name} — ${dataset.rows.length} rows × ${dataset.columns.length} cols` });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to parse CSV";
        setError(msg);
        addToast({ type: "error", message: msg });
      } finally {
        setLoading(false);
      }
    },
    [setRawDataset, addToast]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file && file.name.endsWith(".csv")) handleFile(file);
      else {
        setError("Please upload a .csv file");
        addToast({ type: "error", message: "Please upload a .csv file" });
      }
    },
    [handleFile, addToast]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleClearSaved = useCallback(async () => {
    await clearSession();
    resetDataset();
    resetTraining();
    clearHistory();
    addToast({ type: "info", message: "Saved data cleared" });
  }, [resetDataset, resetTraining, clearHistory, addToast]);

  const handleLoadSample = useCallback((dataset: typeof SAMPLE_DATASETS[0]) => {
    const raw = dataset.load();
    setRawDataset(raw, dataset.name);
    // Must call after setRawDataset since it resets targetColumn
    setTimeout(() => {
      setTargetColumn(dataset.suggestedTarget);
      setTaskType(dataset.taskType);
      addToast({
        type: "success",
        message: `Loaded ${dataset.name} — ${dataset.rows} rows × ${dataset.columns} columns`,
      });
    }, 0);
  }, [setRawDataset, setTargetColumn, setTaskType, addToast]);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <NarrativeBanner tab="data" />
      {/* Quick Start */}
      {!rawDataset && (
        <>
          <div>
            <h2 className="text-sm font-semibold text-text-primary mb-1">Quick Start</h2>
            <p className="text-xs text-text-muted mb-3">Load a sample dataset to get started instantly</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SAMPLE_DATASETS.map((ds) => {
                const Icon = ds.icon;
                return (
                  <button
                    key={ds.id}
                    onClick={() => handleLoadSample(ds)}
                    className="glass-card p-4 text-left hover:border-violet-400/30 hover:shadow-[0_0_15px_rgba(167,139,250,0.08)] transition-all duration-200 cursor-pointer group"
                  >
                    <div className="flex items-start gap-3">
                      <Icon size={20} className="text-violet-400 opacity-60 group-hover:opacity-100 transition-opacity mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-medium text-text-primary">{ds.name}</span>
                          <Badge variant={ds.taskType === "classification" ? "violet" : "green"}>
                            {ds.taskType}
                          </Badge>
                        </div>
                        <p className="text-xs text-text-muted mb-1.5">{ds.description}</p>
                        <span className="text-[10px] text-text-dim font-mono">
                          {ds.rows} × {ds.columns}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 text-text-dim">
            <div className="flex-1 h-px bg-void-700" />
            <span className="text-xs">or upload your own</span>
            <div className="flex-1 h-px bg-void-700" />
          </div>
        </>
      )}

      {/* Upload zone */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className="border-2 border-dashed border-void-700 rounded-xl p-10 text-center hover:border-violet-400 hover:bg-violet-500/[0.02] transition-all cursor-pointer"
      >
        <input
          type="file"
          accept=".csv"
          onChange={handleInputChange}
          className="hidden"
          id="csv-upload"
        />
        <label htmlFor="csv-upload" className="cursor-pointer">
          <Upload size={40} className="mx-auto mb-3 text-violet-400 opacity-60" />
          <p className="text-base font-medium text-text-secondary">
            Drop a CSV file here or click to upload
          </p>
          <p className="text-sm text-text-muted mt-1">
            Max 50,000 rows. Numeric columns will be auto-detected.
          </p>
        </label>
      </div>

      {loading && (
        <Card>
          <Skeleton lines={4} />
        </Card>
      )}

      {error && (
        <div className="bg-error/10 border border-error/20 text-red-400 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Dataset info */}
      {rawDataset && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-text-primary">
              {fileName}
            </h2>
            <span className="text-xs text-text-muted font-mono">
              {rawDataset.rows.length} rows × {rawDataset.columns.length} cols
            </span>
          </div>

          {/* Column summary */}
          <div className="grid grid-cols-2 gap-4 text-sm mb-5">
            <div className="text-text-secondary">
              <span className="font-medium text-text-primary">Numeric:</span>{" "}
              {rawDataset.numericColumns.length}
            </div>
            <div className="text-text-secondary">
              <span className="font-medium text-text-primary">Categorical:</span>{" "}
              {rawDataset.categoricalColumns.length}
            </div>
          </div>

          {/* Target selection */}
          <Select
            label="Target Column"
            value={targetColumn ?? ""}
            onChange={(e) => setTargetColumn(e.target.value)}
            className="mb-4"
          >
            <option value="">Select target...</option>
            {rawDataset.columns.map((col) => (
              <option key={col} value={col}>
                {col}
              </option>
            ))}
          </Select>

          {/* Task type */}
          {targetColumn && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-text-secondary">
                Task Type
              </label>
              <div className="flex gap-2">
                {(["classification", "regression"] as const).map((t) => (
                  <Button
                    key={t}
                    variant={taskType === t ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => setTaskType(t)}
                  >
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </Button>
                ))}
              </div>
              {taskType === "classification" && targetColumn && (
                <p className="text-xs text-text-muted">
                  {getUniqueValues(rawDataset, targetColumn).length} unique classes
                </p>
              )}
              {annotations.length > 0 && (
                <div className="mt-2 space-y-1">
                  {annotations.map((anno, i) => (
                    <SmartAnnotation key={i} type={anno.type} text={anno.text} variant={anno.variant} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Data preview */}
          <details className="mt-5 text-sm">
            <summary className="cursor-pointer font-medium text-text-muted hover:text-text-secondary transition-colors">
              Preview (first 5 rows)
            </summary>
            <div className="mt-3 overflow-x-auto rounded-lg border border-border-subtle">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr>
                    {rawDataset.columns.map((col) => (
                      <th
                        key={col}
                        className="border-b border-border-subtle px-3 py-2 text-[10px] font-medium text-text-dim uppercase tracking-wider"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rawDataset.rows.slice(0, 5).map((row, i) => (
                    <tr key={i} className="hover:bg-void-800/30">
                      {rawDataset.columns.map((col) => (
                        <td
                          key={col}
                          className="border-b border-void-800/50 px-3 py-1.5 text-xs text-text-secondary font-mono"
                        >
                          {String(row[col] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </Card>
      )}

      {/* Clear saved data */}
      {rawDataset && (
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" icon={Trash2} onClick={handleClearSaved}>
            Clear Saved Data
          </Button>
        </div>
      )}
    </div>
  );
}
