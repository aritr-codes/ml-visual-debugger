# UX Improvements Phase 2: "Make It Smart"

## Context

Phase 1 ("Make It Alive") added interactivity, feedback, and onboarding — toast notifications, sample datasets, pipeline progress, tab badges, D3 chart tooltips, live training chart, and animated tab transitions. Phase 2 builds on this foundation with persistence, enhanced training controls, and interactive explainability.

**This is Phase 2 of 3:**
- Phase 1 (done): Interactivity + Feedback + Onboarding
- **Phase 2** (this spec): Persistence + Enhanced Training + Interactive Explainability
- Phase 3: Navigation + Polish (command palette, breadcrumbs, shortcuts)

**Architecture approach:** Store-First — extend existing Zustand stores with persistence middleware and new state. No new architectural patterns; components and stores remain the single source of truth.

---

## 1. State Persistence

### Purpose
Survive page refresh — restore dataset, training history, and UI preferences automatically so users don't lose their work.

### Storage Strategy
- **IndexedDB** (via `idb-keyval` — ~1KB gzipped) for heavy data: raw dataset, training config, run history
- **localStorage** for lightweight preferences: `tutorialMode`
- **No other new dependencies**

### Persisted Session Shape

```typescript
interface PersistedSession {
  version: 1;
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
    // currentResult NOT persisted — TrainedModel has methods (predict/predictProba)
    // that can't be serialized. Users retrain to get a live model back.
    // RunHistoryEntry.result also contains TrainedModel, so we persist a
    // serializable subset: omit result.finalModel, keep snapshots + metrics only.
  };
}
```

### Why Not Persist `currentResult`?
`TrainedModel` contains `predict()` and `predictProba()` functions. Functions can't be serialized to IndexedDB. Serializing model weights and reconstructing per-algorithm is complex and fragile. Instead: persist run history (metrics/snapshots only), and prompt users to retrain if they want a live model after refresh. Run history comparison works without a live model.

### Serialized Run History
`RunHistoryEntry.result` contains `TrainedModel` (non-serializable). For persistence, we define:

```typescript
type SerializedRunHistoryEntry = Omit<RunHistoryEntry, 'result'> & {
  result: Omit<TrainingResult, 'finalModel'>;
};
```

On save: strip `finalModel` from each entry's result. On restore: hydrate `runHistory` with `result.finalModel` set to `null`. The History tab's comparison charts (radar, loss overlay) use only `metrics` and `snapshots`, so they work without a live model. Any feature requiring `predict()` (e.g., click-to-explain) requires retraining first.

### Version Migration
If the stored `version` doesn't match the current version (1), discard the stored session and start fresh. This avoids complex migration logic for a tool where data loss is low-cost (users can re-upload a CSV).

### IndexedDB Unavailable
If IndexedDB is unavailable (e.g., private browsing in some browsers), silently fall back to no-persistence. The app works identically — state just doesn't survive refresh. No error toast or warning needed.

### Persistence Mechanism
- New file: `src/engine/persistence.ts` — thin async wrapper around IndexedDB
  - `saveSession(session: PersistedSession): Promise<void>`
  - `loadSession(): Promise<PersistedSession | null>`
  - `clearSession(): Promise<void>`
- **Auto-save:** Zustand `subscribe()` on dataset-store and training-store. Debounced at 500ms. Only saves when meaningful state changes (not transient fields like `trainingProgress`, `isTraining`).
- **Auto-restore:** `App.tsx` calls `loadSession()` in a top-level `useEffect` on mount. Hydrates stores. Shows a brief "Restoring session..." skeleton while loading.
- **localStorage:** Single key `ml-debugger-tutorial-mode` for the boolean.

### What Is NOT Persisted
- `preparedData` — derived from `rawDataset`, recomputed on next train
- `currentResult` — contains non-serializable functions
- Playground state — sandbox, starting fresh is appropriate
- `isTraining`, `trainingProgress` — transient
- `sidebarOpen`, `activeTab` — trivial to re-navigate
- `toasts` — ephemeral

### Clear Session
- "Clear Saved Data" button in the Data tab wipes IndexedDB + localStorage and resets all stores
- Fires toast: "Saved data cleared"

### Files Modified
- `src/engine/persistence.ts` — new file
- `src/App.tsx` — add hydration logic on mount
- `src/store/dataset-store.ts` — add subscribe for auto-save
- `src/store/training-store.ts` — add subscribe for auto-save
- `src/store/ui-store.ts` — persist tutorialMode to localStorage
- `src/components/data/DataUpload.tsx` — add "Clear Saved Data" button
- `package.json` — add `idb-keyval` dependency

---

## 2. Early Stopping

### Purpose
Auto-halt training when validation loss stops improving. Prevents overfitting and saves time on iterative algorithms.

### New Types (in `src/engine/types.ts`)

```typescript
interface EarlyStoppingConfig {
  enabled: boolean;
  patience: number;       // default 10 — epochs to wait without improvement
  minDelta: number;       // default 0.001 — minimum improvement to count
  validationSplit: number; // default 0.1 — fraction of training data held out
}
```

### Architecture
Early stopping is implemented as a **wrapper**, not inside individual trainers. New file `src/engine/training/early-stopping.ts` (new `training/` directory alongside existing `trainers/` — separates orchestration logic from algorithm implementations):

1. Splits `XTrain/yTrain` into train-inner + validation (using `validationSplit`)
2. Calls `trainer.trainWithSnapshots()` on train-inner
3. At each snapshot (via `onProgress`), evaluates validation loss:
   - Classification: 1 - accuracy on validation set
   - Regression: MSE on validation set
   - Note: this validation metric is used only for the stopping criterion, not displayed in the loss chart. The loss chart continues to show the trainer's own loss metric (e.g., cross-entropy, MSE on training set).
4. Tracks best validation loss + best snapshot iteration
5. If no improvement exceeding `minDelta` for `patience` consecutive epochs, signals stop
6. Injects early stopping metadata into the result

### Trainer Interface Change
Add an optional `shouldStop` parameter to enable external interruption:

```typescript
interface Trainer {
  // ... existing fields ...
  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback,
    shouldStop?: () => boolean  // NEW
  ): TrainingResult;
}
```

Each iterative trainer adds a single `if (shouldStop?.()) break;` at the start of its training loop. Non-iterative trainers (Decision Tree, Random Forest, KNN) ignore it — they have no epoch loop.

### TrainingResult Extension

```typescript
interface TrainingResult {
  // ... existing fields ...
  earlyStopEpoch?: number; // epoch where training was halted (undefined if ran to completion)
}
```

### Which Trainers Support It
Only iterative algorithms benefit:
- Logistic Regression (SGD) ✓
- Linear Regression (SGD) ✓
- MLP ✓
- Gradient Boosting ✓
- Linear SVM ✓ (if SGD-based)

Non-iterative (no epoch loop):
- Decision Tree ✗
- Random Forest ✗
- KNN ✗

The UI disables the early stopping toggle for non-iterative algorithms.

### Visual Feedback
- Live training chart: vertical dashed line at the stop epoch with label "Early stop (epoch N)"
- Toast: "Training stopped early at epoch {N}/{total} — best validation loss: {val}"
- The loss chart in the Viz tab also shows the early stop marker

### Store State (in `src/store/training-store.ts`)

```typescript
// Added to TrainingState
earlyStoppingConfig: EarlyStoppingConfig;
setEarlyStoppingConfig: (config: Partial<EarlyStoppingConfig>) => void;
crossValidationConfig: CrossValidationConfig;
setCrossValidationConfig: (config: Partial<CrossValidationConfig>) => void;
lastCVResult: CVResult | null;
setLastCVResult: (result: CVResult | null) => void;
```

Defaults: `earlyStoppingConfig: { enabled: false, patience: 10, minDelta: 0.001, validationSplit: 0.1 }`, `crossValidationConfig: { enabled: false, k: 5 }`, `lastCVResult: null`. These configs are NOT persisted to IndexedDB (they're cheap to re-set).

### UI in TrainControls
New collapsible "Advanced" section (glass-card) below the Data Configuration card:
- Toggle: "Enable Early Stopping" (checkbox)
- When enabled, show sliders:
  - Patience: 3–50 (default 10)
  - Min Delta: 0.0001–0.01 (default 0.001)
  - Validation Split: 0.05–0.3 (default 0.1)
- Parameters appear in a subtle indented container with violet-tinted background
- Toggle and sliders hidden for non-iterative algorithms

### Files Modified
- `src/engine/types.ts` — add `EarlyStoppingConfig`, extend `TrainingResult`
- `src/engine/training/early-stopping.ts` — new file, wrapper function
- `src/engine/trainers/base.ts` — add `shouldStop` to `Trainer` interface
- `src/engine/trainers/sgd.ts` — add `shouldStop` check in loop
- `src/engine/trainers/mlp.ts` — add `shouldStop` check in loop
- `src/engine/trainers/boosting.ts` — add `shouldStop` check in loop
- `src/engine/trainers/svm.ts` — add `shouldStop` check in loop (if iterative)
- `src/components/train/TrainControls.tsx` — add Advanced section, wire early stopping
- `src/viz/loss-chart.ts` — render early stop marker line

---

## 3. Cross-Validation

### Purpose
Replace or supplement the single train/test split with k-fold cross-validation. Reports aggregated metrics with variance, giving a more robust estimate of model performance.

### New Types (in `src/engine/types.ts`)

```typescript
interface CrossValidationConfig {
  enabled: boolean;
  k: number; // default 5, range 2–10
}

interface CVResult {
  foldMetrics: Record<string, number>[]; // per-fold metrics (k entries)
  meanMetrics: Record<string, number>;   // averaged across folds
  stdMetrics: Record<string, number>;    // standard deviation across folds
  bestFoldIndex: number;                 // which fold had best primary metric
  bestFoldResult: TrainingResult;        // full result from best fold
}
```

### Engine
New file: `src/engine/training/cross-validation.ts`

```typescript
function runCrossValidation(
  trainer: Trainer,
  X: number[][], y: number[],
  hyperparams: Record<string, number>,
  k: number,
  onFoldProgress?: (fold: number, k: number, foldResult: TrainingResult) => void
): CVResult
```

1. Shuffles indices deterministically (seed = 42, hardcoded — not user-configurable to keep scope minimal)
2. Splits into k roughly equal folds
3. For each fold i: train on all-except-i, evaluate on fold i
4. Collects per-fold metrics, computes mean ± std
5. Selects best fold by primary metric (accuracy for classification, R² for regression)
6. Returns `CVResult` with best fold's `TrainingResult` as the "active" model

### Integration with Existing Flow
- `TrainControls.tsx` checks the CV toggle. If enabled, calls `runCrossValidation()` instead of `trainer.trainWithSnapshots()` directly.
- The best fold's `TrainingResult` becomes `currentResult` in the store — Results, Explain, Bias tabs work unchanged.
- `RunHistoryEntry` gets an optional `cvResult?: CVResult` field. History tab can show CV metrics.

### Early Stopping + CV Composition
When both are enabled, each fold's training uses the early stopping wrapper. Each fold may stop at a different epoch. This requires no special handling — the wrapper is applied per-fold inside `runCrossValidation()`.

### UI in TrainControls
In the same "Advanced" collapsible section:
- Toggle: "Use Cross-Validation" (checkbox)
- When enabled: slider for k (2–10, default 5)
- When CV is enabled: the test size slider is **hidden** (each fold serves as validation)
- Train button label updates: "Start Training (5-Fold CV)"

### Progress Feedback
- Progress bar: "Fold 3/5 — Training..."
- Live training chart: shows current fold's loss curve, resets between folds
- Toast on completion: "5-fold CV complete — Accuracy: 94.2% ± 1.3%"

### CV Summary Component
New component `src/components/results/CVSummary.tsx`, rendered at top of Results tab when CV was used:
- Header: "5-Fold Cross-Validation" with badge "Best: Fold 3"
- Mean ± std metric cards (same style as existing MetricCard)
- Horizontal bar chart showing per-fold primary metric values
- Best fold highlighted with violet border
- Below the summary: standard Results charts show best fold's predictions

### Files Modified
- `src/engine/types.ts` — add `CrossValidationConfig`, `CVResult`, extend `RunHistoryEntry`
- `src/engine/training/cross-validation.ts` — new file
- `src/components/train/TrainControls.tsx` — add CV toggle, wire to `runCrossValidation()`
- `src/components/results/CVSummary.tsx` — new component
- `src/components/results/ModelResults.tsx` — render CVSummary when CV result exists

---

## 4. Click-to-Explain

### Purpose
Click any data point in the Results tab charts to instantly see its SHAP and LIME explanation inline — without navigating to the Explain tab.

### New Shared State (in `src/store/ui-store.ts`)

```typescript
// Added to UIState
type InstanceSource = "scatter" | "confusion" | "residual" | "browser";

selectedInstance: {
  index: number;        // index into XTest
  source: InstanceSource;
} | null;
setSelectedInstance: (instance: { index: number; source: InstanceSource } | null) => void;
```

### How It Works

1. **Results charts get click handlers.** In `metrics-plots.ts`:
   - **Actual vs. Predicted scatter** (regression): clicking a point sets `selectedInstance` to that test sample's index
   - **Confusion matrix cells** (classification): clicking a cell selects a sample from that cell (first misclassified if off-diagonal, first correct if diagonal)
   - **Residual scatter** (regression): clicking sets the point's index
   - Visual feedback: clicked point gets a violet ring highlight (`stroke: violet-500, stroke-width: 2`), previous selection clears

2. **Click handlers receive a callback.** The viz functions are pure (no store access). `ModelResults.tsx` passes an `onPointClick: (index: number, source: InstanceSource) => void` callback to the render functions, which attach it to D3 click events. Note: the existing render functions already have 7+ positional parameters. When adding `onPointClick`, refactor the affected functions to accept an options object instead of growing the parameter list further.

3. **Inline explanation panel appears.** When `selectedInstance` is non-null, `InlineExplanation` component renders below the Results charts:
   - Shows selected instance's feature values in a compact row of mini-cards
   - Computes SHAP force plot for that single instance (reuses `computeKernelShap()` from `engine/explain/shap.ts` with 1 sample)
   - Computes LIME explanation (reuses `limeExplain()` from `engine/explain/lime.ts`)
   - Renders both side-by-side as horizontal bar charts in a glass-card
   - "Close" (×) button clears `selectedInstance`

4. **Performance:** Single-instance SHAP/LIME is fast (~10-50ms). No loading spinner needed.

### Design Decision: Inline vs. Navigate
Navigating to the Explain tab breaks flow. The user sees an outlier in the scatter plot, clicks it, and immediately understands *why* — all in one view. The Explain tab remains for full-dataset SHAP analysis.

### Files Modified
- `src/store/ui-store.ts` — add `selectedInstance` state + action
- `src/viz/metrics-plots.ts` — add `onPointClick` callback parameter to scatter, confusion, residual functions; add click handlers + visual highlight
- `src/components/results/InlineExplanation.tsx` — new component
- `src/components/results/ModelResults.tsx` — pass click callback to viz functions, render InlineExplanation

---

## 5. Instance Browser

### Purpose
A sortable, paginated table of all test instances showing predictions, errors, and confidence. Click any row to select that instance for inline explanation (Section 4).

### Architecture
New component `src/components/results/InstanceBrowser.tsx`, rendered in the Results tab between the metrics summary and the charts.

### Table Columns

| Column | Classification | Regression |
|--------|---------------|------------|
| # | Row index | Row index |
| True | Actual class | Actual value |
| Predicted | Predicted class | Predicted value |
| Status/Error | Correct/Wrong badge | \|actual - predicted\| |
| Confidence | Max probability (via `predictProba`) | — |

### Behaviors

- **Sortable:** Click column headers to sort. Sort by Error descending to find worst predictions; sort by Confidence ascending to find uncertain predictions.
- **Paginated:** 10 rows per page with prev/next controls.
- **Filterable:** Quick filter buttons above the table:
  - Classification: "All" | "Correct" | "Misclassified"
  - Regression: "All" | "High Error" (above mean + 1 std)
- **Clickable rows:** Clicking a row sets `selectedInstance` in ui-store — same state as clicking a chart point (Section 4). The inline explanation appears.
- **Visual link:** Selected row highlighted with violet left border. Corresponding point in the chart above also highlights (via shared `selectedInstance` state).
- **Collapsible:** Defaults to collapsed (header bar: "Instance Browser — {n} test samples"). Click to expand. Keeps Results tab clean.

### Visual Design
- Glass-card container
- Table header: `text-[10px] uppercase tracking-wider text-text-dim` with sort indicators (▲/▼)
- Row hover: `bg-violet-500/5`
- Selected row: `bg-violet-500/8 border-l-3 border-violet-500`
- Status badges: green "Correct" / red "Wrong"
- Confidence: violet mono for high (>0.8), amber for medium (0.5-0.8), red for low (<0.5)
- Pagination: compact pill buttons

### Files Modified
- `src/components/results/InstanceBrowser.tsx` — new component
- `src/components/results/ModelResults.tsx` — render InstanceBrowser between metrics and charts

---

## Verification Plan

### Per-Feature Testing

1. **State Persistence:**
   - Load dataset → refresh page → verify dataset restores with correct target/features/task type
   - Train model → refresh → verify run history restores (but currentResult is null — no live model)
   - Toggle tutorial mode → refresh → verify it persists
   - Click "Clear Saved Data" → refresh → verify clean slate
   - Verify auto-save debounce (rapid changes don't spam IndexedDB)

2. **Early Stopping:**
   - Train SGD/MLP with early stopping enabled → verify training halts before max epochs
   - Verify live training chart shows early stop marker line
   - Verify toast shows early stop message with epoch number
   - Verify early stopping toggle is disabled for Decision Tree, Random Forest, KNN
   - Train with early stopping disabled → verify full epoch run
   - Adjust patience/minDelta → verify behavior changes

3. **Cross-Validation:**
   - Enable 5-fold CV → train → verify 5 sequential training runs
   - Verify progress bar shows "Fold N/5"
   - Verify CV Summary appears in Results tab with per-fold bars
   - Verify mean ± std metrics are correct
   - Verify best fold's result is used as currentResult
   - Enable CV + early stopping together → verify each fold can stop early independently
   - Verify test size slider hides when CV is enabled

4. **Click-to-Explain:**
   - Click scatter point → verify inline SHAP + LIME appears below
   - Click confusion matrix cell → verify explanation for a sample from that cell
   - Click a different point → verify previous highlight clears, new explanation shows
   - Click × button → verify explanation closes and highlight clears
   - Verify feature values in explanation match the test instance

5. **Instance Browser:**
   - Verify table shows correct predictions and true values
   - Sort by confidence → verify order changes
   - Filter "Misclassified" → verify only wrong predictions show
   - Click row → verify same instance highlights in chart + explanation appears
   - Verify pagination (navigate pages, verify count)
   - Verify collapsed by default, expand on click

### Integration Testing
- Full workflow: Load Iris → Enable CV (5-fold) + Early Stopping → Train → View CV Summary → Click misclassified point → View inline explanation
- Refresh page → Verify dataset + run history restored → Retrain to get live model → Verify all features work
- Run `npm run build` — zero TypeScript errors
- Run `npm run lint` — no warnings

### Performance
- Persistence auto-save should not cause UI jank (debounced, async)
- CV training should show smooth fold-by-fold progress
- Click-to-explain SHAP/LIME should compute in <100ms for single instances
- Instance browser should handle 200+ test samples without lag (pagination helps)
