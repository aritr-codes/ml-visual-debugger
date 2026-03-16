/**
 * Post-training metrics visualizations in D3.
 * Port of core/viz/metrics_plots.py.
 */

import * as d3 from "d3";
import { COLORS, sampleIndices } from "./colors.ts";
import { createChartTooltip, fmt, eduNote } from "./chart-tooltip.ts";

export interface ChartInteractionOptions {
  onPointClick?: (index: number) => void;
  selectedIndex?: number | null;
}

// ── Confusion Matrix ────────────────────────────────────────────────────────

export function renderConfusionMatrix(
  container: HTMLDivElement,
  yTrue: number[],
  yPred: number[],
  classNames?: string[],
  width = 400,
  height = 400,
  tutorialMode?: boolean,
  interaction?: ChartInteractionOptions
) {
  container.innerHTML = "";

  const classes = [...new Set([...yTrue, ...yPred])].sort((a, b) => a - b);
  const n = classes.length;
  const labels = classNames ?? classes.map((c) => String(c));

  // Build confusion matrix
  const cm: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < yTrue.length; i++) {
    const r = classes.indexOf(yTrue[i]);
    const c = classes.indexOf(yPred[i]);
    if (r >= 0 && c >= 0) cm[r][c]++;
  }

  const maxVal = d3.max(cm.flat()) ?? 1;
  const m = { top: 40, right: 20, bottom: 60, left: 70 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const cellW = w / n;
  const cellH = h / n;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${m.left},${m.top})`);

  const colorScale = d3
    .scaleSequential(d3.interpolateBlues)
    .domain([0, maxVal]);

  // Cells
  const cmTooltip = createChartTooltip(container);

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      g.append("rect")
        .attr("x", c * cellW)
        .attr("y", r * cellH)
        .attr("width", cellW - 1)
        .attr("height", cellH - 1)
        .attr("fill", colorScale(cm[r][c]))
        .attr("rx", 3)
        .attr("cursor", "crosshair")
        .on("mouseenter", (event: MouseEvent) => {
          cmTooltip.show(event.offsetX, event.offsetY,
            `<div><span class="tt-label">True:</span> <span class="tt-value">${labels[r]}</span>, ` +
            `<span class="tt-label">Pred:</span> <span class="tt-value">${labels[c]}</span></div>` +
            `<div><span class="tt-dim">Count:</span> <span class="tt-value">${cm[r][c]}</span></div>` +
            eduNote(tutorialMode ?? false, "Diagonal = correct predictions. Off-diagonal = errors.")
          );
        })
        .on("mousemove", (event: MouseEvent) => cmTooltip.show(event.offsetX, event.offsetY))
        .on("mouseleave", () => cmTooltip.hide())
        .on("click", () => {
          if (!interaction?.onPointClick) return;
          // Find first test sample matching this cell (true=r, pred=c)
          const trueClass = classes[r];
          const predClass = classes[c];
          const idx = yTrue.findIndex((v, i) => v === trueClass && yPred[i] === predClass);
          if (idx >= 0) interaction.onPointClick(idx);
        });

      g.append("text")
        .attr("x", c * cellW + cellW / 2)
        .attr("y", r * cellH + cellH / 2)
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .attr("font-size", 14)
        .attr("font-weight", 600)
        .attr("fill", cm[r][c] > maxVal * 0.5 ? COLORS.testLoss : COLORS.axisText)
        .attr("pointer-events", "none")
        .text(cm[r][c]);
    }
  }

  // X labels (Predicted)
  labels.forEach((label, i) => {
    g.append("text")
      .attr("x", i * cellW + cellW / 2)
      .attr("y", h + 18)
      .attr("text-anchor", "middle")
      .attr("font-size", 11)
      .attr("fill", COLORS.axisText)
      .text(label);
  });

  // Y labels (Actual)
  labels.forEach((label, i) => {
    g.append("text")
      .attr("x", -10)
      .attr("y", i * cellH + cellH / 2)
      .attr("text-anchor", "end")
      .attr("dominant-baseline", "central")
      .attr("font-size", 11)
      .attr("fill", COLORS.axisText)
      .text(label);
  });

  // Axis labels
  svg
    .append("text")
    .attr("x", m.left + w / 2)
    .attr("y", height - 8)
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("Predicted");

  svg
    .append("text")
    .attr("x", 14)
    .attr("y", m.top + h / 2)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "central")
    .attr("transform", `rotate(-90, 14, ${m.top + h / 2})`)
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("Actual");

  // Title
  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 20)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text("Confusion Matrix");
}

// ── ROC Curve ───────────────────────────────────────────────────────────────

export function renderROCCurve(
  container: HTMLDivElement,
  yTrue: number[],
  yProba: number[][] | number[],
  classNames?: string[],
  width = 450,
  height = 400,
  tutorialMode?: boolean
) {
  container.innerHTML = "";

  const classes = [...new Set(yTrue)].sort((a, b) => a - b);

  if (classes.length < 2) {
    d3.select(container)
      .append("div")
      .attr("class", "text-gray-400 text-center py-8")
      .text("Need at least 2 classes for ROC curve.");
    return;
  }

  const m = { top: 30, right: 20, bottom: 50, left: 50 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${m.left},${m.top})`);

  const x = d3.scaleLinear().domain([0, 1]).range([0, w]);
  const y = d3.scaleLinear().domain([0, 1]).range([h, 0]);

  // Normalize yProba to 2D
  let proba2D: number[][];
  if (Array.isArray(yProba[0])) {
    proba2D = yProba as number[][];
  } else {
    const flat = yProba as number[];
    proba2D = flat.map((p) => [1 - p, p]);
  }

  const lineColors = ["#636EFA", "#EF553B", "#00CC96", "#AB63FA", "#FFA15A"];

  const rocTooltip = createChartTooltip(container);

  if (classes.length === 2) {
    // Binary ROC
    const scores = proba2D.map((p) => p[1] ?? p[0]);
    const { fpr, tpr, auc } = computeROC(yTrue, scores, classes[1]);

    const line = d3
      .line<[number, number]>()
      .x((d) => x(d[0]))
      .y((d) => y(d[1]));

    const points: [number, number][] = fpr.map((f, i) => [f, tpr[i]]);

    g.append("path")
      .datum(points)
      .attr("d", line)
      .attr("fill", "none")
      .attr("stroke", lineColors[0])
      .attr("stroke-width", 2);

    // Overlay circles for ROC points
    g.selectAll(null)
      .data(points)
      .enter()
      .append("circle")
      .attr("cx", (d) => x(d[0]))
      .attr("cy", (d) => y(d[1]))
      .attr("r", 5)
      .attr("fill", "transparent")
      .attr("cursor", "crosshair")
      .on("mouseenter", (event: MouseEvent, d: [number, number]) => {
        rocTooltip.show(event.offsetX, event.offsetY,
          `<div><span class="tt-label">FPR:</span> <span class="tt-value">${fmt(d[0])}</span>, ` +
          `<span class="tt-label">TPR:</span> <span class="tt-value">${fmt(d[1])}</span></div>` +
          eduNote(tutorialMode ?? false, "Closer to top-left = better model. Diagonal = random guessing.")
        );
      })
      .on("mousemove", (event: MouseEvent) => rocTooltip.show(event.offsetX, event.offsetY))
      .on("mouseleave", () => rocTooltip.hide());

    // Legend
    g.append("text")
      .attr("x", w - 10)
      .attr("y", h - 20)
      .attr("text-anchor", "end")
      .attr("font-size", 11)
      .attr("fill", lineColors[0])
      .text(`AUC = ${auc.toFixed(4)}`);
  } else {
    // One-vs-rest multiclass
    classes.forEach((cls, ci) => {
      const scores = proba2D.map((p) => p[ci] ?? 0);
      const { fpr, tpr, auc } = computeROC(yTrue, scores, cls);

      const line = d3
        .line<[number, number]>()
        .x((d) => x(d[0]))
        .y((d) => y(d[1]));

      const points: [number, number][] = fpr.map((f, i) => [f, tpr[i]]);
      const color = lineColors[ci % lineColors.length];

      g.append("path")
        .datum(points)
        .attr("d", line)
        .attr("fill", "none")
        .attr("stroke", color)
        .attr("stroke-width", 2);

      // Overlay circles for ROC points
      g.selectAll(null)
        .data(points)
        .enter()
        .append("circle")
        .attr("cx", (d) => x(d[0]))
        .attr("cy", (d) => y(d[1]))
        .attr("r", 5)
        .attr("fill", "transparent")
        .attr("cursor", "crosshair")
        .on("mouseenter", (event: MouseEvent, d: [number, number]) => {
          rocTooltip.show(event.offsetX, event.offsetY,
            `<div><span class="tt-label">FPR:</span> <span class="tt-value">${fmt(d[0])}</span>, ` +
            `<span class="tt-label">TPR:</span> <span class="tt-value">${fmt(d[1])}</span></div>` +
            eduNote(tutorialMode ?? false, "Closer to top-left = better model. Diagonal = random guessing.")
          );
        })
        .on("mousemove", (event: MouseEvent) => rocTooltip.show(event.offsetX, event.offsetY))
        .on("mouseleave", () => rocTooltip.hide());

      const label =
        classNames && ci < classNames.length
          ? classNames[ci]
          : `Class ${cls}`;

      g.append("text")
        .attr("x", w - 10)
        .attr("y", 10 + ci * 16)
        .attr("text-anchor", "end")
        .attr("font-size", 10)
        .attr("fill", color)
        .text(`${label} (AUC=${auc.toFixed(3)})`);
    });
  }

  // Diagonal
  g.append("line")
    .attr("x1", 0)
    .attr("y1", h)
    .attr("x2", w)
    .attr("y2", 0)
    .attr("stroke", COLORS.labelText)
    .attr("stroke-dasharray", "4,4");

  // Axes
  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(5));
  g.append("g").call(d3.axisLeft(y).ticks(5));

  // Labels
  svg
    .append("text")
    .attr("x", m.left + w / 2)
    .attr("y", height - 8)
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("False Positive Rate");

  svg
    .append("text")
    .attr("x", 14)
    .attr("y", m.top + h / 2)
    .attr("text-anchor", "middle")
    .attr("transform", `rotate(-90, 14, ${m.top + h / 2})`)
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("True Positive Rate");

  // Title
  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 18)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text("ROC Curve");
}

function computeROC(
  yTrue: number[],
  scores: number[],
  positiveClass: number
): { fpr: number[]; tpr: number[]; auc: number } {
  const binary = yTrue.map((v) => (v === positiveClass ? 1 : 0));

  // Sort by score descending
  const indices = scores
    .map((_, i) => i)
    .sort((a, b) => scores[b] - scores[a]);

  const totalPos = binary.filter((b) => b === 1).length;
  const totalNeg = binary.length - totalPos;

  if (totalPos === 0 || totalNeg === 0) {
    return { fpr: [0, 1], tpr: [0, 1], auc: 0.5 };
  }

  const fpr: number[] = [0];
  const tpr: number[] = [0];
  let tp = 0;
  let fp = 0;

  for (const idx of indices) {
    if (binary[idx] === 1) {
      tp++;
    } else {
      fp++;
    }
    tpr.push(tp / totalPos);
    fpr.push(fp / totalNeg);
  }

  // Compute AUC via trapezoidal rule
  let auc = 0;
  for (let i = 1; i < fpr.length; i++) {
    auc += ((fpr[i] - fpr[i - 1]) * (tpr[i] + tpr[i - 1])) / 2;
  }

  return { fpr, tpr, auc };
}

// ── Actual vs Predicted (regression) ────────────────────────────────────────

export function renderActualVsPredicted(
  container: HTMLDivElement,
  yActual: number[],
  yPred: number[],
  width = 450,
  height = 400,
  interaction?: ChartInteractionOptions
) {
  container.innerHTML = "";

  const m = { top: 30, right: 20, bottom: 50, left: 60 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;

  const allVals = [...yActual, ...yPred];
  const minVal = d3.min(allVals) ?? 0;
  const maxVal = d3.max(allVals) ?? 1;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${m.left},${m.top})`);

  const x = d3.scaleLinear().domain([minVal, maxVal]).nice().range([0, w]);
  const y = d3.scaleLinear().domain([minVal, maxVal]).nice().range([h, 0]);

  // Points
  const avpTooltip = createChartTooltip(container);

  const avpSampled = sampleIndices(yActual.length);
  const avpPoints = avpSampled.map(i => ({ actual: yActual[i], pred: yPred[i], index: i }));

  g.selectAll("circle")
    .data(avpPoints)
    .join("circle")
    .attr("cx", (d) => x(d.actual))
    .attr("cy", (d) => y(d.pred))
    .attr("r", (d) => d.index === interaction?.selectedIndex ? 7 : 4)
    .attr("fill", (d) => d.index === interaction?.selectedIndex ? "#a78bfa" : COLORS.classColors[1])
    .attr("opacity", (d) => d.index === interaction?.selectedIndex ? 1 : 0.5)
    .attr("stroke", (d) => d.index === interaction?.selectedIndex ? "#fff" : "none")
    .attr("stroke-width", 2)
    .attr("cursor", "pointer")
    .on("mouseenter", (event: MouseEvent, d: { actual: number; pred: number; index: number }) => {
      avpTooltip.show(event.offsetX, event.offsetY,
        `<div><span class="tt-label">Actual:</span> <span class="tt-value">${fmt(d.actual)}</span></div>` +
        `<div><span class="tt-label">Predicted:</span> <span class="tt-value">${fmt(d.pred)}</span></div>` +
        `<div><span class="tt-dim">Error:</span> <span class="tt-value">${fmt(Math.abs(d.actual - d.pred))}</span></div>`
      );
    })
    .on("mousemove", (event: MouseEvent) => avpTooltip.show(event.offsetX, event.offsetY))
    .on("mouseleave", () => avpTooltip.hide())
    .on("click", (_event: MouseEvent, d: { index: number }) => {
      interaction?.onPointClick?.(d.index);
    });

  // Perfect line
  g.append("line")
    .attr("x1", x(minVal))
    .attr("y1", y(minVal))
    .attr("x2", x(maxVal))
    .attr("y2", y(maxVal))
    .attr("stroke", "#EF553B")
    .attr("stroke-dasharray", "6,3")
    .attr("stroke-width", 2);

  // Axes
  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(6));
  g.append("g").call(d3.axisLeft(y).ticks(6));

  svg
    .append("text")
    .attr("x", m.left + w / 2)
    .attr("y", height - 8)
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("Actual");

  svg
    .append("text")
    .attr("x", 14)
    .attr("y", m.top + h / 2)
    .attr("text-anchor", "middle")
    .attr("transform", `rotate(-90, 14, ${m.top + h / 2})`)
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("Predicted");

  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 18)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text("Actual vs Predicted");
}

// ── Residual Plot (regression) ──────────────────────────────────────────────

export function renderResiduals(
  container: HTMLDivElement,
  yActual: number[],
  yPred: number[],
  width = 450,
  height = 350,
  interaction?: ChartInteractionOptions
) {
  container.innerHTML = "";

  const residuals = yActual.map((a, i) => a - yPred[i]);

  const m = { top: 30, right: 20, bottom: 50, left: 60 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${m.left},${m.top})`);

  const x = d3
    .scaleLinear()
    .domain(d3.extent(yPred) as [number, number])
    .nice()
    .range([0, w]);

  const yScale = d3
    .scaleLinear()
    .domain(d3.extent(residuals) as [number, number])
    .nice()
    .range([h, 0]);

  // Points
  const residTooltip = createChartTooltip(container);

  const residSampled = sampleIndices(yPred.length);
  const residPoints = residSampled.map(i => ({ pred: yPred[i], res: residuals[i], index: i }));

  g.selectAll("circle")
    .data(residPoints)
    .join("circle")
    .attr("cx", (d) => x(d.pred))
    .attr("cy", (d) => yScale(d.res))
    .attr("r", (d) => d.index === interaction?.selectedIndex ? 7 : 4)
    .attr("fill", (d) => d.index === interaction?.selectedIndex ? "#a78bfa" : COLORS.classColors[0])
    .attr("opacity", (d) => d.index === interaction?.selectedIndex ? 1 : 0.5)
    .attr("stroke", (d) => d.index === interaction?.selectedIndex ? "#fff" : "none")
    .attr("stroke-width", 2)
    .attr("cursor", "pointer")
    .on("mouseenter", (event: MouseEvent, d: { pred: number; res: number; index: number }) => {
      residTooltip.show(event.offsetX, event.offsetY,
        `<div><span class="tt-label">Predicted:</span> <span class="tt-value">${fmt(d.pred)}</span></div>` +
        `<div><span class="tt-label">Residual:</span> <span class="tt-value">${fmt(d.res)}</span></div>`
      );
    })
    .on("mousemove", (event: MouseEvent) => residTooltip.show(event.offsetX, event.offsetY))
    .on("mouseleave", () => residTooltip.hide())
    .on("click", (_event: MouseEvent, d: { index: number }) => {
      interaction?.onPointClick?.(d.index);
    });

  // Zero line
  g.append("line")
    .attr("x1", 0)
    .attr("y1", yScale(0))
    .attr("x2", w)
    .attr("y2", yScale(0))
    .attr("stroke", "#EF553B")
    .attr("stroke-dasharray", "6,3")
    .attr("stroke-width", 1.5);

  // Axes
  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(6));
  g.append("g").call(d3.axisLeft(yScale).ticks(6));

  svg
    .append("text")
    .attr("x", m.left + w / 2)
    .attr("y", height - 8)
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("Predicted");

  svg
    .append("text")
    .attr("x", 14)
    .attr("y", m.top + h / 2)
    .attr("text-anchor", "middle")
    .attr("transform", `rotate(-90, 14, ${m.top + h / 2})`)
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("Residual (Actual − Predicted)");

  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 18)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text("Residual Plot");
}

// ── Residual Distribution ───────────────────────────────────────────────────

export function renderResidualDistribution(
  container: HTMLDivElement,
  yActual: number[],
  yPred: number[],
  width = 450,
  height = 300
) {
  container.innerHTML = "";

  const residuals = yActual.map((a, i) => a - yPred[i]);

  const m = { top: 30, right: 20, bottom: 50, left: 50 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${m.left},${m.top})`);

  const x = d3
    .scaleLinear()
    .domain(d3.extent(residuals) as [number, number])
    .nice()
    .range([0, w]);

  const histGen = d3
    .bin<number, number>()
    .domain(x.domain() as [number, number])
    .thresholds(x.ticks(25));

  const bins = histGen(residuals);
  const maxCount = d3.max(bins, (b) => b.length) ?? 1;

  const y = d3.scaleLinear().domain([0, maxCount]).nice().range([h, 0]);

  const histTooltip = createChartTooltip(container);

  g.selectAll("rect")
    .data(bins)
    .join("rect")
    .attr("x", (d) => x(d.x0 ?? 0))
    .attr("y", (d) => y(d.length))
    .attr("width", (d) => Math.max(0, x(d.x1 ?? 0) - x(d.x0 ?? 0) - 1))
    .attr("height", (d) => h - y(d.length))
    .attr("fill", COLORS.classColors[1])
    .attr("opacity", 0.7)
    .attr("cursor", "crosshair")
    .on("mouseenter", (event: MouseEvent, d: d3.Bin<number, number>) => {
      histTooltip.show(event.offsetX, event.offsetY,
        `<div><span class="tt-label">Range:</span> <span class="tt-value">[${fmt(d.x0 ?? 0)}, ${fmt(d.x1 ?? 0)})</span></div>` +
        `<div><span class="tt-dim">Count:</span> <span class="tt-value">${d.length}</span></div>`
      );
    })
    .on("mousemove", (event: MouseEvent) => histTooltip.show(event.offsetX, event.offsetY))
    .on("mouseleave", () => histTooltip.hide());

  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(6));
  g.append("g").call(d3.axisLeft(y).ticks(5));

  svg
    .append("text")
    .attr("x", m.left + w / 2)
    .attr("y", height - 8)
    .attr("text-anchor", "middle")
    .attr("font-size", 12)
    .attr("fill", COLORS.axisText)
    .text("Residual");

  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 18)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text("Residual Distribution");
}

// ── Classification metrics summary ──────────────────────────────────────────

export function computeClassificationMetrics(
  yTrue: number[],
  yPred: number[]
): { accuracy: number; precision: number; recall: number; f1: number } {
  const n = yTrue.length;
  if (n === 0) return { accuracy: 0, precision: 0, recall: 0, f1: 0 };

  const accuracy = yTrue.filter((v, i) => v === yPred[i]).length / n;

  const classes = [...new Set([...yTrue, ...yPred])].sort((a, b) => a - b);
  if (classes.length <= 2) {
    const pos = classes.length > 1 ? classes[1] : classes[0];
    const tp = yTrue.filter((v, i) => v === pos && yPred[i] === pos).length;
    const fp = yTrue.filter((v, i) => v !== pos && yPred[i] === pos).length;
    const fn = yTrue.filter((v, i) => v === pos && yPred[i] !== pos).length;

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 =
      precision + recall > 0
        ? (2 * precision * recall) / (precision + recall)
        : 0;

    return { accuracy, precision, recall, f1 };
  }

  // Macro-average for multiclass
  let totalPrecision = 0;
  let totalRecall = 0;
  for (const cls of classes) {
    const tp = yTrue.filter((v, i) => v === cls && yPred[i] === cls).length;
    const fp = yTrue.filter((v, i) => v !== cls && yPred[i] === cls).length;
    const fn = yTrue.filter((v, i) => v === cls && yPred[i] !== cls).length;
    totalPrecision += tp + fp > 0 ? tp / (tp + fp) : 0;
    totalRecall += tp + fn > 0 ? tp / (tp + fn) : 0;
  }
  const precision = totalPrecision / classes.length;
  const recall = totalRecall / classes.length;
  const f1 =
    precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : 0;

  return { accuracy, precision, recall, f1 };
}

export function computeRegressionMetrics(
  yTrue: number[],
  yPred: number[]
): { mse: number; rmse: number; mae: number; r2: number } {
  const n = yTrue.length;
  if (n === 0) return { mse: 0, rmse: 0, mae: 0, r2: 0 };

  let sse = 0;
  let sae = 0;
  let meanTrue = 0;
  for (let i = 0; i < n; i++) meanTrue += yTrue[i];
  meanTrue /= n;

  let sst = 0;
  for (let i = 0; i < n; i++) {
    const err = yTrue[i] - yPred[i];
    sse += err * err;
    sae += Math.abs(err);
    sst += (yTrue[i] - meanTrue) ** 2;
  }

  const mse = sse / n;
  return {
    mse,
    rmse: Math.sqrt(mse),
    mae: sae / n,
    r2: sst > 0 ? 1 - sse / sst : 0,
  };
}
