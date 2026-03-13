# ML Visual Debugger

A browser-only interactive machine learning debugger built with React, TypeScript, and D3.js. Train, visualize, and explain ML models entirely in the browser — no server, no Python, no dependencies beyond the browser tab.

Upload a CSV (or generate synthetic data), pick an algorithm, watch training unfold frame-by-frame, then interpret predictions with SHAP, LIME, and counterfactual analysis. Inspired by [TensorFlow Playground](https://playground.tensorflow.org/)'s real-time interactivity, extended to 7 algorithms with full explainability and bias detection.

## Features

- **7 ML algorithms** implemented from scratch in TypeScript — SGD (logistic/linear regression), SVM, decision trees, random forest, gradient boosting, KNN, and multi-layer perceptron
- **13 trainers** covering both classification and regression tasks
- **Animated training playback** — step through snapshots frame-by-frame or auto-play with speed control
- **Interactive neural network playground** — build custom architectures, pick activations, train on synthetic 2D datasets in real time
- **Explainability** — Kernel SHAP, LIME, and counterfactual explanations with interactive visualizations
- **Bias detection** — demographic parity, equalized odds, and per-group metric breakdowns
- **9 tabs** for the full ML workflow: Data Upload, Explore (EDA), Train, Visualization, Playground, Results, Explain, Bias, History
- **Run comparison** — compare up to 10 training runs side-by-side
- **Experiment export/import** — save and reload experiment configurations as JSON
- **Keyboard shortcuts** — number keys for tabs, space for play/pause, arrows for stepping
- **Educational tooltips** — toggle tutorial mode to see concept explanations throughout the UI
- **Zero backend** — everything runs client-side via Web Workers

## Tech Stack

| Layer | Technology |
|---|---|
| UI | React 19 + TypeScript 5.9 |
| State | Zustand 5 |
| Visualization | D3.js v7 + Canvas API |
| ML Engine | Custom TypeScript (no ML libraries) |
| CSV Parsing | Papa Parse |
| Styling | Tailwind CSS 4 |
| Build | Vite 8 |
| Testing | Vitest + React Testing Library |
| RNG | seedrandom (deterministic reproducibility) |

## Getting Started

```bash
# Install dependencies
npm install

# Start dev server with hot reload
npm run dev

# Type-check and build for production
npm run build

# Preview production build
npm run preview

# Lint
npm run lint
```

The dev server starts at `http://localhost:5173`. The production build outputs to `dist/` (~430 KB, ~131 KB gzipped).

## Architecture

### High-Level Overview

```mermaid
graph TB
    subgraph Browser["Browser Tab (Zero Backend)"]
        subgraph UI["React Components (18 files)"]
            Tabs["9-Tab Navigation"]
            Data["Data Upload/Explore"]
            Train["Train Controls"]
            Viz["Training Playback"]
            Play["NN Playground"]
            Results["Model Results"]
            Explain["SHAP / LIME / CF"]
            Bias["Bias Detection"]
            History["Run Comparison"]
        end

        subgraph State["Zustand Stores (4 files)"]
            DS["dataset-store"]
            TS["training-store"]
            PS["playground-store"]
            US["ui-store"]
        end

        subgraph Engine["ML Engine (27 files, pure TS)"]
            Trainers["7 Algorithms\n13 Trainers"]
            DataProc["Data Processing\nParse / Scale / Split"]
            Explainers["Explainability\nSHAP / LIME / CF"]
            FairML["Bias & Fairness\nDP / EO Metrics"]
            MathCore["Math Core\nLinAlg / Stats / RNG"]
        end

        subgraph VizLayer["D3.js Visualization (14 files)"]
            Canvas["Canvas Heatmaps\nDecision Boundaries"]
            SVG["SVG Charts\nLoss / ROC / Confusion"]
            Interactive["Interactive Plots\nBeeswarm / Network"]
        end
    end

    UI --> State
    State --> Engine
    UI --> VizLayer
    Engine --> VizLayer
```

### Data Flow

```mermaid
flowchart LR
    CSV["CSV Upload\nor Synthetic Data"] --> Parse["Papa Parse\nparser.ts"]
    Parse --> Raw["RawDataset\n(columns, rows)"]
    Raw --> Prep["Preprocessor\nscale, split, encode"]
    Prep --> Prepared["PreparedData\n(XTrain, XTest,\nyTrain, yTest)"]
    Prepared --> Trainer["Trainer\n(snapshots + model)"]
    Trainer --> Snapshots["TrainingSnapshot[]\n(params, metrics\nper iteration)"]
    Trainer --> Model["TrainedModel\n(predict, predictProba)"]
    Snapshots --> Playback["Animated\nPlayback"]
    Model --> Metrics["Results\n& Metrics"]
    Model --> SHAP["SHAP\nValues"]
    Model --> LIME["LIME\nWeights"]
    Model --> CF["Counterfactual\nSearch"]
    Model --> BiasDet["Bias\nDetection"]
```

### State Management

```mermaid
stateDiagram-v2
    [*] --> DataUpload: App starts
    DataUpload --> DataExplore: CSV loaded
    DataExplore --> Train: Features selected
    Train --> Visualization: Training complete
    Visualization --> Results: Playback reviewed
    Results --> Explain: Model evaluated
    Results --> Bias: Check fairness
    Results --> History: Compare runs

    state "Zustand Stores" as stores {
        dataset_store: rawDataset, targetColumn,\nselectedFeatures, testSize,\nscaleFeatures, preparedData
        training_store: selectedAlgorithm,\nhyperparams, isTraining,\ncurrentResult, runHistory[10]
        playground_store: datasetType, hiddenLayers,\nactivation, learningRate,\nisPlaying, epoch, loss
        ui_store: activeTab, tutorialMode,\nsidebarOpen
    }
```

## Project Structure

```
src/
├── App.tsx                          # Tab-based routing
├── main.tsx                         # React entry point
├── index.css                        # Tailwind imports
│
├── engine/                          # ML engine — pure TypeScript, no React
│   ├── types.ts                     # Core interfaces (TrainedModel, Snapshot, etc.)
│   ├── math.ts                      # Linear algebra, statistics, seeded RNG
│   ├── trainers/
│   │   ├── base.ts                  # Trainer interface
│   │   ├── registry.ts              # Algorithm discovery & factory
│   │   ├── sgd.ts                   # Logistic & linear regression (SGD)
│   │   ├── svm.ts                   # Linear SVM (hinge loss)
│   │   ├── tree.ts                  # CART decision tree
│   │   ├── forest.ts                # Random forest (bagged trees)
│   │   ├── boosting.ts              # Gradient boosting (sequential trees)
│   │   ├── knn.ts                   # K-nearest neighbors
│   │   └── mlp.ts                   # Multi-layer perceptron (backprop)
│   ├── data/
│   │   ├── parser.ts                # CSV → RawDataset (Papa Parse)
│   │   ├── preprocessor.ts          # StandardScaler, train/test split
│   │   ├── synthetic.ts             # 2D generators (circle, XOR, spiral, etc.)
│   │   └── transforms.ts            # Feature transformations
│   ├── explain/
│   │   ├── shap.ts                  # Kernel SHAP implementation
│   │   ├── lime.ts                  # LIME (perturbation-based)
│   │   └── counterfactual.ts        # Minimal-change counterfactual search
│   ├── bias/
│   │   └── fairness.ts              # Group metrics, DP diff, EO diff
│   └── education/
│       └── glossary.ts              # ML concept definitions (3 difficulty levels)
│
├── viz/                             # D3.js visualizations — no React
│   ├── colors.ts                    # Color palettes and scales
│   ├── boundary.ts                  # Decision boundary heatmap (Canvas)
│   ├── playground-boundary.ts       # Playground-specific boundaries
│   ├── loss-chart.ts                # Training loss curves (SVG)
│   ├── gradient-path.ts             # Gradient descent on loss surface
│   ├── network-diagram.ts           # Neural network architecture (SVG)
│   ├── neuron-grid.ts               # Per-neuron activation heatmaps
│   ├── metrics-plots.ts             # Confusion matrix, ROC, residuals
│   ├── eda-plots.ts                 # Histograms, scatter, correlation
│   ├── shap-plots.ts                # SHAP beeswarm & waterfall
│   ├── lime-plots.ts                # LIME feature contribution bars
│   ├── counterfactual-plots.ts      # Counterfactual comparison viz
│   ├── bias-plots.ts                # Group fairness charts
│   └── comparison.ts                # Multi-run comparison (radar, overlay)
│
├── store/                           # Zustand state management
│   ├── ui-store.ts                  # Tab navigation, tutorial mode
│   ├── dataset-store.ts             # Uploaded data, preprocessing config
│   ├── training-store.ts            # Algorithm, hyperparams, run history
│   └── playground-store.ts          # Playground NN architecture & state
│
├── components/                      # React UI components
│   ├── layout/
│   │   ├── AppShell.tsx             # Header + sidebar + content shell
│   │   └── TabNav.tsx               # Tab navigation bar
│   ├── data/
│   │   ├── DataUpload.tsx           # CSV upload + target column selection
│   │   └── DataExplorer.tsx         # EDA: histograms, scatter, correlation
│   ├── train/
│   │   ├── AlgorithmPicker.tsx      # Algorithm + hyperparameter controls
│   │   ├── TrainControls.tsx        # Train button, progress, execution
│   │   └── PlaygroundMode.tsx       # Interactive NN playground
│   ├── viz/
│   │   └── TrainingPlayback.tsx     # Animated snapshot replay with controls
│   ├── results/
│   │   ├── ModelResults.tsx         # Metrics, confusion matrix, ROC
│   │   └── RunComparison.tsx        # Side-by-side run comparison
│   ├── explain/
│   │   ├── ExplainPanel.tsx         # Router: SHAP / LIME / Counterfactual
│   │   ├── ShapPanel.tsx            # SHAP beeswarm & feature importance
│   │   ├── LimePanel.tsx            # LIME local explanations
│   │   └── CounterfactualPanel.tsx  # "What-if" counterfactual analysis
│   ├── bias/
│   │   └── BiasPanel.tsx            # Fairness metrics dashboard
│   └── shared/
│       ├── ExperimentExport.tsx     # JSON export/import of configs
│       └── Tooltip.tsx              # Educational concept tooltips
│
└── hooks/                           # Custom React hooks
    ├── useD3.ts                     # D3 + React ref integration
    ├── useKeyboardShortcuts.ts      # Global keyboard shortcut handler
    └── usePlayground.ts             # Playground training loop (rAF)
```

## Algorithms

All algorithms are implemented from scratch in TypeScript with no ML library dependencies. Each trainer produces `TrainingSnapshot[]` for animated playback.

### Classification

| Algorithm | Key | Snapshot Strategy |
|---|---|---|
| Logistic Regression | `logistic_regression` | Per-epoch: coefficients, intercept, loss |
| Linear SVM | `linear_svm` | Per-epoch: weights, intercept, margin width |
| Decision Tree | `decision_tree_classifier` | Per-depth-level: tree structure, impurity |
| Random Forest | `random_forest_classifier` | Per-tree-added: ensemble, OOB accuracy |
| Gradient Boosting | `gradient_boosting_classifier` | Per-stage: accumulated ensemble, residuals |
| KNN | `knn_classifier` | Per-K-value: neighbor counts, boundaries |
| MLP | `mlp_classifier` | Per-epoch: layer weights, activations, loss |

### Regression

| Algorithm | Key | Snapshot Strategy |
|---|---|---|
| Linear Regression | `linear_regression` | Per-epoch: coefficients, intercept, MSE |
| Decision Tree | `decision_tree_regressor` | Per-depth-level: tree structure, MSE |
| Random Forest | `random_forest_regressor` | Per-tree-added: ensemble, R² |
| Gradient Boosting | `gradient_boosting_regressor` | Per-stage: accumulated ensemble |
| KNN | `knn_regressor` | Per-K-value: neighbor distances |
| MLP | `mlp_regressor` | Per-epoch: layer weights, loss |

## Explainability

### Kernel SHAP (`engine/explain/shap.ts`)
Generates Shapley values by sampling feature coalitions, building perturbed instances, and fitting a weighted linear model. Works with any `TrainedModel.predict()`.

### LIME (`engine/explain/lime.ts`)
Creates local explanations by perturbing features with Gaussian noise around a target instance, weighting by proximity (exponential kernel), and fitting a local linear model.

### Counterfactual (`engine/explain/counterfactual.ts`)
Finds the minimal single-feature change that alters a model's prediction. Grid-searches each feature across its training-data range, ranking results by normalized change magnitude.

## Bias Detection (`engine/bias/fairness.ts`)

Computes group-level fairness metrics:
- **Demographic Parity Difference** — max gap in positive prediction rates across groups
- **Equalized Odds Difference** — max gap in TPR/FPR across groups
- **Per-group metrics** — accuracy, positive rate, TPR, FPR, sample size
- Supports both direct group columns and quantile-binned continuous features

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `1` - `9` | Switch to tab (Data, Explore, Train, Viz, Playground, Results, Explain, Bias, History) |
| `Space` | Play / Pause training playback or playground |
| `←` / `→` | Step backward / forward through training snapshots |
| `?` | Toggle tutorial mode (educational tooltips) |

## Design Decisions

**Why no ML libraries?** Every algorithm is implemented from scratch (~2,500 lines across 8 trainer files) to enable training snapshot capture at arbitrary granularity. Libraries like TensorFlow.js or scikit-learn WASM don't expose intermediate state needed for frame-by-frame animation.

**Why D3 + Canvas hybrid?** Decision boundary heatmaps render 10K+ pixels per frame — Canvas handles this at 60fps. All other charts (loss curves, ROC, beeswarm) use SVG via D3 for interactivity (hover, tooltips, transitions). D3 handles math (scales, layouts, color interpolation); React handles DOM.

**Why Zustand over Redux/Context?** Four small stores with zero boilerplate. Zustand's `getState()` allows the engine layer to read state without React renders. No provider wrappers needed.

**Why seedrandom?** Deterministic synthetic dataset generation and reproducible train/test splits. Same seed = identical results across runs and browsers.

## Build Output

```
649 modules transformed
dist/index.html                    0.46 kB │ gzip:  0.30 kB
dist/assets/index-[hash].css      30.79 kB │ gzip:  6.25 kB
dist/assets/index-[hash].js      399.16 kB │ gzip: 124.65 kB
Total: ~430 kB (131 kB gzipped)
```

## License

MIT
