# UI/UX Redesign: Void + Violet Dark Theme

## Context

The ML Visual Debugger currently has a functional but dated light-theme UI: `#183D4E` primary on `#f7f7f7` backgrounds, horizontal tab bar, basic Tailwind utility classes (`bg-white rounded-lg shadow`), emoji icons, raw HTML form controls, and no transitions or animations. The goal is a full redesign to give it a modern, minimalist, professional developer-tool aesthetic — dark mode, glassy cards, gradient accents, icon-driven navigation.

## Design Decisions

| Decision | Choice |
|---|---|
| **Palette** | Void + Violet — true black zinc backgrounds, violet/indigo accents |
| **Layout** | Icon Sidebar — compact 56px vertical icon rail (VS Code/Linear style) |
| **Component Style** | Glassy & Gradient — backdrop-blur cards, gradient primary buttons, soft glow borders |
| **Icons** | Lucide React — geometric, tree-shakeable, modern |
| **Typography** | Inter (body) + JetBrains Mono (metrics/code) |

## Color System

### Backgrounds (Void/Zinc)
| Token | Hex | Usage |
|---|---|---|
| `void-950` | `#09090b` | Page background |
| `void-900` | `#18181b` | Surface (sidebar, card fill) |
| `void-800` | `#27272a` | Raised surface, input backgrounds |
| `void-700` | `#3f3f46` | Borders, dividers |
| `void-600` | `#52525b` | Dim text, section labels |

### Accents (Violet)
| Token | Hex | Usage |
|---|---|---|
| `violet-400` | `#a78bfa` | Primary accent, active states, metric values |
| `violet-500` | `#818cf8` | Gradient endpoint, focus rings |
| `violet-600` | `#7c3aed` | Gradient start, primary button, checked states |
| `violet-700` | `#6d28d9` | Deep accent (hover on primary) |

### Text (Zinc)
| Token | Hex | Contrast on void-900 | Usage |
|---|---|---|---|
| `text-primary` | `#fafafa` | 15.4:1 | Headings, primary content |
| `text-secondary` | `#a1a1aa` | 5.3:1 (AA) | Body text, labels |
| `text-muted` | `#71717a` | 3.3:1 (AA large) | Hints, placeholders |
| `text-dim` | `#52525b` | 2.1:1 | Decorative only: section labels, uppercase headers (never for meaningful content) |

### Status
| Color | Hex | Usage |
|---|---|---|
| Success | `#22c55e` | Training complete, safe bias |
| Warning | `#eab308` | Caution, bias warnings |
| Error | `#ef4444` | Errors, stop button, high bias |

### Data Visualization Classes
| Index | Hex | Notes |
|---|---|---|
| Class 0 | `#a78bfa` | Violet (matches brand) |
| Class 1 | `#f59322` | Orange (kept from heatmap) |
| Class 2 | `#22d3ee` | Cyan |
| Class 3 | `#f472b6` | Pink |
| Class 4 | `#34d399` | Emerald |

### D3 Dark-Mode Tokens
| Token | Hex | Replaces |
|---|---|---|
| `axisText` | `#a1a1aa` | `#333`, `#555`, `#666` |
| `axisTick` | `#52525b` | `#ccc`, `#ddd` |
| `gridLine` | `#27272a` | `#e0e0e0` |
| `labelText` | `#71717a` | `#888`, `#999` |
| `surface` | `#18181b` | `#eee`, `#f0f0f0`, `#fff` |

## Layout

### Structure
```
┌──────────────────────────────────────────────────┐
│ ┌────┐ ┌──────────────────────────────────────┐  │
│ │    │ │ Top Bar (48px)                       │  │
│ │ S  │ │ Page Title / Badge / Learn / Export  │  │
│ │ I  │ ├──────────────────────────────────────┤  │
│ │ D  │ │                                      │  │
│ │ E  │ │  Content Area (scrollable)           │  │
│ │ B  │ │                                      │  │
│ │ A  │ │  Glass cards, forms, D3 charts       │  │
│ │ R  │ │                                      │  │
│ │    │ │                                      │  │
│ │56px│ │                                      │  │
│ └────┘ └──────────────────────────────────────┘  │
└──────────────────────────────────────────────────┘
```

### Sidebar Icon Map
| Tab | Lucide Icon | Tooltip |
|---|---|---|
| data | `Upload` | Data Upload |
| explore | `BarChart3` | Explore |
| train | `Cpu` | Train |
| viz | `Play` | Visualization |
| playground | `BrainCircuit` | Playground |
| results | `Trophy` | Results |
| explain | `Lightbulb` | Explain |
| bias | `Scale` | Bias |
| history | `History` | History |

**Bottom section:** `GraduationCap` (Learn Mode toggle), `Download`/`Upload` (Export/Import)

### Sidebar Styling
- Width: `w-14` (56px)
- Background: `void-900`
- Border-right: `void-800`
- Icon buttons: 36x36px, `rounded-lg`
- Default: `void-800` on hover, `text-muted` color
- Active: `violet-400/10` background, `violet-400` color, 3px left border accent
- Logo: 32x32px gradient square (`violet-400` → `violet-600`), "ML" text

### Mobile (< md breakpoint)
- Sidebar hidden, replaced by thin top bar with hamburger
- Slide-over drawer on hamburger click (fixed, z-50, backdrop blur)

## Component Library

### New files to create in `src/components/ui/`

**1. Card.tsx** — Glass card wrapper
- Base: `backdrop-blur-sm bg-white/[0.03] border border-white/[0.06] rounded-xl p-5`
- Hover: `border-violet-500/15 shadow-[0_0_20px_rgba(167,139,250,0.05)]`
- `glow` prop: persistent violet glow shadow

**2. Button.tsx** — Variant-based button
- `primary`: `bg-gradient-to-r from-violet-600 to-violet-400 text-white`, hover glow
- `secondary`: `bg-void-700 border border-void-600 text-text-secondary`, hover lighten
- `ghost`: transparent, `text-text-muted hover:text-text-primary hover:bg-void-800`
- `danger`: `bg-red-500/10 text-red-400 border-red-500/20`
- All: `transition-all duration-200`, support `icon` prop (Lucide component), `size` prop

**3. Select.tsx** — Custom styled select
- `bg-void-800 border-void-700 text-text-primary rounded-lg`
- Custom chevron (Lucide `ChevronDown`)
- Focus: `ring-2 ring-violet-500/50`

**4. Slider.tsx** — Custom range input
- Track: `bg-void-700`, 4px height
- Filled portion: violet gradient
- Thumb: 16px circle, `bg-violet-500 border-2 border-void-950`, glow shadow
- CSS in index.css for `::-webkit-slider-thumb` / `::-moz-range-thumb`

**5. Checkbox.tsx** — Custom checkbox
- Unchecked: `bg-void-800 border-void-700 rounded`
- Checked: `bg-violet-600 border-violet-600` with Check icon
- Animated transition

**6. Badge.tsx** — Tag/pill component
- Default: `bg-violet-500/10 text-violet-400`
- Variants for different algorithm/task colors

**7. EmptyState.tsx** — Centered placeholder
- Lucide icon (muted) + message text + optional CTA button

**8. Skeleton.tsx** — Loading skeleton
- `bg-void-700 animate-pulse rounded` bars

**9. ProgressBar.tsx** — Training progress
- Track: `bg-void-700 rounded-full`
- Fill: gradient `violet-600` → `violet-400` with CSS shimmer animation

**10. Tooltip.tsx** (redesign existing)
- Popover: `bg-void-800 border-void-700 shadow-xl`
- Level tabs: violet active state

## Component Migration

Each existing component gets updated to use the new UI library and dark theme. Order by dependency:

### Phase order:
1. **AppShell.tsx** + **TabNav.tsx** → Sidebar rewrite (highest visual impact)
2. **DataUpload.tsx** — heaviest component, serves as migration template
3. **TrainControls.tsx** + **AlgorithmPicker.tsx** — forms, sliders, checkboxes
4. **TrainingPlayback.tsx** — controls, metrics display
5. **PlaygroundMode.tsx** — playground controls, dataset selector
6. **ModelResults.tsx** — metric cards, chart containers
7. **ExplainPanel.tsx** + sub-panels — segmented control, compute buttons
8. **BiasPanel.tsx** — status colors, warning indicators
9. **RunComparison.tsx** — data table, checkboxes, badges
10. **ExperimentExport.tsx** — icon buttons in sidebar
11. **Tooltip.tsx** — dark popover styling

### Per-component changes:
- Replace `bg-white` → glass card or `bg-void-900`
- Replace `shadow` → glass border or elevation shadow
- Replace `border-gray-*` → `border-void-700`
- Replace `text-gray-*` → `text-text-*` tokens
- Replace `bg-[#183D4E]` → gradient or `bg-violet-600`
- Replace emoji → Lucide icons
- Replace `<select>` → `<Select>`
- Replace `<input type="range">` → `<Slider>`
- Replace `<input type="checkbox">` → `<Checkbox>`
- Add `transition-all duration-200` to interactive elements
- Add hover states to cards and buttons

## D3 Visualization Updates

### colors.ts rewrite
Update the centralized color palette for dark backgrounds:
- `heatmapNeutral`: `#e8eaeb` → `#3f3f46`
- `primary`: `#183D4E` → `#a78bfa`
- `background`: `#f7f7f7` → `#09090b`
- `border`: `#ddd` → `#3f3f46`
- `trainLoss`: `#777` → `#a1a1aa`
- `testLoss`: `#000` → `#fafafa`
- `classColors`: violet-first palette
- Add `axisText`, `axisTick`, `gridLine`, `labelText`, `surface` tokens

### Per-file changes (14 files in src/viz/)
All hardcoded color strings replaced with COLORS constants:
- `"#333"`, `"#555"`, `"#666"` → `COLORS.axisText`
- `"#888"`, `"#999"` → `COLORS.labelText`
- `"#ccc"`, `"#ddd"`, `"#e0e0e0"` → `COLORS.gridLine`
- `"#eee"`, `"#f0f0f0"` → `COLORS.surface`
- `"#fff"` strokes → `COLORS.background`
- Confusion matrix text color logic (invert for dark cells)
- Network diagram node fills → `void-800`/`void-700`
- Data point strokes → `void-950` for contrast on dark

## Micro-interactions

- **All buttons**: `transition-all duration-200`
- **Primary buttons**: hover adds expanding glow shadow + `translateY(-1px)`
- **Cards**: hover increases border opacity, adds faint violet glow
- **Sidebar icons**: `transition-colors duration-150`, smooth bg change on hover
- **Form inputs**: `transition-[border-color,box-shadow] duration-200` on focus
- **Progress bar**: CSS `@keyframes shimmer` with moving gradient highlight
- **Loading states**: Lucide `Loader2` with `animate-spin` replacing text "Analyzing..."

## Dependencies

### New npm packages:
- `lucide-react` — icon library
- `@fontsource/inter` — Inter font (self-hosted)
- `@fontsource/jetbrains-mono` — JetBrains Mono font (self-hosted)

### Tailwind configuration:
- No separate `tailwind.config.ts` needed — Tailwind CSS 4 uses `@theme` directive in `index.css` to define custom tokens. All `void-*`, `violet-*`, `text-*` colors will be available as Tailwind classes (e.g., `bg-void-900`, `text-violet-400`).

### Store changes:
- `ui-store.ts`: `sidebarCollapsed` boolean + `toggleSidebar()` action (repurpose existing)

## Accessibility

| Combination | Ratio | WCAG |
|---|---|---|
| `#a1a1aa` on `#18181b` | 5.3:1 | AA |
| `#a78bfa` on `#18181b` | 5.5:1 | AA |
| `#fafafa` on `#18181b` | 15.4:1 | AAA |
| `#71717a` on `#18181b` | 3.3:1 | AA (large text only) |

- All interactive elements: `focus-visible:ring-2 focus-visible:ring-violet-500/50 focus-visible:outline-none`
- Sidebar icons: keyboard navigable with Tab + Enter
- Existing shortcuts (1-9, Space, Arrows) preserved

## Verification Plan

1. Open each of the 9 tabs — verify dark theme renders correctly, no white flashes
2. Check all D3 charts — axis labels readable, grid lines visible, data points have contrast
3. Test sidebar: hover tooltips, active state, keyboard navigation
4. Test mobile (< md): sidebar collapses, hamburger works, content fills width
5. Run `npm run build` — no TypeScript errors from new imports
6. Run `npm run lint` — no style warnings
7. Check color contrast with browser DevTools accessibility audit
8. Verify existing keyboard shortcuts still function

## Files Modified (estimated ~44 files total)

### New files (10):
- `src/components/ui/Card.tsx`
- `src/components/ui/Button.tsx`
- `src/components/ui/Select.tsx`
- `src/components/ui/Slider.tsx`
- `src/components/ui/Checkbox.tsx`
- `src/components/ui/Badge.tsx`
- `src/components/ui/EmptyState.tsx`
- `src/components/ui/Skeleton.tsx`
- `src/components/ui/ProgressBar.tsx`
- `src/components/layout/Sidebar.tsx`

### Modified files (34):
- `src/index.css` — full theme rewrite
- `src/main.tsx` — font imports
- `src/viz/colors.ts` — dark palette
- `src/store/ui-store.ts` — sidebar state
- `src/components/layout/AppShell.tsx` — sidebar layout
- `src/components/layout/TabNav.tsx` — removed or simplified
- `src/components/data/DataUpload.tsx`
- `src/components/data/DataExplorer.tsx`
- `src/components/train/AlgorithmPicker.tsx`
- `src/components/train/TrainControls.tsx`
- `src/components/train/PlaygroundMode.tsx`
- `src/components/viz/TrainingPlayback.tsx`
- `src/components/results/ModelResults.tsx`
- `src/components/results/RunComparison.tsx`
- `src/components/explain/ExplainPanel.tsx`
- `src/components/explain/ShapPanel.tsx`
- `src/components/explain/LimePanel.tsx`
- `src/components/explain/CounterfactualPanel.tsx`
- `src/components/bias/BiasPanel.tsx`
- `src/components/shared/ExperimentExport.tsx`
- `src/components/shared/Tooltip.tsx`
- `src/viz/eda-plots.ts`
- `src/viz/metrics-plots.ts`
- `src/viz/network-diagram.ts`
- `src/viz/boundary.ts` — mechanical color replacements
- `src/viz/playground-boundary.ts`
- `src/viz/loss-chart.ts`
- `src/viz/gradient-path.ts`
- `src/viz/neuron-grid.ts`
- `src/viz/shap-plots.ts`
- `src/viz/lime-plots.ts`
- `src/viz/counterfactual-plots.ts`
- `src/viz/bias-plots.ts`
- `src/viz/comparison.ts`
