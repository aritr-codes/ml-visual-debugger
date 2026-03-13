import * as d3 from "d3";
import { correlationColorScale, COLORS } from "./colors.ts";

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

  // Bars
  g.selectAll("rect")
    .data(bins)
    .join("rect")
    .attr("x", (d) => x(d.x0!)!)
    .attr("width", (d) => Math.max(0, x(d.x1!) - x(d.x0!) - 1))
    .attr("y", (d) => y(d.length))
    .attr("height", (d) => h - y(d.length))
    .attr("fill", COLORS.primary)
    .attr("opacity", 0.7);

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(5))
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

  g.selectAll("circle")
    .data(xValues)
    .join("circle")
    .attr("cx", (_, i) => x(xValues[i]))
    .attr("cy", (_, i) => y(yValues[i]))
    .attr("r", 3)
    .attr("fill", (_, i) => color(i))
    .attr("opacity", 0.6);

  g.append("g")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(5))
    .selectAll("text")
    .style("font-size", "10px");

  g.append("g")
    .call(d3.axisLeft(y).ticks(5))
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
  const margin = { top: 60, right: 20, bottom: 20, left: 80 };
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

  // Cells
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const val = correlations[i][j];
      g.append("rect")
        .attr("x", j * cellW)
        .attr("y", i * cellH)
        .attr("width", cellW - 1)
        .attr("height", cellH - 1)
        .attr("fill", color(val));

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

  // Column labels (top)
  g.selectAll(".col-label")
    .data(labels)
    .join("text")
    .attr("class", "col-label")
    .attr("x", (_, i) => i * cellW + cellW / 2)
    .attr("y", -6)
    .attr("text-anchor", "middle")
    .style("font-size", "10px")
    .text((d) => (d.length > 10 ? d.slice(0, 10) + "…" : d));

  // Row labels (left)
  g.selectAll(".row-label")
    .data(labels)
    .join("text")
    .attr("class", "row-label")
    .attr("x", -6)
    .attr("y", (_, i) => i * cellH + cellH / 2 + 4)
    .attr("text-anchor", "end")
    .style("font-size", "10px")
    .text((d) => (d.length > 10 ? d.slice(0, 10) + "…" : d));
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
    .attr("stroke", COLORS.primary);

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
