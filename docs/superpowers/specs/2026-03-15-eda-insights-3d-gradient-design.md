# EDA Insights + 3D Gradient Descent — Design Spec

> **Note:** All file paths in this spec are relative to `ml-visual-debugger-react/` (the React project root).

## Overview

Two features that deepen the educational value of the ML Visual Debugger:

1. **Automated EDA Insights** — Detect statistical patterns in data and surface them as annotated badges below each chart in the Explore tab, so beginners understand what the data is telling them.
2. **3D Gradient Descent Visualization** — Replace the flat 2D contour heatmap with a 2.5D surface plot that shows the loss landscape as a 3D surface, making the "descending into a valley" metaphor visually clear.

---

## Feature 1: Automated EDA Insights

### Problem

The Explore tab shows raw plots (histograms, box plots, correlation matrix, scatter plots) with no interpretation. A beginner sees a right-skewed histogram but doesn't know what it means or why it matters.

### Solution

A pure-function **Insight Engine** that analyzes column data and returns typed `Insight[]` objects, rendered as **subtle badge pills** below each chart. Clicking a badge expands an inline detail panel with tone-adaptive explanations.

### Architecture

```
DataExplorer.tsx → passes column data → eda-insights.ts (pure functions, no DOM)
                                         → returns Insight[]
                                         → InsightBadges.tsx (renders badges + expand)
```

### Insight Type

```typescript
interface Insight {
  id: string;                              // format: "{detector}-{column}" or "{detector}-{col1}-{col2}"
  type: "info" | "warning" | "success";    // badge color: blue / amber / green
  badge: string;                           // short label: "Right-skewed"
  detail: {
    beginner: string;                      // "Most values cluster low..."
    student: string;                       // "Skewness: 1.8 (positive)"
  };
  severity: number;                        // 1-10, controls ordering
  scope: "column" | "dataset";            // per-feature or cross-feature
  column?: string;                         // which feature (if column-scoped)
}
```

**ID format:** `{detectorName}-{column}` for column-scoped (e.g., `skewness-sepal_length`), `{detectorName}-{col1}-{col2}` for pair-scoped (e.g., `correlation-age-income`), `{detectorName}` for dataset-scoped (e.g., `class-imbalance`).

**Tone mapping:** `tutorialMode === true` → use `detail.beginner`, `tutorialMode === false` → use `detail.student`.

### Insight Detectors (10 total)

**Column-scoped (per numeric column):**

| # | Detector | Trigger | Badge | Type |
|---|----------|---------|-------|------|
| 1 | Skewness | \|skew\| > 1 | "Right-skewed" / "Left-skewed" | info |
| 2 | Outliers | IQR method, count > 0 | "N outliers" | warning |
| 3 | Missing values | any nulls/NaN/empty | "N% missing" | warning |
| 4 | Normality | Shapiro-like heuristic passes | "~Normal" | success |
| 5 | Unique value ratio | uniques/total < 0.05 for numeric | "Low cardinality" | info |
| 6 | Constant/near-zero variance | std ≈ 0 | "Near-constant" | warning |
| 7 | Bimodal distribution | 2+ peaks in histogram | "Bimodal" | info |

**Dataset-scoped (cross-column):**

| # | Detector | Trigger | Badge | Type |
|---|----------|---------|-------|------|
| 8 | Correlation highlights | \|r\| > 0.8 for any pair | "Strong: X ↔ Y (r)" | warning |
| 9 | Class imbalance | target ratio > 3:1 | "Imbalanced (N:1)" | warning |
| 10 | Scale mismatch | max range / min range > 10× | "Scale mismatch" | info |

Target correlation was considered but deferred — the existing correlation matrix already shows this, and adding a dedicated detector would be redundant without a clear interaction model.

### Detection Logic (key algorithms)

- **Skewness:** `skew = (n/((n-1)(n-2))) * Σ((xi - mean)/std)³` — sample-corrected Fisher-Pearson. Use sample std (divide by `n-1`) for consistency with the sample-corrected skewness formula. Implement a local `sampleStd()` rather than using the existing population `std()` from `math.ts`.
- **Outliers:** IQR method: below Q1 - 1.5×IQR or above Q3 + 1.5×IQR
- **Bimodal:** Bin histogram into 20 bins, find peaks (bins strictly higher than both neighbors; first/last bins are not eligible as peaks). Report bimodal if ≥ 2 peaks exist and the lowest valley between any two adjacent peaks drops ≥ 30% of the shorter peak's height.
- **Normality:** Empirical check: |skew| < 0.5 AND |kurtosis - 3| < 1 (rough but no scipy needed)
- **Performance:** For datasets with >10,000 rows, sample down to 10,000 rows (uniform random) before running detectors. This keeps insight computation under ~50ms.

### Badge UI

**Collapsed state (default):** Row of pill-shaped badges below each chart. Color-coded by type using existing design system colors and `lucide-react` icons:
- `info` → blue (reuse existing Badge `blue` variant) with `Info` icon
- `warning` → amber (reuse existing Badge `amber` variant, `--color-warning: #eab308`) with `AlertTriangle` icon
- `success` → green (reuse existing Badge `green` variant, `--color-success: #22c55e`) with `CheckCircle` icon

`InsightBadges.tsx` composes the existing `Badge` component from `src/components/ui/Badge.tsx` rather than reimplementing badge styling. The expand/collapse behavior and detail panel are new, but the badge pills reuse existing variants.

**Expanded state (on click):** Detail panel slides down below the clicked badge. Active badge gets brighter border + font-weight. Other badges dim to 50% opacity.

**Detail panel content:**
- Tone-adaptive text (uses existing `tutorialMode` toggle from UI store)
  - Learn Mode ON → `detail.beginner` (conversational, explains "why this matters")
  - Learn Mode OFF → `detail.student` (concise, shows numbers)
- Technical stats row below the explanation (monospace, always shown)

**Dataset-level badges:** Appear below the correlation matrix, same styling.

### Narrative Engine Integration

The top-severity insight feeds into the existing narrative banner via `explore-rules.ts`. To bridge the gap:

1. **Extend `AppSnapshot`** in `narrative-types.ts` with an optional `topInsight?: { badge: string; detail: string }` field.
2. **`DataExplorer.tsx`** computes insights and writes the top one into the snapshot when building `AppSnapshot` for the narrative engine.
3. **`explore-rules.ts`** adds a new rule (priority 3, below `dataReadyRule` at 5) that reads `snapshot.topInsight` and produces a narrative fragment like "Your data shows: {badge} — {detail}".

This connects insights to the educational story without duplicating UI.

### File Changes

| File | Action | Responsibility |
|------|--------|---------------|
| `src/engine/data/eda-insights.ts` | NEW | Pure insight detection functions (10 detectors) |
| `src/engine/data/eda-insights.test.ts` | NEW | Unit tests for all detectors |
| `src/components/data/InsightBadges.tsx` | NEW | Badge + expand UI (composes existing Badge component) |
| `src/components/data/DataExplorer.tsx` | MODIFY | Call engine, render badges below each chart |
| `src/engine/education/narrative-types.ts` | MODIFY | Add `topInsight` to `AppSnapshot` |
| `src/engine/education/rules/explore-rules.ts` | MODIFY | Add insight-based narrative rule (priority 3) |

---

## Feature 2: 3D Gradient Descent Visualization

### Problem

The current gradient descent path visualization is a 2D contour heatmap (top-down view). This makes it hard to see the "valley" in the loss landscape — a key metaphor for understanding optimization.

### Solution

A **Canvas 2.5D surface plot** with manual perspective projection. The loss surface is rendered as colored polygons viewed from a fixed camera angle, with the gradient descent path drawn on the surface.

### Technical Approach

**Rendering pipeline:**

1. **Compute loss surface grid** — reuse existing `computeRegressionLossSurface()` / `computeClassificationLossSurface()`
2. **Project 3D → 2D** — perspective projection: `(x, y, z) → (screenX, screenY)`
3. **Sort polygons back-to-front** — painter's algorithm for correct occlusion
4. **Draw filled quads on canvas** — color from loss value using existing Inferno colorscale
5. **Draw wireframe edges** — subtle grid lines for depth perception
6. **Draw gradient path on surface** — project path points, draw dots + dashed line
7. **Draw axis labels** — w₁, w₂, Loss via SVG overlay (same Canvas+SVG overlay pattern used in existing `gradient-path.ts`)

### Camera

- **Fixed perspective:** 30° elevation, 45° azimuth (classic textbook angle)
- No interactivity (no rotation/zoom) — keeps it simple and lightweight
- Camera parameters are constants, not user-adjustable

### Path Rendering

- Static final path only (no step-by-step animation)
- White dots at each step, dashed connecting line
- Current position highlighted with violet glow (matches existing style)
- Path points are projected through the same 3D→2D transform as the surface

### Grid Resolution

Reuses the same resolution as the existing 2D heatmap computation. No separate resolution parameter needed.

### Dependencies

None — pure Canvas 2D API + math. No THREE.js, Plotly, or other 3D library.

### File Changes

| File | Action | Responsibility |
|------|--------|---------------|
| `src/viz/gradient-3d.ts` | NEW | 3D projection math + surface rendering |
| `src/viz/gradient-path.ts` | MODIFY | Replace 2D contour heatmap with 3D surface (3D fully replaces 2D, no toggle) |

---

## Design Decisions & Trade-offs

### EDA Insights

| Decision | Chosen | Alternative | Why |
|----------|--------|-------------|-----|
| Display format | Badge pills + click-expand | Always-visible panel / Pure hover | Keeps UI clean while remaining discoverable |
| Engine location | Pure functions in `engine/data/` | Inside React components | Testable, reusable, no DOM dependency |
| Tone adaptation | Reuse existing `tutorialMode` | New toggle | Consistent UX, no new state |
| Detector count | 10 | 7 basic only | Added 3 high-value detectors (bimodal, constant, unique ratio) |

### 3D Gradient Descent

| Decision | Chosen | Alternative | Why |
|----------|--------|-------------|-----|
| Rendering | Canvas 2.5D | CSS 3D / SVG iso / THREE.js | Zero deps, sufficient quality, lightweight |
| Camera | Fixed 30°/45° | User-controllable | Simple, classic angle, no interaction complexity |
| Path | Static final | Animated step-by-step | Simpler first version, animation can be added later |

---

## Non-Goals

- No drag-to-rotate on the 3D surface (can be added later)
- No animated gradient descent path (can be added later)
- No ML-powered insight generation (rule-based only)
- No target-correlation detector (correlation matrix already shows this)
- No export/share for insights
