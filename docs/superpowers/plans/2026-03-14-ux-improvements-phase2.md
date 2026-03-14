# UX Improvements Phase 2: "Make It Smart" — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add state persistence, early stopping, cross-validation, click-to-explain, and instance browser to the ML Visual Debugger.

**Architecture:** Store-First — extend existing Zustand stores with new state. IndexedDB (via `idb-keyval`) for heavy data persistence. Early stopping and cross-validation as wrapper/orchestrator functions in a new `src/engine/training/` directory. Click-to-explain reuses existing SHAP/LIME engine functions inline in the Results tab.

**Tech Stack:** React 19, TypeScript 5.9, Zustand 5, D3.js v7, Tailwind CSS 4, idb-keyval

**Design spec:** `docs/superpowers/specs/2026-03-14-ux-improvements-phase2-design.md`

---

## File Structure

### New Files
| File | Responsibility |
|------|---------------|
| `src/engine/persistence.ts` | IndexedDB wrapper: save/load/clear session |
| `src/store/auto-save.ts` | Debounced auto-save subscriptions for both stores |
| `src/engine/training/early-stopping.ts` | Early stopping wrapper around trainers |
| `src/engine/training/cross-validation.ts` | K-fold CV orchestrator |
| `src/components/results/CVSummary.tsx` | Cross-validation summary card |
| `src/components/results/InlineExplanation.tsx` | Inline SHAP + LIME for clicked instances |
| `src/components/results/InstanceBrowser.tsx` | Sortable/paginated test instance table |

### Modified Files
| File | Changes |
|------|---------|
| `src/engine/types.ts` | Add `EarlyStoppingConfig`, `CrossValidationConfig`, `CVResult`, extend `TrainingResult`, `RunHistoryEntry` |
| `src/engine/trainers/base.ts` | Add `shouldStop` param to `Trainer` interface |
| `src/engine/trainers/sgd.ts` | Add `shouldStop` check in training loops |
| `src/engine/trainers/mlp.ts` | Add `shouldStop` check in training loops |
| `src/engine/trainers/boosting.ts` | Add `shouldStop` check in training loops |
| `src/engine/trainers/svm.ts` | Add `shouldStop` check in training loop |
| `src/store/training-store.ts` | Add early stopping config, CV config, lastCVResult |
| `src/store/ui-store.ts` | Add `selectedInstance` state, persist tutorialMode |
| `src/store/dataset-store.ts` | Add auto-save subscription |
| `src/App.tsx` | Add session restore on mount |
| `src/components/data/DataUpload.tsx` | Add "Clear Saved Data" button |
| `src/components/train/TrainControls.tsx` | Add Advanced section (early stopping + CV toggles), wire CV/ES |
| `src/viz/loss-chart.ts` | Add early stop marker line |
| `src/viz/metrics-plots.ts` | Add `onPointClick` callback to scatter/confusion/residual functions |
| `src/components/results/ModelResults.tsx` | Render CVSummary, InstanceBrowser, InlineExplanation; pass click callbacks |

---

## Chunk 1: Foundation — Types + Persistence

### Task 1: Add new types to engine/types.ts

**Files:**
- Modify: `src/engine/types.ts`

- [ ] **Step 1: Add EarlyStoppingConfig, CrossValidationConfig, CVResult types**

After the `RunHistoryEntry` interface (line 80), add:

```typescript
// ── Early Stopping ────────────────────────────────────────────────────────

export interface EarlyStoppingConfig {
  enabled: boolean;
  patience: number;
  minDelta: number;
  validationSplit: number;
}

// ── Cross-Validation ──────────────────────────────────────────────────────

export interface CrossValidationConfig {
  enabled: boolean;
  k: number;
}

export interface CVResult {
  foldMetrics: Record<string, number>[];
  meanMetrics: Record<string, number>;
  stdMetrics: Record<string, number>;
  bestFoldIndex: number;
  bestFoldResult: TrainingResult;
}
```

- [ ] **Step 2: Extend TrainingResult with earlyStopEpoch**

In the `TrainingResult` interface, after `hyperparams`, add:

```typescript
  earlyStopEpoch?: number;
```

- [ ] **Step 3: Extend RunHistoryEntry with cvResult**

In the `RunHistoryEntry` interface, after `result`, add:

```typescript
  cvResult?: CVResult;
```

- [ ] **Step 4: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/engine/types.ts
git commit -m "feat: add EarlyStoppingConfig, CrossValidationConfig, CVResult types"
```

---

### Task 2: Install idb-keyval and create persistence module

**Files:**
- Create: `src/engine/persistence.ts`
- Modify: `package.json` (via npm install)

- [ ] **Step 1: Install idb-keyval**

Run: `cd ml-visual-debugger-react && npm install idb-keyval`

- [ ] **Step 2: Create persistence.ts**

```typescript
import { get, set, del } from "idb-keyval";
import type { RawDataset, TaskType, TrainingResult, RunHistoryEntry } from "./types.ts";

const SESSION_KEY = "ml-debugger-session";
const CURRENT_VERSION = 1;

// ── Serializable subset of RunHistoryEntry ────────────────────────────────

export type SerializedRunHistoryEntry = Omit<RunHistoryEntry, "result"> & {
  result: Omit<TrainingResult, "finalModel">;
};

// ── Persisted session shape ───────────────────────────────────────────────

export interface PersistedSession {
  version: number;
  dataset: {
    rawDataset: RawDataset;
    fileName: string;
    targetColumn: string | null;
    taskType: TaskType;
    selectedFeatures: string[];
    testSize: number;
    scaleFeatures: boolean;
  } | null;
  training: {
    selectedAlgorithm: string;
    hyperparams: Record<string, number | string>;
    runHistory: SerializedRunHistoryEntry[];
  };
}

// ── Public API ────────────────────────────────────────────────────────────

export async function saveSession(session: PersistedSession): Promise<void> {
  try {
    await set(SESSION_KEY, session);
  } catch {
    // IndexedDB unavailable — silently ignore
  }
}

export async function loadSession(): Promise<PersistedSession | null> {
  try {
    const stored = await get<PersistedSession>(SESSION_KEY);
    if (!stored || stored.version !== CURRENT_VERSION) return null;
    return stored;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  try {
    await del(SESSION_KEY);
  } catch {
    // silently ignore
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────

/** Strip non-serializable finalModel from a RunHistoryEntry */
export function serializeHistoryEntry(entry: RunHistoryEntry): SerializedRunHistoryEntry {
  const { result, ...rest } = entry;
  const { finalModel: _, ...serializableResult } = result;
  return { ...rest, result: serializableResult };
}

/** Restore a SerializedRunHistoryEntry — sets finalModel to a dummy that throws */
export function deserializeHistoryEntry(entry: SerializedRunHistoryEntry): RunHistoryEntry {
  const dummyModel = {
    algorithm: entry.algorithm,
    taskType: entry.taskType,
    predict: () => { throw new Error("Model not available — retrain to get predictions"); },
    predictProba: undefined,
  };
  return {
    ...entry,
    result: { ...entry.result, finalModel: dummyModel },
  };
}

// ── Tutorial mode (localStorage) ──────────────────────────────────────────

const TUTORIAL_KEY = "ml-debugger-tutorial-mode";

export function saveTutorialMode(enabled: boolean): void {
  try {
    localStorage.setItem(TUTORIAL_KEY, JSON.stringify(enabled));
  } catch {
    // silently ignore
  }
}

export function loadTutorialMode(): boolean {
  try {
    const val = localStorage.getItem(TUTORIAL_KEY);
    return val ? JSON.parse(val) === true : false;
  } catch {
    return false;
  }
}
```

- [ ] **Step 3: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/engine/persistence.ts package.json package-lock.json
git commit -m "feat: add IndexedDB persistence module with idb-keyval"
```

---

### Task 3: Wire auto-save subscriptions to stores

**Files:**
- Create: `src/store/auto-save.ts`
- Modify: `src/store/ui-store.ts`

- [ ] **Step 1: Create auto-save module**

Create `src/store/auto-save.ts` — a standalone module that imports both stores (avoiding circular dependencies) and wires debounced auto-save subscriptions:

```typescript
import { useDatasetStore } from "./dataset-store.ts";
import { useTrainingStore } from "./training-store.ts";
import {
  saveSession,
  serializeHistoryEntry,
  type PersistedSession,
} from "../engine/persistence.ts";

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function debouncedSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const ds = useDatasetStore.getState();
    const ts = useTrainingStore.getState();

    const session: PersistedSession = {
      version: 1,
      dataset: ds.rawDataset
        ? {
            rawDataset: ds.rawDataset,
            fileName: ds.fileName ?? "",
            targetColumn: ds.targetColumn,
            taskType: ds.taskType,
            selectedFeatures: ds.selectedFeatures,
            testSize: ds.testSize,
            scaleFeatures: ds.scaleFeatures,
          }
        : null,
      training: {
        selectedAlgorithm: ts.selectedAlgorithm,
        hyperparams: ts.hyperparams,
        runHistory: ts.runHistory.map(serializeHistoryEntry),
      },
    };
    saveSession(session);
  }, 500);
}

// Subscribe to meaningful dataset changes
useDatasetStore.subscribe((state, prevState) => {
  if (
    state.rawDataset !== prevState.rawDataset ||
    state.targetColumn !== prevState.targetColumn ||
    state.taskType !== prevState.taskType ||
    state.selectedFeatures !== prevState.selectedFeatures ||
    state.testSize !== prevState.testSize ||
    state.scaleFeatures !== prevState.scaleFeatures
  ) {
    debouncedSave();
  }
});

// Subscribe to meaningful training changes
useTrainingStore.subscribe((state, prevState) => {
  if (
    state.selectedAlgorithm !== prevState.selectedAlgorithm ||
    state.hyperparams !== prevState.hyperparams ||
    state.runHistory !== prevState.runHistory
  ) {
    debouncedSave();
  }
});
```

Import this file in `App.tsx` to activate the subscriptions:
```typescript
import "./store/auto-save.ts";
```

- [ ] **Step 3: Persist tutorialMode in ui-store.ts**

In `src/store/ui-store.ts`, import and use localStorage:

Add import at the top:
```typescript
import { loadTutorialMode, saveTutorialMode } from "../engine/persistence.ts";
```

Change the `tutorialMode` initial value:
```typescript
  tutorialMode: loadTutorialMode(),
```

Update `setTutorialMode` to also persist:
```typescript
  setTutorialMode: (on) => {
    set({ tutorialMode: on });
    saveTutorialMode(on);
  },
```

- [ ] **Step 4: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/store/auto-save.ts src/store/ui-store.ts src/engine/persistence.ts
git commit -m "feat: wire auto-save subscriptions and tutorial mode persistence"
```

---

### Task 4: Add session restore in App.tsx

**Files:**
- Modify: `src/App.tsx`
- Note: `src/store/auto-save.ts` was created in Task 3

- [ ] **Step 1: Add hydration logic to App.tsx**

Import at the top of `src/App.tsx`:
```typescript
import { useRef, useState, useEffect } from "react";
import { loadSession, deserializeHistoryEntry } from "./engine/persistence.ts";
import { useDatasetStore } from "./store/dataset-store.ts";
import { useTrainingStore } from "./store/training-store.ts";
import "./store/auto-save.ts"; // activate auto-save subscriptions
```

Inside the `App` function, before `useKeyboardShortcuts()`, add:

```typescript
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    loadSession().then((session) => {
      if (session) {
        // Hydrate dataset store
        if (session.dataset) {
          const ds = useDatasetStore.getState();
          ds.setRawDataset(session.dataset.rawDataset, session.dataset.fileName);
          if (session.dataset.targetColumn) {
            ds.setTargetColumn(session.dataset.targetColumn);
          }
          ds.setTaskType(session.dataset.taskType);
          ds.setSelectedFeatures(session.dataset.selectedFeatures);
          ds.setTestSize(session.dataset.testSize);
          ds.setScaleFeatures(session.dataset.scaleFeatures);
        }

        // Hydrate training store
        const ts = useTrainingStore.getState();
        ts.setSelectedAlgorithm(session.training.selectedAlgorithm);
        ts.setHyperparams(session.training.hyperparams);
        for (const entry of session.training.runHistory.reverse()) {
          ts.addToHistory(deserializeHistoryEntry(entry));
        }
      }
      setRestoring(false);
    });
  }, []);
```

Wrap the return with a restoring guard:

```typescript
  if (restoring) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-64">
          <p className="text-text-dim text-sm animate-pulse">Restoring session...</p>
        </div>
      </AppShell>
    );
  }
```

- [ ] **Step 2: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/App.tsx src/store/auto-save.ts
git commit -m "feat: restore persisted session on app mount"
```

---

### Task 5: Add "Clear Saved Data" button to DataUpload

**Files:**
- Modify: `src/components/data/DataUpload.tsx`

- [ ] **Step 1: Import clearSession and add handler**

Add import:
```typescript
import { clearSession } from "../../engine/persistence.ts";
import { useTrainingStore } from "../../store/training-store.ts";
import { Trash2 } from "lucide-react";
```

Add handler inside the component:
```typescript
  const resetDataset = useDatasetStore((s) => s.reset);
  const resetTraining = useTrainingStore((s) => s.reset);
  const clearHistory = useTrainingStore((s) => s.clearHistory);

  const handleClearSaved = useCallback(async () => {
    await clearSession();
    resetDataset();
    resetTraining();
    clearHistory();
    addToast({ type: "info", message: "Saved data cleared" });
  }, [resetDataset, resetTraining, clearHistory, addToast]);
```

- [ ] **Step 2: Add button to the UI**

After the dataset info `</Card>` closing tag (line 262), before `</div>` (the root closing div), add:

```tsx
      {/* Clear saved data */}
      {rawDataset && (
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" icon={Trash2} onClick={handleClearSaved}>
            Clear Saved Data
          </Button>
        </div>
      )}
```

- [ ] **Step 3: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/components/data/DataUpload.tsx
git commit -m "feat: add Clear Saved Data button to Data tab"
```

---

## Chunk 2: Early Stopping

### Task 6: Add shouldStop to Trainer interface and all iterative trainers

**Files:**
- Modify: `src/engine/trainers/base.ts`
- Modify: `src/engine/trainers/sgd.ts`
- Modify: `src/engine/trainers/mlp.ts`
- Modify: `src/engine/trainers/boosting.ts`
- Modify: `src/engine/trainers/svm.ts`

- [ ] **Step 1: Update Trainer interface in base.ts**

In `src/engine/trainers/base.ts`, add `shouldStop` parameter to `trainWithSnapshots`:

```typescript
  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback,
    shouldStop?: () => boolean
  ): TrainingResult;
```

- [ ] **Step 2: Add shouldStop to LinearRegressionSGD in sgd.ts**

In `LinearRegressionSGD.trainWithSnapshots`, add parameter:
```typescript
    onProgress?: ProgressCallback,
    shouldStop?: () => boolean
```

Inside the `for` loop (line 48), add at the very start:
```typescript
      if (shouldStop?.()) {
        // Ensure we have at least one snapshot before stopping
        if (snapshots.length === 0) {
          // Force a final snapshot
          // (reuse the snapshot logic below by setting shouldSnapshot = true)
        }
        break;
      }
```

More precisely, insert this right after `for (let iter = 1; iter <= nIter; iter++) {`:
```typescript
      if (shouldStop?.()) break;
```

- [ ] **Step 3: Add shouldStop to LogisticRegressionSGD in sgd.ts**

Same pattern — add parameter and `if (shouldStop?.()) break;` at start of the `for` loop (line 156).

- [ ] **Step 4: Add shouldStop to MLPClassifier in mlp.ts**

Add parameter to `trainWithSnapshots` (line 353-359). Insert `if (shouldStop?.()) break;` at start of the epoch loop (line 383).

- [ ] **Step 5: Add shouldStop to MLPRegressor in mlp.ts**

Add parameter to `trainWithSnapshots` (line 464-470). Insert `if (shouldStop?.()) break;` at start of the epoch loop (line 490).

- [ ] **Step 6: Add shouldStop to GradientBoostingClassifier in boosting.ts**

Add parameter to `trainWithSnapshots` (line 34-40). Insert `if (shouldStop?.()) break;` at start of both stage loops — the binary loop (line 61) and the multiclass loop (line 156).

- [ ] **Step 7: Add shouldStop to GradientBoostingRegressor in boosting.ts**

Add parameter to `trainWithSnapshots` (line 281-287). Insert `if (shouldStop?.()) break;` at start of the stage loop (line 301).

- [ ] **Step 8: Add shouldStop to LinearSVM in svm.ts**

Add parameter to `trainWithSnapshots` (line 30-36). Insert `if (shouldStop?.()) break;` at start of the iteration loop (line 54).

- [ ] **Step 9: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add src/engine/trainers/base.ts src/engine/trainers/sgd.ts src/engine/trainers/mlp.ts src/engine/trainers/boosting.ts src/engine/trainers/svm.ts
git commit -m "feat: add shouldStop parameter to Trainer interface and all iterative trainers"
```

---

### Task 7: Create early-stopping wrapper

**Files:**
- Create: `src/engine/training/early-stopping.ts`

- [ ] **Step 1: Create the training directory and early-stopping.ts**

Run: `mkdir -p ml-visual-debugger-react/src/engine/training`

- [ ] **Step 2: Write early-stopping.ts**

```typescript
import type {
  TrainingResult,
  ProgressCallback,
  EarlyStoppingConfig,
} from "../types.ts";
import type { Trainer } from "../trainers/base.ts";
import { computeClassificationMetrics, computeRegressionMetrics } from "../../viz/metrics-plots.ts";

/**
 * Wraps a trainer with early stopping logic.
 * Splits training data into train-inner + validation,
 * monitors validation loss, and signals stop when no improvement.
 */
export function trainWithEarlyStopping(
  trainer: Trainer,
  XTrain: number[][],
  yTrain: number[],
  hyperparams: Record<string, number>,
  snapshotInterval: number,
  config: EarlyStoppingConfig,
  taskType: "classification" | "regression",
  onProgress?: ProgressCallback
): TrainingResult {
  const n = XTrain.length;
  const valSize = Math.max(2, Math.round(n * config.validationSplit));
  const trainSize = n - valSize;

  // Simple split: last valSize samples for validation
  const XTrainInner = XTrain.slice(0, trainSize);
  const yTrainInner = yTrain.slice(0, trainSize);
  const XVal = XTrain.slice(trainSize);
  const yVal = yTrain.slice(trainSize);

  let bestValLoss = Infinity;
  let epochsWithoutImprovement = 0;
  let stopped = false;
  let stopEpoch = 0;

  const shouldStop = () => stopped;

  // Wrap onProgress to monitor validation loss
  const wrappedOnProgress: ProgressCallback = (current, total, snapshot) => {
    if (snapshot && !stopped) {
      // Evaluate validation loss
      const model = snapshot.parameters.model as
        | { predict: (X: number[][]) => number[]; predictProba?: (X: number[][]) => number[][] }
        | undefined;

      let valLoss: number;

      if (model?.predict) {
        const valPreds = model.predict(XVal);
        if (taskType === "classification") {
          const metrics = computeClassificationMetrics(yVal, valPreds);
          valLoss = 1 - metrics.accuracy;
        } else {
          const metrics = computeRegressionMetrics(yVal, valPreds);
          valLoss = metrics.mse;
        }
      } else {
        // Fallback: use training loss from snapshot
        valLoss = snapshot.metrics.loss ?? 0;
      }

      if (valLoss < bestValLoss - config.minDelta) {
        bestValLoss = valLoss;
        epochsWithoutImprovement = 0;
      } else {
        epochsWithoutImprovement++;
      }

      if (epochsWithoutImprovement >= config.patience) {
        stopped = true;
        stopEpoch = current;
      }
    }

    onProgress?.(current, total, snapshot);
  };

  const result = trainer.trainWithSnapshots(
    XTrainInner,
    yTrainInner,
    hyperparams,
    snapshotInterval,
    wrappedOnProgress,
    shouldStop
  );

  if (stopped) {
    return { ...result, earlyStopEpoch: stopEpoch };
  }

  return result;
}

/** List of trainer keys that support early stopping (have iterative training loops) */
export const ITERATIVE_TRAINER_KEYS = new Set([
  "logistic_regression",
  "linear_regression",
  "mlp",
  "mlp_reg",
  "gradient_boosting",
  "gradient_boosting_reg",
  "linear_svm",
]);
```

- [ ] **Step 3: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/engine/training/early-stopping.ts
git commit -m "feat: create early stopping wrapper for iterative trainers"
```

---

### Task 8: Add early stopping + CV config to training store

**Files:**
- Modify: `src/store/training-store.ts`

- [ ] **Step 1: Add config state and actions**

Add imports at the top:
```typescript
import type {
  TrainingResult,
  RunHistoryEntry,
  EarlyStoppingConfig,
  CrossValidationConfig,
  CVResult,
} from "../engine/types.ts";
```

Add to `TrainingState` interface (after `clearHistory`):
```typescript
  // Early stopping
  earlyStoppingConfig: EarlyStoppingConfig;
  setEarlyStoppingConfig: (config: Partial<EarlyStoppingConfig>) => void;

  // Cross-validation
  crossValidationConfig: CrossValidationConfig;
  setCrossValidationConfig: (config: Partial<CrossValidationConfig>) => void;
  lastCVResult: CVResult | null;
  setLastCVResult: (result: CVResult | null) => void;
```

Add to the `create()` body (before the actions):
```typescript
  earlyStoppingConfig: {
    enabled: false,
    patience: 10,
    minDelta: 0.001,
    validationSplit: 0.1,
  },
  crossValidationConfig: {
    enabled: false,
    k: 5,
  },
  lastCVResult: null,
```

Add actions:
```typescript
  setEarlyStoppingConfig: (config) =>
    set((s) => ({
      earlyStoppingConfig: { ...s.earlyStoppingConfig, ...config },
    })),
  setCrossValidationConfig: (config) =>
    set((s) => ({
      crossValidationConfig: { ...s.crossValidationConfig, ...config },
    })),
  setLastCVResult: (result) => set({ lastCVResult: result }),
```

- [ ] **Step 2: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/store/training-store.ts
git commit -m "feat: add early stopping and CV config to training store"
```

---

### Task 9: Add Advanced section UI to TrainControls

**Files:**
- Modify: `src/components/train/TrainControls.tsx`

- [ ] **Step 1: Import new dependencies**

Add imports:
```typescript
import { ITERATIVE_TRAINER_KEYS } from "../../engine/training/early-stopping.ts";
import { trainWithEarlyStopping } from "../../engine/training/early-stopping.ts";
import { Settings } from "lucide-react";
```

- [ ] **Step 2: Add store selectors for early stopping config**

Inside the component, add:
```typescript
  const {
    earlyStoppingConfig, setEarlyStoppingConfig,
    crossValidationConfig, setCrossValidationConfig,
    lastCVResult, setLastCVResult,
  } = useTrainingStore();

  const isIterative = ITERATIVE_TRAINER_KEYS.has(selectedAlgorithm);
```

- [ ] **Step 3: Wire early stopping into handleTrain**

In `handleTrain`, replace the direct `trainer.trainWithSnapshots(...)` call with:

```typescript
        let result;
        if (earlyStoppingConfig.enabled && isIterative) {
          result = trainWithEarlyStopping(
            trainer,
            prepared.XTrain,
            prepared.yTrain,
            hyperparams as Record<string, number>,
            1,
            earlyStoppingConfig,
            taskType,
            (current, total, snapshot) => {
              setTrainingProgress(current / total);
              if (snapshot) {
                setLiveSnapshots((prev) => [...prev, snapshot]);
              }
            }
          );
        } else {
          result = trainer.trainWithSnapshots(
            prepared.XTrain,
            prepared.yTrain,
            hyperparams as Record<string, number>,
            1,
            (current, total, snapshot) => {
              setTrainingProgress(current / total);
              if (snapshot) {
                setLiveSnapshots((prev) => [...prev, snapshot]);
              }
            }
          );
        }
```

Update the success toast to mention early stopping:
```typescript
        const esMsg = result.earlyStopEpoch
          ? ` (stopped early at epoch ${result.earlyStopEpoch})`
          : "";
        addToast({ type: "success", message: `Model trained in ${result.trainingTime}ms${metricStr}${esMsg}` });
```

- [ ] **Step 4: Add Advanced section JSX**

After the Data Configuration `</Card>` (line 174) and before the Train button (line 177), add:

```tsx
        {/* Advanced section */}
        <Card>
          <h2 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest mb-4">
            <Settings size={12} className="inline mr-1.5 -mt-0.5" />
            Advanced
          </h2>

          {/* Early Stopping */}
          {isIterative && (
            <div className="mb-4">
              <Checkbox
                checked={earlyStoppingConfig.enabled}
                onChange={(checked) => setEarlyStoppingConfig({ enabled: checked })}
                label="Enable Early Stopping"
              />
              {earlyStoppingConfig.enabled && (
                <div className="ml-6 mt-3 p-3 rounded-lg bg-violet-500/5 border border-violet-500/10 space-y-3">
                  <Slider
                    label="Patience"
                    value={earlyStoppingConfig.patience}
                    min={3}
                    max={50}
                    step={1}
                    onChange={(v) => setEarlyStoppingConfig({ patience: v })}
                    formatValue={(v) => `${v} epochs`}
                  />
                  <Slider
                    label="Min Delta"
                    value={earlyStoppingConfig.minDelta}
                    min={0.0001}
                    max={0.01}
                    step={0.0001}
                    onChange={(v) => setEarlyStoppingConfig({ minDelta: v })}
                    formatValue={(v) => v.toFixed(4)}
                  />
                  <Slider
                    label="Validation Split"
                    value={earlyStoppingConfig.validationSplit}
                    min={0.05}
                    max={0.3}
                    step={0.05}
                    onChange={(v) => setEarlyStoppingConfig({ validationSplit: v })}
                    formatValue={(v) => `${(v * 100).toFixed(0)}%`}
                  />
                </div>
              )}
            </div>
          )}

          {!isIterative && (
            <p className="text-xs text-text-dim mb-4">
              Early stopping is not available for {selectedAlgorithm.replace(/_/g, " ")}.
            </p>
          )}

          {/* Divider */}
          <div className="h-px bg-void-700 my-4" />

          {/* Cross-Validation */}
          <Checkbox
            checked={crossValidationConfig.enabled}
            onChange={(checked) => setCrossValidationConfig({ enabled: checked })}
            label="Use Cross-Validation"
          />
          {crossValidationConfig.enabled && (
            <div className="ml-6 mt-3 p-3 rounded-lg bg-violet-500/5 border border-violet-500/10 space-y-2">
              <Slider
                label="Number of Folds (k)"
                value={crossValidationConfig.k}
                min={2}
                max={10}
                step={1}
                onChange={(v) => setCrossValidationConfig({ k: v })}
                formatValue={(v) => `${v}`}
              />
              <p className="text-[10px] text-text-dim">
                Test size slider hidden — each fold serves as validation.
              </p>
            </div>
          )}
        </Card>
```

Hide the test size slider when CV is enabled — wrap the existing `<Slider label="Test size" ...>` in:
```tsx
          {!crossValidationConfig.enabled && (
            <Slider ... />
          )}
```

Update the train button label:
```tsx
          {isTraining
            ? "Training..."
            : crossValidationConfig.enabled
              ? `Start Training (${crossValidationConfig.k}-Fold CV)`
              : "Start Training"}
```

- [ ] **Step 5: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/components/train/TrainControls.tsx
git commit -m "feat: add Advanced section with early stopping controls to TrainControls"
```

---

### Task 10: Add early stop marker to loss chart

**Files:**
- Modify: `src/viz/loss-chart.ts`

- [ ] **Step 1: Add earlyStopEpoch parameter to renderLossChart**

Update the function signature:
```typescript
export function renderLossChart(
  container: HTMLElement,
  snapshots: TrainingSnapshot[],
  width = 500,
  height = 300,
  earlyStopEpoch?: number
): void {
```

After the tooltip overlay circles block (before the closing `}`), add:

```typescript
  // Early stop marker
  if (earlyStopEpoch !== undefined) {
    const stopX = x(earlyStopEpoch);
    g.append("line")
      .attr("x1", stopX)
      .attr("y1", 0)
      .attr("x2", stopX)
      .attr("y2", h)
      .attr("stroke", "#ef4444")
      .attr("stroke-dasharray", "6,3")
      .attr("stroke-width", 1.5);

    g.append("text")
      .attr("x", stopX + 4)
      .attr("y", 12)
      .attr("font-size", 9)
      .attr("fill", "#ef4444")
      .text(`Early stop (epoch ${earlyStopEpoch})`);
  }
```

- [ ] **Step 2: Pass earlyStopEpoch from LiveTrainingChart**

In `src/components/train/LiveTrainingChart.tsx`, add `earlyStopEpoch` prop:
```typescript
interface Props {
  snapshots: TrainingSnapshot[];
  earlyStopEpoch?: number;
}
```

Pass it to `renderLossChart`:
```typescript
renderLossChart(containerRef.current, snapshots, 500, 200, earlyStopEpoch);
```

In `TrainControls.tsx`, pass `earlyStopEpoch` to the `LiveTrainingChart`:
```tsx
<LiveTrainingChart snapshots={liveSnapshots} earlyStopEpoch={result?.earlyStopEpoch} />
```

Note: We need to store the result temporarily. Add a ref:
```typescript
const lastResultRef = useRef<TrainingResult | null>(null);
```

After `setCurrentResult(result)`:
```typescript
lastResultRef.current = result;
```

Then pass:
```tsx
<LiveTrainingChart snapshots={liveSnapshots} earlyStopEpoch={lastResultRef.current?.earlyStopEpoch} />
```

- [ ] **Step 3: Also pass earlyStopEpoch in TrainingPlayback (Viz tab)**

Read `src/components/viz/TrainingPlayback.tsx` and pass `earlyStopEpoch` from `result.earlyStopEpoch` to `renderLossChart` calls there too.

- [ ] **Step 4: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/viz/loss-chart.ts src/components/train/LiveTrainingChart.tsx src/components/train/TrainControls.tsx src/components/viz/TrainingPlayback.tsx
git commit -m "feat: add early stop marker line to loss chart"
```

---

## Chunk 3: Cross-Validation

### Task 11: Create cross-validation orchestrator

**Files:**
- Create: `src/engine/training/cross-validation.ts`

- [ ] **Step 1: Write cross-validation.ts**

```typescript
import type { TrainingResult, CVResult, EarlyStoppingConfig } from "../types.ts";
import type { Trainer } from "../trainers/base.ts";
import { createRng } from "../math.ts";
import { trainWithEarlyStopping, ITERATIVE_TRAINER_KEYS } from "./early-stopping.ts";

/**
 * Run k-fold cross-validation.
 * Returns aggregated metrics and the best fold's full TrainingResult.
 */
export function runCrossValidation(
  trainer: Trainer,
  X: number[][],
  y: number[],
  hyperparams: Record<string, number>,
  k: number,
  taskType: "classification" | "regression",
  earlyStoppingConfig?: EarlyStoppingConfig,
  onFoldProgress?: (fold: number, k: number, foldResult: TrainingResult) => void,
  onProgress?: (current: number, total: number) => void
): CVResult {
  const n = X.length;
  const rng = createRng(42);

  // Shuffle indices
  const indices = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  // Create k folds
  const foldSize = Math.floor(n / k);
  const folds: number[][] = [];
  for (let i = 0; i < k; i++) {
    const start = i * foldSize;
    const end = i === k - 1 ? n : start + foldSize;
    folds.push(indices.slice(start, end));
  }

  const foldResults: TrainingResult[] = [];
  const foldMetrics: Record<string, number>[] = [];

  for (let i = 0; i < k; i++) {
    // Split: fold i is validation, rest is training
    const valIndices = folds[i];
    const trainIndices = folds.filter((_, j) => j !== i).flat();

    const XFoldTrain = trainIndices.map((idx) => X[idx]);
    const yFoldTrain = trainIndices.map((idx) => y[idx]);

    // Train this fold
    let result: TrainingResult;

    const useEarlyStopping =
      earlyStoppingConfig?.enabled && ITERATIVE_TRAINER_KEYS.has(trainer.key);

    if (useEarlyStopping && earlyStoppingConfig) {
      result = trainWithEarlyStopping(
        trainer,
        XFoldTrain,
        yFoldTrain,
        hyperparams,
        1,
        earlyStoppingConfig,
        taskType
      );
    } else {
      result = trainer.trainWithSnapshots(
        XFoldTrain,
        yFoldTrain,
        hyperparams,
        1
      );
    }

    // Evaluate on validation fold
    const XVal = valIndices.map((idx) => X[idx]);
    const yVal = valIndices.map((idx) => y[idx]);
    const valPreds = result.finalModel.predict(XVal);

    let metrics: Record<string, number>;
    if (taskType === "classification") {
      let correct = 0;
      for (let j = 0; j < yVal.length; j++) {
        if (valPreds[j] === yVal[j]) correct++;
      }
      const accuracy = correct / yVal.length;

      // Compute precision, recall, f1 (macro average)
      const classes = [...new Set([...yVal, ...valPreds])].sort((a, b) => a - b);
      let totalPrecision = 0;
      let totalRecall = 0;
      for (const cls of classes) {
        const tp = yVal.filter((v, j) => v === cls && valPreds[j] === cls).length;
        const fp = yVal.filter((v, j) => v !== cls && valPreds[j] === cls).length;
        const fn = yVal.filter((v, j) => v === cls && valPreds[j] !== cls).length;
        totalPrecision += tp + fp > 0 ? tp / (tp + fp) : 0;
        totalRecall += tp + fn > 0 ? tp / (tp + fn) : 0;
      }
      const precision = classes.length > 0 ? totalPrecision / classes.length : 0;
      const recall = classes.length > 0 ? totalRecall / classes.length : 0;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

      metrics = { accuracy, precision, recall, f1 };
    } else {
      let sse = 0, sae = 0, meanTrue = 0;
      for (let j = 0; j < yVal.length; j++) meanTrue += yVal[j];
      meanTrue /= yVal.length;
      let sst = 0;
      for (let j = 0; j < yVal.length; j++) {
        const err = yVal[j] - valPreds[j];
        sse += err * err;
        sae += Math.abs(err);
        sst += (yVal[j] - meanTrue) ** 2;
      }
      const mse = sse / yVal.length;
      metrics = {
        r2: sst > 0 ? 1 - sse / sst : 0,
        rmse: Math.sqrt(mse),
        mae: sae / yVal.length,
        mse,
      };
    }

    foldResults.push(result);
    foldMetrics.push(metrics);

    onFoldProgress?.(i, k, result);
    onProgress?.(i + 1, k);
  }

  // Compute mean and std
  const allKeys = Object.keys(foldMetrics[0]);
  const meanMetrics: Record<string, number> = {};
  const stdMetrics: Record<string, number> = {};

  for (const key of allKeys) {
    const vals = foldMetrics.map((m) => m[key]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    meanMetrics[key] = mean;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    stdMetrics[key] = Math.sqrt(variance);
  }

  // Best fold by primary metric
  const primaryKey = taskType === "classification" ? "accuracy" : "r2";
  let bestFoldIndex = 0;
  let bestVal = -Infinity;
  for (let i = 0; i < k; i++) {
    if (foldMetrics[i][primaryKey] > bestVal) {
      bestVal = foldMetrics[i][primaryKey];
      bestFoldIndex = i;
    }
  }

  return {
    foldMetrics,
    meanMetrics,
    stdMetrics,
    bestFoldIndex,
    bestFoldResult: foldResults[bestFoldIndex],
  };
}
```

- [ ] **Step 2: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/engine/training/cross-validation.ts
git commit -m "feat: create k-fold cross-validation orchestrator"
```

---

### Task 12: Wire cross-validation into TrainControls

**Files:**
- Modify: `src/components/train/TrainControls.tsx`

- [ ] **Step 1: Import runCrossValidation**

```typescript
import { runCrossValidation } from "../../engine/training/cross-validation.ts";
```

- [ ] **Step 2: Add CV branch in handleTrain**

Replace the training logic block (the `if (earlyStoppingConfig.enabled && isIterative)` / `else` block) with a three-way branch:

```typescript
        let result: TrainingResult;

        if (crossValidationConfig.enabled) {
          // Cross-validation mode
          const cvResult = runCrossValidation(
            trainer,
            prepared.XTrain,
            prepared.yTrain,
            hyperparams as Record<string, number>,
            crossValidationConfig.k,
            taskType,
            earlyStoppingConfig.enabled && isIterative ? earlyStoppingConfig : undefined,
            (_fold, _k, foldResult) => {
              // Show last fold's snapshots in live chart
              setLiveSnapshots(foldResult.snapshots);
            },
            (current, total) => {
              setTrainingProgress(current / total);
            }
          );

          result = cvResult.bestFoldResult;
          setLastCVResult(cvResult);

          // Build CV-specific toast
          const primaryKey = taskType === "classification" ? "accuracy" : "r2";
          const meanVal = cvResult.meanMetrics[primaryKey];
          const stdVal = cvResult.stdMetrics[primaryKey];
          const pctMean = (meanVal * 100).toFixed(1);
          const pctStd = (stdVal * 100).toFixed(1);
          addToast({
            type: "success",
            message: `${crossValidationConfig.k}-fold CV complete — ${primaryKey}: ${pctMean}% ± ${pctStd}%`,
          });
        } else if (earlyStoppingConfig.enabled && isIterative) {
          // Early stopping only
          setLastCVResult(null);
          result = trainWithEarlyStopping(
            trainer,
            prepared.XTrain,
            prepared.yTrain,
            hyperparams as Record<string, number>,
            1,
            earlyStoppingConfig,
            taskType,
            (current, total, snapshot) => {
              setTrainingProgress(current / total);
              if (snapshot) setLiveSnapshots((prev) => [...prev, snapshot]);
            }
          );

          const esMsg = result.earlyStopEpoch
            ? ` (stopped early at epoch ${result.earlyStopEpoch})`
            : "";
          addToast({ type: "success", message: `Model trained in ${result.trainingTime}ms${metricStr}${esMsg}` });
        } else {
          // Normal training
          setLastCVResult(null);
          result = trainer.trainWithSnapshots(
            prepared.XTrain,
            prepared.yTrain,
            hyperparams as Record<string, number>,
            1,
            (current, total, snapshot) => {
              setTrainingProgress(current / total);
              if (snapshot) setLiveSnapshots((prev) => [...prev, snapshot]);
            }
          );
        }
```

Note: Move the toast logic for the non-CV cases into the branches above. For CV, the toast is already inside the branch. For the normal case, keep the existing toast after the training block.

Also update the `RunHistoryEntry` to include `cvResult`:
```typescript
        const entry: RunHistoryEntry = {
          ...existingEntryProps,
          cvResult: crossValidationConfig.enabled ? lastCVResult : undefined,
        };
```

Wait — `lastCVResult` is stored in the store, not local. Instead, capture it:
```typescript
        const cvResultForHistory = crossValidationConfig.enabled
          ? useTrainingStore.getState().lastCVResult
          : undefined;

        const entry: RunHistoryEntry = {
          id: `run-${Date.now()}`,
          name: `${trainer.name} #${Date.now() % 1000}`,
          timestamp: Date.now(),
          algorithm: selectedAlgorithm,
          taskType,
          metrics: finalMetrics,
          trainingTime: result.trainingTime,
          hyperparams,
          result,
          cvResult: cvResultForHistory ?? undefined,
        };
```

- [ ] **Step 3: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/components/train/TrainControls.tsx
git commit -m "feat: wire cross-validation into training flow"
```

---

### Task 13: Create CVSummary component

**Files:**
- Create: `src/components/results/CVSummary.tsx`

- [ ] **Step 1: Write CVSummary.tsx**

```tsx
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
```

- [ ] **Step 2: Render CVSummary in ModelResults.tsx**

In `src/components/results/ModelResults.tsx`, import:
```typescript
import { useTrainingStore } from "../../store/training-store.ts";
import { CVSummary } from "./CVSummary.tsx";
```

Add store selector:
```typescript
  const lastCVResult = useTrainingStore((s) => s.lastCVResult);
```

In the JSX, before the metrics summary Card, add:
```tsx
      {lastCVResult && (
        <CVSummary cvResult={lastCVResult} taskType={prepared.taskType} />
      )}
```

- [ ] **Step 3: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/components/results/CVSummary.tsx src/components/results/ModelResults.tsx
git commit -m "feat: add CVSummary component to Results tab"
```

---

## Chunk 4: Click-to-Explain

### Task 14: Add selectedInstance state to ui-store

**Files:**
- Modify: `src/store/ui-store.ts`

- [ ] **Step 1: Add types and state**

After `Toast` interface, add:
```typescript
export type InstanceSource = "scatter" | "confusion" | "residual" | "browser";
```

Add to `UIState` interface:
```typescript
  selectedInstance: { index: number; source: InstanceSource } | null;
  setSelectedInstance: (instance: { index: number; source: InstanceSource } | null) => void;
```

Add to `create()` body:
```typescript
  selectedInstance: null,
  setSelectedInstance: (instance) => set({ selectedInstance: instance }),
```

- [ ] **Step 2: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/store/ui-store.ts
git commit -m "feat: add selectedInstance state to UI store"
```

---

### Task 15: Add click handlers to metrics-plots.ts

**Files:**
- Modify: `src/viz/metrics-plots.ts`

- [ ] **Step 1: Refactor render functions to accept options object**

For each of the render functions that need click handlers, add an optional `options` parameter at the end:

```typescript
interface ChartInteractionOptions {
  onPointClick?: (index: number) => void;
  selectedIndex?: number | null;
}
```

Add this interface near the top of the file (after imports).

Update `renderConfusionMatrix`:
```typescript
export function renderConfusionMatrix(
  container: HTMLDivElement,
  yTrue: number[],
  yPred: number[],
  classNames?: string[],
  width = 400,
  height = 400,
  tutorialMode?: boolean,
  options?: ChartInteractionOptions
) {
```

After the cells are drawn (inside the nested `for` loops), add click handlers to the rect elements. Before the `.on("mouseenter", ...)` chain, add:
```typescript
        .on("click", () => {
          if (!options?.onPointClick) return;
          // Find a sample from this cell (prefer misclassified for off-diagonal)
          for (let idx = 0; idx < yTrue.length; idx++) {
            if (classes.indexOf(yTrue[idx]) === r && classes.indexOf(yPred[idx]) === c) {
              options.onPointClick(idx);
              break;
            }
          }
        })
```

- [ ] **Step 2: Add click handlers to renderActualVsPredicted**

Update signature:
```typescript
export function renderActualVsPredicted(
  container: HTMLDivElement,
  yActual: number[],
  yPred: number[],
  width = 450,
  height = 400,
  options?: ChartInteractionOptions
) {
```

Add to the scatter circle chain (after `.attr("opacity", 0.5)`):
```typescript
    .attr("stroke", (_, i) => options?.selectedIndex === i ? "#a78bfa" : "none")
    .attr("stroke-width", (_, i) => options?.selectedIndex === i ? 2 : 0)
    .on("click", (_, d) => {
      const idx = yActual.indexOf(d.actual);
      // Find exact index matching both actual and pred
      for (let i = 0; i < yActual.length; i++) {
        if (yActual[i] === d.actual && yPred[i] === d.pred) {
          options?.onPointClick?.(i);
          break;
        }
      }
    })
```

Wait, the data is `{ actual, pred }` which may have duplicates. Better approach — store the index in the data:

Change the data binding:
```typescript
  g.selectAll("circle")
    .data(yActual.map((a, i) => ({ actual: a, pred: yPred[i], idx: i })))
    .join("circle")
    ...
    .on("click", (_event: MouseEvent, d: { actual: number; pred: number; idx: number }) => {
      options?.onPointClick?.(d.idx);
    })
```

Add highlight for selected point:
```typescript
    .attr("stroke", (d) => options?.selectedIndex === d.idx ? "#a78bfa" : "none")
    .attr("stroke-width", (d) => options?.selectedIndex === d.idx ? 2.5 : 0)
```

- [ ] **Step 3: Add click handlers to renderResiduals**

Same pattern as renderActualVsPredicted:
```typescript
export function renderResiduals(
  container: HTMLDivElement,
  yActual: number[],
  yPred: number[],
  width = 450,
  height = 350,
  options?: ChartInteractionOptions
) {
```

Change data binding to include index:
```typescript
    .data(yPred.map((p, i) => ({ pred: p, res: residuals[i], idx: i })))
```

Add click handler and highlight.

- [ ] **Step 4: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/viz/metrics-plots.ts
git commit -m "feat: add click handlers and selection highlight to Results chart functions"
```

---

### Task 16: Create InlineExplanation component

**Files:**
- Create: `src/components/results/InlineExplanation.tsx`

- [ ] **Step 1: Write InlineExplanation.tsx**

```tsx
import { useRef, useEffect, useMemo } from "react";
import { useTrainingStore } from "../../store/training-store.ts";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useUIStore } from "../../store/ui-store.ts";
import { computeKernelShap } from "../../engine/explain/shap.ts";
import { limeExplain } from "../../engine/explain/lime.ts";
import { renderShapForce } from "../../viz/shap-plots.ts";
import { renderLimeBar } from "../../viz/lime-plots.ts";
import { Card } from "../ui/Card.tsx";
import { X } from "lucide-react";

export function InlineExplanation() {
  const selectedInstance = useUIStore((s) => s.selectedInstance);
  const setSelectedInstance = useUIStore((s) => s.setSelectedInstance);
  const result = useTrainingStore((s) => s.currentResult);
  const prepared = useDatasetStore((s) => s.preparedData);

  const shapRef = useRef<HTMLDivElement>(null);
  const limeRef = useRef<HTMLDivElement>(null);

  const explanation = useMemo(() => {
    if (!selectedInstance || !result || !prepared) return null;

    const idx = selectedInstance.index;
    const instance = prepared.XTest[idx];
    if (!instance) return null;

    // Compute single-instance SHAP
    const shapValues = computeKernelShap(
      result.finalModel,
      [instance],
      prepared.XTrain.slice(0, 50),
      prepared.featureNames
    );

    // Compute LIME
    const limeResult = limeExplain(
      result.finalModel,
      instance,
      prepared.XTrain,
      prepared.featureNames
    );

    return { shapValues, limeResult, instance, idx };
  }, [selectedInstance, result, prepared]);

  useEffect(() => {
    if (!explanation) return;

    if (shapRef.current) {
      renderShapForce(
        shapRef.current,
        explanation.shapValues.values[0],
        explanation.shapValues.featureNames,
        explanation.instance,
        explanation.shapValues.baseValue
      );
    }

    if (limeRef.current) {
      renderLimeBar(limeRef.current, explanation.limeResult);
    }
  }, [explanation]);

  if (!explanation || !prepared) return null;

  return (
    <Card className="animate-tab-enter">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest">
          Instance #{explanation.idx} Explanation
        </h3>
        <button
          onClick={() => setSelectedInstance(null)}
          className="text-text-dim hover:text-text-muted transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* Feature values */}
      <div className="flex flex-wrap gap-2 mb-4">
        {prepared.featureNames.map((name, i) => (
          <div key={name} className="glass-card px-2 py-1 text-xs">
            <span className="text-text-muted">{name}: </span>
            <span className="font-mono text-violet-400">
              {explanation.instance[i]?.toFixed(3)}
            </span>
          </div>
        ))}
      </div>

      {/* Side-by-side SHAP + LIME */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <h4 className="text-[10px] text-text-dim uppercase tracking-wider mb-2">
            SHAP Force Plot
          </h4>
          <div ref={shapRef} className="min-h-[120px]" />
        </div>
        <div>
          <h4 className="text-[10px] text-text-dim uppercase tracking-wider mb-2">
            LIME Weights
          </h4>
          <div ref={limeRef} className="min-h-[120px]" />
        </div>
      </div>
    </Card>
  );
}
```

- [ ] **Step 2: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/components/results/InlineExplanation.tsx
git commit -m "feat: create InlineExplanation component with SHAP + LIME"
```

---

### Task 17: Wire click handlers and InlineExplanation into ModelResults

**Files:**
- Modify: `src/components/results/ModelResults.tsx`

- [ ] **Step 1: Import and wire click handlers**

Add imports:
```typescript
import { useUIStore } from "../../store/ui-store.ts";
import type { InstanceSource } from "../../store/ui-store.ts";
import { InlineExplanation } from "./InlineExplanation.tsx";
```

Add store selectors:
```typescript
  const selectedInstance = useUIStore((s) => s.selectedInstance);
  const setSelectedInstance = useUIStore((s) => s.setSelectedInstance);
```

Create click handler:
```typescript
  const handlePointClick = useCallback(
    (index: number, source: InstanceSource) => {
      setSelectedInstance(
        selectedInstance?.index === index ? null : { index, source }
      );
    },
    [selectedInstance, setSelectedInstance]
  );
```

- [ ] **Step 2: Pass options to render functions**

Update the `useEffect` to pass click options:

For classification:
```typescript
      if (plot1Ref.current) {
        renderConfusionMatrix(
          plot1Ref.current, prepared.yTest, predictions.yPred,
          undefined, undefined, undefined, tutorialMode,
          {
            onPointClick: (idx) => handlePointClick(idx, "confusion"),
            selectedIndex: selectedInstance?.index ?? null,
          }
        );
      }
```

For regression `renderActualVsPredicted`:
```typescript
      if (plot1Ref.current) {
        renderActualVsPredicted(
          plot1Ref.current, prepared.yTest, predictions.yPred,
          undefined, undefined,
          {
            onPointClick: (idx) => handlePointClick(idx, "scatter"),
            selectedIndex: selectedInstance?.index ?? null,
          }
        );
      }
```

For `renderResiduals`:
```typescript
      if (plot2Ref.current) {
        renderResiduals(
          plot2Ref.current, prepared.yTest, predictions.yPred,
          undefined, undefined,
          {
            onPointClick: (idx) => handlePointClick(idx, "residual"),
            selectedIndex: selectedInstance?.index ?? null,
          }
        );
      }
```

Add `selectedInstance` and `handlePointClick` to the `useEffect` dependency array.

- [ ] **Step 3: Render InlineExplanation**

After the charts grid, before the "Evaluated on..." text, add:
```tsx
      {/* Inline explanation for selected instance */}
      <InlineExplanation />
```

- [ ] **Step 4: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/results/ModelResults.tsx
git commit -m "feat: wire click-to-explain into Results tab charts"
```

---

## Chunk 5: Instance Browser + Final Integration

### Task 18: Create InstanceBrowser component

**Files:**
- Create: `src/components/results/InstanceBrowser.tsx`

- [ ] **Step 1: Write InstanceBrowser.tsx**

```tsx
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
    if (sortKey !== col) return <span className="text-text-dim ml-1">↕</span>;
    return <span className="text-violet-400 ml-1">{sortDir === "asc" ? "▲" : "▼"}</span>;
  };

  return (
    <Card>
      {/* Header (always visible) */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center justify-between w-full text-left cursor-pointer"
      >
        <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest">
          Instance Browser — {rows.length} test samples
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
                          ? "bg-violet-500/8 border-l-3 border-l-violet-500"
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
                          ) : "—"}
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
```

- [ ] **Step 2: Add table cell CSS to index.css**

Append to `src/index.css`:
```css
/* ── Instance Browser table ──────────────────────────── */
.th-cell {
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding: 6px 12px;
  font-size: 10px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.35);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  user-select: none;
}

.td-cell {
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
  padding: 6px 12px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
}
```

- [ ] **Step 3: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/components/results/InstanceBrowser.tsx src/index.css
git commit -m "feat: create InstanceBrowser component with sort, filter, pagination"
```

---

### Task 19: Wire InstanceBrowser into ModelResults

**Files:**
- Modify: `src/components/results/ModelResults.tsx`

- [ ] **Step 1: Import and render InstanceBrowser**

Add import:
```typescript
import { InstanceBrowser } from "./InstanceBrowser.tsx";
```

In the JSX, after the metrics summary Card and CVSummary, and before the charts grid, add:
```tsx
      {/* Instance Browser */}
      <InstanceBrowser />
```

- [ ] **Step 2: Verify build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/components/results/ModelResults.tsx
git commit -m "feat: render InstanceBrowser in Results tab"
```

---

### Task 20: Final build verification and lint

- [ ] **Step 1: Full build**

Run: `cd ml-visual-debugger-react && npm run build`
Expected: PASS, zero TypeScript errors

- [ ] **Step 2: Lint**

Run: `cd ml-visual-debugger-react && npm run lint`
Expected: PASS or warnings-only

- [ ] **Step 3: Fix any issues**

If build or lint reveal issues, fix and commit:
```bash
git add -A
git commit -m "fix: resolve build/lint issues from Phase 2 implementation"
```

---

## Verification Checklist

After all tasks are complete, manually verify:

1. **State Persistence:** Load dataset → refresh → dataset restored. Train → refresh → run history restored (no live model). Toggle tutorial mode → refresh → persists. "Clear Saved Data" → refresh → clean slate.
2. **Early Stopping:** Train SGD with early stopping → stops before max epochs. Loss chart shows red dashed stop line. Toast reports early stop epoch. Toggle disabled for Decision Tree/KNN.
3. **Cross-Validation:** Enable 5-fold CV → train → progress shows fold count. CV Summary appears in Results with per-fold bars. Best fold's model used for predictions. Test size slider hides when CV on.
4. **Click-to-Explain:** Click scatter point → inline SHAP + LIME appears. Click confusion cell → explanation for sample from that cell. Click × → explanation closes. Violet ring highlight on selected point.
5. **Instance Browser:** Collapsed by default. Expand → sortable table. Sort by confidence/error. Filter "Misclassified". Click row → same instance highlights in chart + explanation appears. Pagination works.
6. **Integration:** Load Iris → Enable CV + Early Stopping → Train → View CV Summary → Click misclassified point → View inline explanation. Refresh → Verify dataset + history restored.
