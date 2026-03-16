/**
 * D3 bias/fairness visualizations.
 * Port of core/explain/bias.py visualization functions.
 */

import * as d3 from "d3";
import type { BiasReport } from "../engine/types.ts";
import { COLORS } from "./colors.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

const GROUP_COLORS = COLORS.classColors;
const MARGIN = { top: 30, right: 20, bottom: 50, left: 60 };

// ── Group sizes bar chart ───────────────────────────────────────────────────

export function renderGroupSizes(
  container: HTMLDivElement,
  report: BiasReport,
  width = 500,
  height = 300
) {
  container.innerHTML = "";

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const x = d3
    .scaleBand()
    .domain(report.groupLabels)
    .range([0, w])
    .padding(0.3);

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(report.groupSizes) ?? 1])
    .nice()
    .range([h, 0]);

  const tooltip = createChartTooltip(container);

  // Bars
  const sizeData = report.groupSizes.map((value, i) => ({ value, label: report.groupLabels[i] }));
  g.selectAll("rect")
    .data(sizeData)
    .join("rect")
    .attr("x", (d) => x(d.label)!)
    .attr("y", (d) => y(d.value))
    .attr("width", x.bandwidth())
    .attr("height", (d) => h - y(d.value))
    .attr("fill", (_, i) => GROUP_COLORS[i % GROUP_COLORS.length])
    .attr("rx", 3)
    .style("cursor", "pointer")
    .on("mousemove", (event: MouseEvent, d) => {
      tooltip.show(
        event.offsetX,
        event.offsetY,
        `<span class="tt-label">${d.label}</span>` +
        ` — <span class="tt-dim">Group Size:</span> <span class="tt-value">${d.value}</span>`
      );
    })
    .on("mouseleave", () => tooltip.hide());

  // Labels
  g.selectAll(".bar-label")
    .data(sizeData)
    .join("text")
    .attr("class", "bar-label")
    .attr("x", (d) => x(d.label)! + x.bandwidth() / 2)
    .attr("y", (d) => y(d.value) - 5)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("fill", COLORS.axisText)
    .text((d) => d.value);

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x))
    .selectAll("text")
    .attr("font-size", 10)
    .attr("transform", "rotate(-20)")
    .attr("text-anchor", "end")
    .each(function() {
      const el = d3.select(this);
      const text = el.text();
      if (text.length > 14) el.text(text.slice(0, 14) + "…");
    });

  g.append("g").call(d3.axisLeft(y).ticks(5));

  // Title
  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text(`Group Sizes — ${report.sensitiveFeature}`);
}

// ── Classification fairness 2×2 grid ────────────────────────────────────────

export function renderClassificationBias(
  container: HTMLDivElement,
  report: BiasReport,
  width = 700,
  height = 500
) {
  container.innerHTML = "";
  if (!report.classificationGroups) return;

  const groups = report.classificationGroups;
  const labels = groups.map((g) => g.groupName);

  const panels: { title: string; values: number[] }[] = [
    {
      title: "Positive Prediction Rate",
      values: groups.map((g) => g.positiveRate),
    },
    { title: "Accuracy", values: groups.map((g) => g.accuracy) },
    {
      title: "True Positive Rate",
      values: groups.map((g) => g.truePositiveRate),
    },
    {
      title: "False Positive Rate",
      values: groups.map((g) => g.falsePositiveRate),
    },
  ];

  const cols = 2;
  const rows = 2;
  const cellW = width / cols;
  const cellH = height / rows;
  const m = { top: 30, right: 10, bottom: 40, left: 50 };

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const tooltipCls = createChartTooltip(container);

  panels.forEach((panel, pi) => {
    const col = pi % cols;
    const row = Math.floor(pi / cols);

    const g = svg
      .append("g")
      .attr("transform", `translate(${col * cellW + m.left},${row * cellH + m.top})`);

    const cw = cellW - m.left - m.right;
    const ch = cellH - m.top - m.bottom;

    const safeValues = panel.values.map((v) => (isNaN(v) ? 0 : v));
    const maxVal = Math.max(d3.max(safeValues) ?? 1, 0.01);

    const x = d3.scaleBand().domain(labels).range([0, cw]).padding(0.3);
    const y = d3.scaleLinear().domain([0, maxVal]).nice().range([ch, 0]);

    const clsData = safeValues.map((value, i) => ({ value, label: labels[i] }));
    g.selectAll("rect")
      .data(clsData)
      .join("rect")
      .attr("x", (d) => x(d.label)!)
      .attr("y", (d) => y(d.value))
      .attr("width", x.bandwidth())
      .attr("height", (d) => ch - y(d.value))
      .attr("fill", (_, i) => GROUP_COLORS[i % GROUP_COLORS.length])
      .attr("rx", 2)
      .style("cursor", "pointer")
      .on("mousemove", (event: MouseEvent, d) => {
        tooltipCls.show(
          event.offsetX + col * cellW,
          event.offsetY + row * cellH,
          `<span class="tt-label">${d.label}</span>` +
          ` — <span class="tt-dim">${panel.title}:</span> <span class="tt-value">${fmt(d.value)}</span>`
        );
      })
      .on("mouseleave", () => tooltipCls.hide());

    const rawData = panel.values.map((v, i) => ({ raw: v, label: labels[i] }));
    g.selectAll(".val-label")
      .data(rawData)
      .join("text")
      .attr("class", "val-label")
      .attr("x", (d) => x(d.label)! + x.bandwidth() / 2)
      .attr("y", (d) => y(isNaN(d.raw) ? 0 : d.raw) - 4)
      .attr("text-anchor", "middle")
      .attr("font-size", 9)
      .attr("fill", COLORS.axisText)
      .text((d) => (isNaN(d.raw) ? "N/A" : d.raw.toFixed(3)));

    g.append("g")
      .attr("transform", `translate(0,${ch})`)
      .call(d3.axisBottom(x).tickSize(0))
      .selectAll("text")
      .attr("font-size", 8)
      .attr("transform", "rotate(-15)")
      .attr("text-anchor", "end")
      .each(function() {
        const el = d3.select(this);
        const text = el.text();
        if (text.length > 14) el.text(text.slice(0, 14) + "…");
      });

    g.append("g").call(d3.axisLeft(y).ticks(4)).selectAll("text").attr("font-size", 9);

    // Panel title
    g.append("text")
      .attr("x", cw / 2)
      .attr("y", -10)
      .attr("text-anchor", "middle")
      .attr("font-size", 11)
      .attr("font-weight", 600)
      .attr("fill", COLORS.primary)
      .text(panel.title);
  });
}

// ── Regression fairness ─────────────────────────────────────────────────────

export function renderRegressionBias(
  container: HTMLDivElement,
  report: BiasReport,
  width = 800,
  height = 280
) {
  container.innerHTML = "";
  if (!report.regressionGroups) return;

  const groups = report.regressionGroups;
  const labels = groups.map((g) => g.groupName);

  const panels: { title: string; values: number[]; signed?: boolean }[] = [
    { title: "Mean Prediction", values: groups.map((g) => g.meanPrediction) },
    {
      title: "Mean Error (Pred − True)",
      values: groups.map((g) => g.meanError),
      signed: true,
    },
    { title: "Mean Absolute Error", values: groups.map((g) => g.meanAbsError) },
  ];

  const cellW = width / 3;
  const m = { top: 30, right: 15, bottom: 50, left: 55 };
  const ch = height - m.top - m.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const tooltipReg = createChartTooltip(container);

  panels.forEach((panel, pi) => {
    const g = svg
      .append("g")
      .attr("transform", `translate(${pi * cellW + m.left},${m.top})`);

    const cw = cellW - m.left - m.right;

    const minVal = panel.signed ? Math.min(0, d3.min(panel.values) ?? 0) : 0;
    const maxVal = Math.max(
      d3.max(panel.values.map(Math.abs)) ?? 0.01,
      0.01
    );

    const x = d3.scaleBand().domain(labels).range([0, cw]).padding(0.3);
    const y = d3
      .scaleLinear()
      .domain([panel.signed ? -maxVal : minVal, maxVal])
      .nice()
      .range([ch, 0]);

    const zero = y(0);

    const regData = panel.values.map((value, i) => ({ value, label: labels[i] }));
    g.selectAll("rect")
      .data(regData)
      .join("rect")
      .attr("x", (d) => x(d.label)!)
      .attr("y", (d) => (d.value >= 0 ? y(d.value) : zero))
      .attr("width", x.bandwidth())
      .attr("height", (d) => Math.abs(y(d.value) - zero))
      .attr(
        "fill",
        (d, i) =>
          panel.signed ? (d.value >= 0 ? "#4ade80" : "#f87171") : GROUP_COLORS[i % GROUP_COLORS.length]
      )
      .attr("rx", 2)
      .style("cursor", "pointer")
      .on("mousemove", (event: MouseEvent, d) => {
        tooltipReg.show(
          event.offsetX + pi * cellW,
          event.offsetY,
          `<span class="tt-label">${d.label}</span>` +
          ` — <span class="tt-dim">${panel.title}:</span> <span class="tt-value">${fmt(d.value)}</span>`
        );
      })
      .on("mouseleave", () => tooltipReg.hide());

    g.selectAll(".val-label")
      .data(regData)
      .join("text")
      .attr("class", "val-label")
      .attr("x", (d) => x(d.label)! + x.bandwidth() / 2)
      .attr("y", (d) => y(d.value) + (d.value >= 0 ? -4 : 14))
      .attr("text-anchor", "middle")
      .attr("font-size", 9)
      .attr("fill", COLORS.axisText)
      .text((d) => (panel.signed ? (d.value >= 0 ? "+" : "") : "") + d.value.toFixed(3));

    g.append("g")
      .attr("transform", `translate(0,${ch})`)
      .call(d3.axisBottom(x).tickSize(0))
      .selectAll("text")
      .attr("font-size", 8)
      .attr("transform", "rotate(-15)")
      .attr("text-anchor", "end")
      .each(function() {
        const el = d3.select(this);
        const text = el.text();
        if (text.length > 14) el.text(text.slice(0, 14) + "…");
      });

    g.append("g").call(d3.axisLeft(y).ticks(4)).selectAll("text").attr("font-size", 9);

    g.append("text")
      .attr("x", cw / 2)
      .attr("y", -10)
      .attr("text-anchor", "middle")
      .attr("font-size", 11)
      .attr("font-weight", 600)
      .attr("fill", COLORS.primary)
      .text(panel.title);
  });
}

// ── Prediction distribution histogram ───────────────────────────────────────

export function renderPredictionDistribution(
  container: HTMLDivElement,
  yPred: number[],
  groupIds: number[],
  groupLabels: string[],
  width = 500,
  height = 300
) {
  container.innerHTML = "";

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const uniqueGroups = [...new Set(groupIds)].sort((a, b) => a - b);

  // Split predictions by group
  const groupData = uniqueGroups.map((gid) => {
    const indices = groupIds
      .map((id, i) => (id === gid ? i : -1))
      .filter((i) => i >= 0);
    return indices.map((i) => yPred[i]);
  });

  const allVals = yPred;
  const x = d3
    .scaleLinear()
    .domain([d3.min(allVals) ?? 0, d3.max(allVals) ?? 1])
    .nice()
    .range([0, w]);

  const bins = 20;
  const thresholds = x.ticks(bins);

  const histGen = d3
    .bin<number, number>()
    .domain(x.domain() as [number, number])
    .thresholds(thresholds);

  const allBins = groupData.map((data) => histGen(data));
  const maxCount = d3.max(allBins.flat(), (b) => b.length) ?? 1;

  const y = d3.scaleLinear().domain([0, maxCount]).nice().range([h, 0]);

  // Draw overlapping histograms
  allBins.forEach((binned, gi) => {
    const color = GROUP_COLORS[gi % GROUP_COLORS.length];
    g.selectAll(`.bar-g${gi}`)
      .data(binned)
      .join("rect")
      .attr("class", `bar-g${gi}`)
      .attr("x", (d) => x(d.x0 ?? 0))
      .attr("y", (d) => y(d.length))
      .attr("width", (d) => Math.max(0, x(d.x1 ?? 0) - x(d.x0 ?? 0) - 1))
      .attr("height", (d) => h - y(d.length))
      .attr("fill", color)
      .attr("opacity", 0.5);
  });

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(8));

  g.append("g").call(d3.axisLeft(y).ticks(5));

  // Legend
  const legend = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left + 10},${MARGIN.top + 5})`);

  uniqueGroups.forEach((_, gi) => {
    const label = gi < groupLabels.length ? groupLabels[gi] : `Group ${gi}`;
    const ly = gi * 16;
    legend
      .append("rect")
      .attr("x", 0)
      .attr("y", ly)
      .attr("width", 12)
      .attr("height", 12)
      .attr("fill", GROUP_COLORS[gi % GROUP_COLORS.length])
      .attr("opacity", 0.6);
    legend
      .append("text")
      .attr("x", 16)
      .attr("y", ly + 10)
      .attr("font-size", 10)
      .attr("fill", COLORS.axisText)
      .text(label);
  });

  // Title
  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .attr("fill", COLORS.primary)
    .text("Prediction Distribution by Group");
}
