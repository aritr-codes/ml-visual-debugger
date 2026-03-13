# UX Improvements Phase 1: "Make It Alive"

## Context

The ML Visual Debugger has a polished dark-theme UI after a recent visual redesign, but the UX remains static — charts have no hover interactions, there's no feedback beyond button text changes, and users must upload a CSV before seeing anything. Phase 1 addresses the highest-impact UX gaps: interactivity, feedback, and onboarding.

**This is Phase 1 of 3:**
- **Phase 1** (this spec): Interactivity + Feedback + Onboarding
- Phase 2: Persistence + Training Controls + Interactive Explainability
- Phase 3: Navigation + Polish (command palette, breadcrumbs, shortcuts)

---

## 1. Toast Notification System

### Purpose
Confirm user actions and surface important events without blocking the UI.

### Architecture
- **State:** Add `toasts` array + `addToast()` + `removeToast()` to `src/store/ui-store.ts`
- **Component:** New `src/components/ui/Toast.tsx` — renders toast stack
- **Position:** Fixed bottom-right corner, stacked vertically
- **Max visible:** 3 (oldest auto-dismissed when exceeded)

### Toast Shape
```typescript
interface Toast {
  id: string;
  type: "success" | "error" | "info" | "warning";
  message: string;
  duration?: number; // default 4000ms
}
```

### Visual Design
- Glass-card: `bg-void-800/95 backdrop-blur-sm border border-white/10 rounded-lg shadow-xl`
- Left border: 3px, color matches type (violet=success, red=error, amber=warning, blue=info)
- Icon per type: CheckCircle, XCircle, AlertTriangle, Info (Lucide)
- Dismiss button: X icon, top-right
- Animation: slide-in from right (200ms), fade-out on dismiss (150ms)

### Trigger Points
| Event | Type | Message |
|-------|------|---------|
| CSV uploaded | success | "Loaded {filename} — {rows} rows × {cols} features" |
| Sample dataset loaded | success | "Loaded {name} dataset — {rows} rows × {cols} features" |
| Training complete | success | "Model trained in {time} — {primaryMetric}: {value}" |
| Training error | error | Error message from trainer |
| Config exported | info | "Experiment config exported" |
| Config imported | success | "Config loaded: {algorithm}" |
| Invalid file upload | error | "Please upload a .csv file" |
| Invalid config import | error | "Invalid experiment config file" |
| SHAP computed | success | "SHAP values computed for {n} samples" |
| LIME computed | success | "LIME explanation computed — Fidelity: {r2}" |
| Counterfactual found | success | "Counterfactual found — {n} feature changes" |
| Counterfactual not found | warning | "No single-feature counterfactual found" |
| Bias analyzed | success | "Bias analysis complete for {feature}" |

### Files Modified
- `src/store/ui-store.ts` — add toast state + actions
- `src/components/ui/Toast.tsx` — new component
- `src/components/layout/AppShell.tsx` — render Toast container
- `src/components/data/DataUpload.tsx` — add toast on upload
- `src/components/train/TrainControls.tsx` — add toast on train complete/error
- `src/components/explain/ShapPanel.tsx` — add toast on compute
- `src/components/explain/LimePanel.tsx` — add toast on compute
- `src/components/explain/CounterfactualPanel.tsx` — add toast on compute
- `src/components/bias/BiasPanel.tsx` — add toast on analyze

---

## 2. Built-in Sample Datasets

### Purpose
Let users start exploring immediately without needing a CSV file. Reduces friction for new users and enables quick demos.

### Architecture
- **New file:** `src/engine/data/sample-datasets.ts` — contains 4 embedded datasets
- **Data format:** Inline typed arrays producing `RawDataset` shape (same as `parseCSV` output)
- **Bundle impact:** ~20KB total (compressed CSV data as JS arrays)

### Datasets
| Name | Rows × Cols | Task | Description |
|------|-------------|------|-------------|
| Iris | 150 × 4 | Classification (3 classes) | Classic ML dataset, all numeric features |
| Wine Quality | 178 × 13 | Classification (3 classes) | More features, good for feature selection |
| California Housing | 500 × 8 | Regression | Real-world housing prices (subsampled) |
| Titanic | 891 × 7 | Classification (2 classes) | Preprocessed, good for bias analysis |

### Each Dataset Object
```typescript
interface SampleDataset {
  id: string;
  name: string;
  description: string;
  rows: number;
  columns: number;
  taskType: "classification" | "regression";
  suggestedTarget: string;
  icon: LucideIcon; // Flower2, Wine, Home, Ship
  load(): RawDataset;
}
```

### UX Flow
- **Location:** Data Upload tab, "Quick Start" section above the drag-drop zone
- **Layout:** 4 cards in a responsive grid (2×2 on desktop, stacked on mobile)
- **Card content:** Icon + name + description + row/col count + task badge
- **Card styling:** `glass-card` with hover glow, clickable
- **On click:**
  1. Call `dataset.load()` to get `RawDataset`
  2. Set `rawDataset` + `fileName` in dataset store (via `setRawDataset`, which resets `targetColumn` to null)
  3. Then call `setTargetColumn(suggestedTarget)` — must be after step 2 since `setRawDataset` resets it
  4. Then call `setTaskType(taskType)` — must be after step 3
  5. Fire toast: "Loaded {name} dataset — {rows} rows × {cols} features"
  - **Note:** Steps 2-4 must execute in order due to cascading resets in `dataset-store.ts`. Consider adding a dedicated `loadSampleDataset(dataset)` action that does all three atomically to avoid intermediate renders.
- **Separator:** Visual divider between Quick Start and upload zone ("or upload your own")

### Files Modified
- `src/engine/data/sample-datasets.ts` — new file with 4 datasets
- `src/components/data/DataUpload.tsx` — add Quick Start section

---

## 3. Pipeline Progress Indicator

### Purpose
Show users where they are in the ML workflow and what steps they've completed.

### Architecture
- **New component:** `src/components/layout/PipelineProgress.tsx`
- **Placement:** AppShell header bar, between tab title and shortcuts hint
- **State derivation:** All from existing stores, no new state needed

### Steps
| Step | Label | Completed When | Tab Mapping |
|------|-------|---------------|-------------|
| 1 | Data | `rawDataset !== null` | data, explore |
| 2 | Train | `currentResult !== null` | train, viz, playground |
| 3 | Evaluate | `currentResult !== null` | results |
| 4 | Explain | `currentResult !== null` (model available for explanation) | explain, bias, history |

### Visual Design
- Compact horizontal stepper: 4 circles (8px) connected by lines (2px)
- Circle states:
  - **Dim:** `bg-void-700 border-void-600` — not yet reached
  - **Active:** `bg-violet-500 border-violet-400 ring-2 ring-violet-500/30` — current step
  - **Completed:** `bg-success` with Check icon (6px) — done
- Connecting lines: `bg-void-700` (incomplete), `bg-success` (completed between two completed steps)
- Labels: `text-[10px]` below each circle, hidden on xs screens
- Clickable: each step navigates to the first tab in its group
- Responsive: hidden on mobile (< sm breakpoint)

### Files Modified
- `src/components/layout/PipelineProgress.tsx` — new component
- `src/components/layout/AppShell.tsx` — render PipelineProgress in header

---

## 4. Tab Status Badges

### Purpose
Glanceable indicators on sidebar icons showing which tabs have content or need attention.

### Architecture
- **Modify:** `src/components/layout/Sidebar.tsx` — add conditional badge rendering
- **State derivation:** All from existing stores

### Badge Rules
| Tab | Condition | Badge |
|-----|-----------|-------|
| Data (Upload) | `rawDataset !== null` | Green dot |
| Explore | `rawDataset !== null` | Green dot |
| Train | `isTraining === true` | Amber pulsing dot |
| Train | `currentResult !== null && !isTraining` | Green dot |
| Viz | `currentResult !== null` | Green dot |
| Playground | (no badge) | Always available, no state dependency |
| Results | `currentResult !== null` | Green dot |
| Explain | `currentResult !== null` | Green dot |
| Bias | `currentResult !== null` | Green dot |
| History | `runHistory.length > 0` | Count pill (e.g., "3") |

### Visual Design
- **Dot:** 6px circle, `absolute -top-0.5 -right-0.5`
- **Colors:** `bg-success` (green), `bg-warning animate-pulse` (amber)
- **Count pill:** `min-w-[14px] h-[14px] rounded-full bg-violet-500 text-[8px] text-white font-bold flex items-center justify-center`
- **Z-index:** Above the icon but below sidebar tooltips

### Files Modified
- `src/components/layout/Sidebar.tsx` — add badge logic to nav items

---

## 5. D3 Chart Tooltip System

### Purpose
Add hover-to-inspect interactivity to all 13 D3 visualization files. Currently zero charts have hover tooltips.

### Architecture
- **New utility:** `src/viz/chart-tooltip.ts` — shared tooltip creation and lifecycle
- **Pattern:** Single reusable DOM element, repositioned per hover
- **Integration:** Each viz function adds D3 `.on("mouseenter/mousemove/mouseleave")` handlers

### Shared Tooltip Utility
```typescript
// src/viz/chart-tooltip.ts
export interface ChartTooltip {
  show(x: number, y: number, html: string): void;
  hide(): void;
  destroy(): void;
}

export function createChartTooltip(container: HTMLElement): ChartTooltip;
```

### Tooltip Styling
- `position: absolute; pointer-events: none;`
- `bg-void-800/95 backdrop-blur-sm border border-white/10 rounded-lg shadow-xl`
- `padding: 8px 12px; font-size: 12px; font-family: Inter;`
- `max-width: 280px;`
- Transition: `opacity 150ms ease, transform 150ms ease`
- Smart positioning: flips vertically/horizontally when near container edges
- Values in `font-mono text-violet-400`, labels in `text-text-secondary`

### Per-Chart Tooltip Content

**Decision Boundaries & Network (4 charts):**

| File | Element | Tooltip |
|------|---------|---------|
| `boundary.ts` | Data points | "Point ({x}, {y}) — True: {class}, Predicted: {predClass}" |
| `playground-boundary.ts` | Data points | "({x}, {y}) — Class: {class}" |
| `neuron-grid.ts` | Neuron canvases | "{layerName} Neuron {n}" (on canvas hover, not individual pixels) |
| `network-diagram.ts` | Nodes | "Layer {l}, Neuron {n} — Bias: {bias}" |
| `network-diagram.ts` | Edges | "Weight: {w}" |

Note: `neuron-grid.ts` uses Canvas (not SVG), so tooltips attach to the canvas element itself, not individual pixels. `boundary.ts` uses Canvas for the heatmap but SVG circles for data points — tooltips attach to the SVG circles.

**Training & Metrics (4 charts):**

| File | Element | Tooltip |
|------|---------|---------|
| `loss-chart.ts` | Line overlay circles | "Epoch {n} — {metric}: {value}" for each metric at that x |
| `loss-chart.ts` (coef) | Line overlay circles | "Epoch {n} — {featureName}: {coefValue}" |
| `gradient-path.ts` | Path dots | "Step {n} — Loss: {value}" |
| `metrics-plots.ts` (confusion) | Cells | "True: {actual}, Pred: {predicted} — Count: {n}" |
| `metrics-plots.ts` (ROC) | Line overlay | "Threshold: {t} — TPR: {tpr}, FPR: {fpr}" |
| `metrics-plots.ts` (scatter) | Points | "Actual: {y}, Predicted: {ŷ} — Error: {|y-ŷ|}" |
| `metrics-plots.ts` (residual) | Points | "Predicted: {ŷ} — Residual: {r}" |
| `metrics-plots.ts` (hist) | Bars | "Range: [{lo}, {hi}) — Count: {n}" |

**EDA (4 charts):**

| File | Element | Tooltip |
|------|---------|---------|
| `eda-plots.ts` (histogram) | Bars | "Range: [{lo}, {hi}) — Count: {n} ({pct}%)" |
| `eda-plots.ts` (scatter) | Points | "{xName}: {xVal}, {yName}: {yVal}" + class if classification |
| `eda-plots.ts` (correlation) | Cells | "{col1} × {col2} — r = {corr}" |
| `eda-plots.ts` (boxplot) | Components | "Min: {min}, Q1: {q1}, Median: {med}, Q3: {q3}, Max: {max}" |

**Explainability (5 charts):**

| File | Element | Tooltip |
|------|---------|---------|
| `shap-plots.ts` (beeswarm) | Points | "{feature} — SHAP: {val}, Feature value: {fVal}" |
| `shap-plots.ts` (bar) | Bars | "{feature} — Mean |SHAP|: {val}" |
| `shap-plots.ts` (force) | Bars | "{feature}: {contribution} (pushes toward {direction})" |
| `shap-plots.ts` (dependence) | Points | "{feature}: {fVal} — SHAP: {shapVal}" |
| `lime-plots.ts` | Bars | "{feature}: {weight} (pushes toward {direction})" |
| `counterfactual-plots.ts` (comparison) | Bars | "{feature} — Original: {orig}, CF: {cf}" |
| `counterfactual-plots.ts` (changes) | Bars | "{feature}: {orig} → {cf} (Δ = {delta})" |

**Bias & Comparison (3 charts):**

| File | Element | Tooltip |
|------|---------|---------|
| `bias-plots.ts` | Bars | "{group} — {metric}: {value}" |
| `comparison.ts` (radar) | Vertices | "{runName} — {metric}: {value}" |
| `comparison.ts` (loss overlay) | Line overlay | "{runName} — Epoch {n}: {loss}" |

### Educational Tooltips (Learn Mode)
When `tutorialMode === true` (accessible via `useUIStore`), tooltips append a brief educational note:
- SHAP beeswarm: "+ Each dot = one prediction. Color = feature value (blue=low, red=high)"
- Confusion matrix: "+ Diagonal = correct predictions. Off-diagonal = errors"
- ROC curve: "+ Closer to top-left = better model. Diagonal = random guessing"

This requires importing `useUIStore` state — pass `tutorialMode` as a parameter to viz functions that support it.

### Implementation Pattern
```typescript
// In each viz function:
import { createChartTooltip } from "./chart-tooltip.ts";

export function renderSomeChart(container: HTMLElement, ...) {
  const tooltip = createChartTooltip(container);

  // After drawing elements:
  g.selectAll(".data-point")
    .on("mouseenter", (event, d) => {
      tooltip.show(event.offsetX, event.offsetY, `
        <div class="font-mono text-violet-400">${d.value}</div>
        <div class="text-text-muted text-[11px]">${d.label}</div>
      `);
    })
    .on("mousemove", (event) => {
      tooltip.show(event.offsetX, event.offsetY); // reposition
    })
    .on("mouseleave", () => tooltip.hide());
}
```

For line charts (no individual hover targets), add invisible overlay circles at each data point for precise hover detection.

### Files Modified
- `src/viz/chart-tooltip.ts` — new shared utility
- All 13 viz files in `src/viz/` — add tooltip handlers:
  - `loss-chart.ts`, `gradient-path.ts`, `metrics-plots.ts`, `eda-plots.ts`
  - `boundary.ts`, `playground-boundary.ts`, `neuron-grid.ts`, `network-diagram.ts`
  - `shap-plots.ts`, `lime-plots.ts`, `counterfactual-plots.ts`
  - `bias-plots.ts`, `comparison.ts`

---

## 6. Live Training Chart

### Purpose
Show loss curve evolving in real-time during training, replacing the static progress-bar-only experience.

### Architecture
- **New component:** `src/components/train/LiveTrainingChart.tsx`
- **Placement:** Below the progress bar in TrainControls, visible only during training
- **Reuses:** `renderLossChart()` from `src/viz/loss-chart.ts`
- **Throttling:** Re-renders every 5 snapshots to avoid excessive D3 work

### Data Flow
1. Training already produces snapshots via `onProgress` callback
2. LiveTrainingChart maintains a `useRef<TrainingSnapshot[]>()` accumulator
3. Each `onProgress` call appends to the ref + increments a render counter
4. When counter % 5 === 0, trigger a re-render via `useState` toggle
5. `renderLossChart(container, accumulatedSnapshots)` draws the current state

### Visual Design
- Container: `glass-card` with `min-h-[200px]`, appears with fade-in (200ms)
- Chart: Same styling as the Visualization tab's loss chart
- Title: "Training Progress" (replaces "Training Metrics" title in the shared function)
- On training complete: chart persists for 2s, then fades out as tab switches

### Modifications to Training Pipeline
- The `ProgressCallback` type in `src/engine/types.ts` already accepts `(current: number, total: number, snapshot?: TrainingSnapshot)`, and trainers (e.g., `sgd.ts`) already pass the snapshot as the third argument
- `src/components/train/TrainControls.tsx` currently destructures only `(current, total)` and ignores the snapshot — update it to capture the third argument and forward to LiveTrainingChart
- No changes to trainer internals needed — just consume the already-provided snapshot

### Files Modified
- `src/components/train/LiveTrainingChart.tsx` — new component
- `src/components/train/TrainControls.tsx` — render LiveTrainingChart during training, consume snapshot from onProgress callback

---

## 7. Animated Tab Transitions

### Purpose
Smooth visual transitions when switching between tabs instead of jarring instant swaps.

### Architecture
- **Modify:** `src/App.tsx` — wrap tab content in a transition container
- **Technique:** CSS transitions with React key-based re-mounting
- **No library needed:** Pure CSS + React keys

### Implementation
```tsx
// In App.tsx renderTab():
const tabIndex = TAB_ORDER.indexOf(activeTab);
const prevIndex = useRef(tabIndex);
const direction = tabIndex > prevIndex.current ? 1 : -1;
prevIndex.current = tabIndex;

return (
  <div
    key={activeTab}
    className="animate-tab-enter"
    style={{ "--slide-dir": direction } as React.CSSProperties}
  >
    {tabContent}
  </div>
);
```

### CSS (added to `src/index.css`)
```css
@keyframes tab-enter {
  from {
    opacity: 0;
    transform: translateY(calc(var(--slide-dir, 1) * 8px));
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.animate-tab-enter {
  animation: tab-enter 150ms ease-out;
}
```

### Design Decisions
- **Vertical slide (not horizontal):** Tabs are in a vertical sidebar, so content sliding up/down feels more natural than left/right
- **8px offset:** Subtle enough to feel smooth without being distracting
- **150ms duration:** Fast enough to not feel sluggish, slow enough to be perceived
- **No exit animation:** Only entrance. Exit would require keeping old content in DOM, adding complexity for minimal benefit.

### Files Modified
- `src/App.tsx` — add transition wrapper with direction tracking
- `src/index.css` — add `tab-enter` keyframes

---

## Verification Plan

### Per-Feature Testing
1. **Toasts:** Trigger each event (upload CSV, train, export, compute SHAP/LIME/CF, analyze bias). Verify toast appears, auto-dismisses after 4s, X button works. Verify max 3 visible.
2. **Sample Datasets:** Click each of the 4 dataset cards. Verify data loads, target auto-selects, task type sets correctly, toast fires. Verify all downstream features work (explore, train, results).
3. **Pipeline Progress:** Load data → verify "Data" step completes. Train → verify "Train" + "Evaluate" complete. Visit explain → verify "Explain" activates. Click steps to navigate.
4. **Tab Badges:** Verify dots appear/disappear correctly as state changes. Verify amber pulse during training. Verify history count updates.
5. **Chart Tooltips:** Hover over elements in every chart type. Verify tooltip shows correct values, positions correctly, doesn't overflow container edges. Enable Learn Mode and verify educational notes appear.
6. **Live Training Chart:** Start training. Verify chart appears below progress bar and updates incrementally. Verify it persists briefly after completion.
7. **Tab Transitions:** Switch between all tabs. Verify smooth fade + slide. Verify direction matches tab order.

### Integration Testing
- Full workflow: Load Iris → Train Logistic Regression → View Results → Compute SHAP → Analyze Bias
- Verify all toasts fire at correct moments
- Verify pipeline progress updates correctly
- Verify tab badges reflect state throughout
- Run `npm run build` — zero TypeScript errors
- Run `npm run lint` — no warnings

### Performance
- Chart tooltips should not cause perceptible lag on hover
- Live training chart should not slow down training
- Tab transitions should feel smooth at 60fps
