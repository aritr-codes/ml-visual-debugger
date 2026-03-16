import * as d3 from "d3";
import { correlationColorScale, COLORS, sampleIndices } from "./colors.ts";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";

/**
 * EDA visualization functions. Each takes a container element and data,
 * renders using D3. Follows "D3 for math, React for DOM" pattern —
 * these functions receive a DOM element from a React ref.
 */

const MARGIN = { top: 20, right: 20, bottom: 40, left: 50 };

/** Render a histogram for a numeric column */
export function renderHistogram(
  container: HTMLElement,
  values: number[],
  label: string,
  width = 300,
  height = 200
): void {
  const svg = d3
    .select(container)
    .html("")
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;
  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const filtered = values.filter((v) => !isNaN(v));
  const x = d3
    .scaleLinear()
    .domain(d3.extent(filtered) as [number, number])
    .nice()
    .range([0, w]);

  const bins = d3.bin().domain(x.domain() as [number, number]).thresholds(20)(
    filtered
  );

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(bins, (d) => d.length)!])
    .nice()
    .range([h, 0]);

  const total = filtered.length;
  const tooltip = createChartTooltip(container);

  // Bars
  g.selectAll("rect")
    .data(bins)
    .join("rect")
    .attr("x", (d) => x(d.x0!)!)
    .attr("width", (d) => Math.max(0, x(d.x1!) - x(d.x0!) - 1))
    .attr("y", (d) => y(d.length))
    .attr("height", (d) => h - y(d.length))
    .attr("fill", COLORS.primary)
    .attr("opacity", 0.7)
    .on("mouseenter", (event: MouseEvent, d) => {
      const pct = total > 0 ? ((d.length / total) * 100).toFixed(1) : null;
      const pctPart = pct !== null
        ? ` <span class="tt-dim">(${pct}%)</span>`
        : "";
      const html =
        `<span class="tt-label">Range:</span> ` +
        `<span class="tt-value">[${fmt(d.x0!)}, ${fmt(d.x1!)})</span>` +
        ` &mdash; ` +
        `<span class="tt-label">Count:</span> ` +
        `<span class="tt-value">${d.length}</span>${pctPart}`;
      tooltip.show(event.offsetX, event.offsetY, html);
    })
    .on("mousemove", (event: MouseEvent) => {
      tooltip.show(event.offsetX, event.offsetY);
    })
    .on("mouseleave", () => tooltip.hide());

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(Math.min(bins.length, 8)))
    .selectAll("text")
    .style("font-size", "10px");

  g.append("g")
    .call(d3.axisLeft(y).ticks(5))
    .selectAll("text")
    .style("font-size", "10px");

  // Label
  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .style("font-weight", "bold")
    .text(label);
}

/** Render a scatter plot for two numeric columns */
export function renderScatter(
  container: HTMLElement,
  xValues: number[],
  yValues: number[],
  xLabel: string,
  yLabel: string,
  classLabels?: number[],
  width = 300,
  height = 300
): void {
  const svg = d3
    .select(container)
    .html("")
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;
  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const x = d3
    .scaleLinear()
    .domain(d3.extent(xValues) as [number, number])
    .nice()
    .range([0, w]);
  const y = d3
    .scaleLinear()
    .domain(d3.extent(yValues) as [number, number])
    .nice()
    .range([h, 0]);

  const color = (i: number) =>
    COLORS.classColors[
      (classLabels ? classLabels[i] : 0) % COLORS.classColors.length
    ];

  const tooltip = createChartTooltip(container);

  // Build index-keyed data so we can recover xVal/yVal/class in event handlers
  // Downsample to at most 1000 points for SVG rendering performance
  const pointData = sampleIndices(xValues.length);

  g.selectAll("circle")
    .data(pointData)
    .join("circle")
    .attr("cx", (i) => x(xValues[i]))
    .attr("cy", (i) => y(yValues[i]))
    .attr("r", 3)
    .attr("fill", (i) => color(i))
    .attr("opacity", 0.6)
    .on("mouseenter", (event: MouseEvent, i: number) => {
      let html =
        `<span class="tt-label">${xLabel}:</span> ` +
        `<span class="tt-value">${fmt(xValues[i])}</span>` +
        `, ` +
        `<span class="tt-label">${yLabel}:</span> ` +
        `<span class="tt-value">${fmt(yValues[i])}</span>`;
      if (classLabels !== undefined) {
        html +=
          ` &mdash; <span class="tt-label">Class:</span> ` +
          `<span class="tt-value">${classLabels[i]}</span>`;
      }
      tooltip.show(event.offsetX, event.offsetY, html);
    })
    .on("mousemove", (event: MouseEvent) => {
      tooltip.show(event.offsetX, event.offsetY);
    })
    .on("mouseleave", () => tooltip.hide());

  // Use compact SI-prefix formatting for large-range axes to prevent tick overlap
  const xRange = (x.domain()[1] - x.domain()[0]);
  const yRange = (y.domain()[1] - y.domain()[0]);
  const xTickFormat = xRange > 1000 ? d3.format("~s") : undefined;
  const yTickFormat = yRange > 1000 ? d3.format("~s") : undefined;

  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(xTickFormat as never))
    .selectAll("text")
    .style("font-size", "10px");

  g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickFormat(yTickFormat as never))
    .selectAll("text")
    .style("font-size", "10px");

  // Axis labels
  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", height - 4)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text(xLabel);

  svg
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text(yLabel);
}

/** Render a correlation heatmap matrix */
export function renderCorrelationMatrix(
  container: HTMLElement,
  correlations: number[][],
  labels: string[],
  width = 400,
  height = 400
): void {
  const n = labels.length;
  const margin = { top: 80, right: 20, bottom: 20, left: 80 };
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;
  const cellW = w / n;
  const cellH = h / n;

  const svg = d3
    .select(container)
    .html("")
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const color = correlationColorScale();
  const tooltip = createChartTooltip(container);

  // Cells
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const val = correlations[i][j];
      const col1 = labels[i];
      const col2 = labels[j];

      g.append("rect")
        .attr("x", j * cellW)
        .attr("y", i * cellH)
        .attr("width", cellW - 1)
        .attr("height", cellH - 1)
        .attr("fill", color(val))
        .on("mouseenter", (event: MouseEvent) => {
          const html =
            `<span class="tt-label">${col1} &times; ${col2}</span>` +
            ` &mdash; ` +
            `<span class="tt-label">r =</span> ` +
            `<span class="tt-value">${fmt(val, 3)}</span>`;
          tooltip.show(event.offsetX, event.offsetY, html);
        })
        .on("mousemove", (event: MouseEvent) => {
          tooltip.show(event.offsetX, event.offsetY);
        })
        .on("mouseleave", () => tooltip.hide());

      // Text value
      if (cellW > 30) {
        g.append("text")
          .attr("x", j * cellW + cellW / 2)
          .attr("y", i * cellH + cellH / 2 + 4)
          .attr("text-anchor", "middle")
          .style("font-size", "10px")
          .style("fill", Math.abs(val) > 0.5 ? COLORS.background : COLORS.axisText)
          .text(val.toFixed(2));
      }
    }
  }

  // Dynamic label sizing based on feature count
  const maxChars = n > 12 ? 6 : n > 8 ? 8 : 12;
  const labelFontSize = n > 14 ? "8px" : n > 10 ? "9px" : "10px";
  const truncate = (d: string) => (d.length > maxChars ? d.slice(0, maxChars) + "…" : d);

  // Column labels (top) — rotated -45° to prevent overlap with many features
  g.selectAll(".col-label")
    .data(labels)
    .join("text")
    .attr("class", "col-label")
    .attr("x", (_, i) => i * cellW + cellW / 2)
    .attr("y", -6)
    .attr("text-anchor", "end")
    .attr("transform", (_, i) => `rotate(-45, ${i * cellW + cellW / 2}, -6)`)
    .style("font-size", labelFontSize)
    .text(truncate);

  // Row labels (left)
  g.selectAll(".row-label")
    .data(labels)
    .join("text")
    .attr("class", "row-label")
    .attr("x", -6)
    .attr("y", (_, i) => i * cellH + cellH / 2 + 4)
    .attr("text-anchor", "end")
    .style("font-size", labelFontSize)
    .text(truncate);
}

/** Render a box plot for a numeric column */
export function renderBoxPlot(
  container: HTMLElement,
  values: number[],
  label: string,
  width = 300,
  height = 150
): void {
  const svg = d3
    .select(container)
    .html("")
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;
  const g = svg
    .append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  const sorted = [...values].filter((v) => !isNaN(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return;

  const q1 = d3.quantile(sorted, 0.25)!;
  const median = d3.quantile(sorted, 0.5)!;
  const q3 = d3.quantile(sorted, 0.75)!;
  const iqr = q3 - q1;
  const lo = Math.max(sorted[0], q1 - 1.5 * iqr);
  const hi = Math.min(sorted[sorted.length - 1], q3 + 1.5 * iqr);

  const x = d3.scaleLinear().domain([sorted[0], sorted[sorted.length - 1]]).nice().range([0, w]);
  const cy = h / 2;
  const boxH = h * 0.4;

  const tooltip = createChartTooltip(container);

  // Whiskers
  g.append("line")
    .attr("x1", x(lo)).attr("x2", x(q1))
    .attr("y1", cy).attr("y2", cy)
    .attr("stroke", COLORS.axisText);
  g.append("line")
    .attr("x1", x(q3)).attr("x2", x(hi))
    .attr("y1", cy).attr("y2", cy)
    .attr("stroke", COLORS.axisText);

  // Box
  g.append("rect")
    .attr("x", x(q1)).attr("width", x(q3) - x(q1))
    .attr("y", cy - boxH / 2).attr("height", boxH)
    .attr("fill", COLORS.primary).attr("opacity", 0.3)
    .attr("stroke", COLORS.primary)
    .on("mouseenter", (event: MouseEvent) => {
      const html =
        `<span class="tt-dim">${label}</span>` +
        ` &mdash; ` +
        `<span class="tt-label">Median:</span> ` +
        `<span class="tt-value">${fmt(median)}</span>` +
        `, <span class="tt-label">Q1:</span> ` +
        `<span class="tt-value">${fmt(q1)}</span>` +
        `, <span class="tt-label">Q3:</span> ` +
        `<span class="tt-value">${fmt(q3)}</span>`;
      tooltip.show(event.offsetX, event.offsetY, html);
    })
    .on("mousemove", (event: MouseEvent) => {
      tooltip.show(event.offsetX, event.offsetY);
    })
    .on("mouseleave", () => tooltip.hide());

  // Median
  g.append("line")
    .attr("x1", x(median)).attr("x2", x(median))
    .attr("y1", cy - boxH / 2).attr("y2", cy + boxH / 2)
    .attr("stroke", COLORS.primary).attr("stroke-width", 2);

  // Axis
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(5))
    .selectAll("text")
    .style("font-size", "10px");

  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .style("font-weight", "bold")
    .text(label);
}
