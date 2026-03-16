import { COLORS } from "./colors.ts";
import * as d3 from "d3";
import { createChartTooltip, fmt } from "./chart-tooltip.ts";
import type { TrainingSnapshot } from "../engine/types.ts";

/** Camera constants — classic textbook angle */
const ELEVATION = (30 * Math.PI) / 180; // 30°
const AZIMUTH = (45 * Math.PI) / 180;   // 45°

const cosEl = Math.cos(ELEVATION);
const sinEl = Math.sin(ELEVATION);
const cosAz = Math.cos(AZIMUTH);
const sinAz = Math.sin(AZIMUTH);

interface Point3D { x: number; y: number; z: number }
interface Point2D { x: number; y: number }

/**
 * Project a 3D point to 2D screen coordinates using oblique parallel projection.
 * x,y,z are in [0,1] normalized space.
 */
function project(p: Point3D): Point2D {
  const x1 = p.x * cosAz - p.y * sinAz;
  const y1 = p.x * sinAz + p.y * cosAz;
  const screenX = x1;
  const screenY = -p.z * cosEl + y1 * sinEl;
  return { x: screenX, y: screenY };
}

interface Quad {
  corners2D: Point2D[];
  depth: number;
  loss: number;
}

/**
 * Render a 3D loss surface with gradient descent path.
 */
export function render3DSurface(
  container: HTMLElement,
  xx: number[][], yy: number[][], Z: number[][],
  pathX: number[], pathY: number[],
  xLabel: string, yLabel: string, title: string,
  width: number, height: number,
  snapshots?: TrainingSnapshot[]
): void {
  const resolution = Z.length;
  const MARGIN = { top: 30, right: 20, bottom: 40, left: 40 };
  const w = width - MARGIN.left - MARGIN.right;
  const h = height - MARGIN.top - MARGIN.bottom;

  // Normalize data ranges to [0,1]
  const xMin = xx[0][0], xMax = xx[0][resolution - 1];
  const yMin = yy[0][0], yMax = yy[resolution - 1][0];
  const zFlat = Z.flat();
  const [zMin, zMax] = d3.extent(zFlat) as [number, number];
  const zRange = zMax - zMin || 1;

  // Height scaling factor (how tall the surface appears)
  const zScale = 0.4;

  // Build quads for painter's algorithm
  const quads: Quad[] = [];
  for (let iy = 0; iy < resolution - 1; iy++) {
    for (let ix = 0; ix < resolution - 1; ix++) {
      const corners3D: Point3D[] = [
        { x: ix / (resolution - 1), y: iy / (resolution - 1), z: ((Z[iy][ix] - zMin) / zRange) * zScale },
        { x: (ix + 1) / (resolution - 1), y: iy / (resolution - 1), z: ((Z[iy][ix + 1] - zMin) / zRange) * zScale },
        { x: (ix + 1) / (resolution - 1), y: (iy + 1) / (resolution - 1), z: ((Z[iy + 1][ix + 1] - zMin) / zRange) * zScale },
        { x: ix / (resolution - 1), y: (iy + 1) / (resolution - 1), z: ((Z[iy + 1][ix] - zMin) / zRange) * zScale },
      ];
      const corners2D = corners3D.map(project);
      const avgZ = (Z[iy][ix] + Z[iy][ix + 1] + Z[iy + 1][ix + 1] + Z[iy + 1][ix]) / 4;
      // Depth = average y1 for sorting (distance from camera)
      const depth = corners3D.reduce((s, p) => s + (p.x * sinAz + p.y * cosAz), 0) / 4;
      quads.push({ corners2D, depth, loss: avgZ });
    }
  }

  // Sort back-to-front (painter's algorithm)
  quads.sort((a, b) => a.depth - b.depth);

  // Find screen bounds for fitting
  const allPoints = quads.flatMap((q) => q.corners2D);
  const sxMin = Math.min(...allPoints.map((p) => p.x));
  const sxMax = Math.max(...allPoints.map((p) => p.x));
  const syMin = Math.min(...allPoints.map((p) => p.y));
  const syMax = Math.max(...allPoints.map((p) => p.y));

  // Map screen coords to pixel coords
  const scaleX = w / (sxMax - sxMin);
  const scaleY = h / (syMax - syMin);
  const scale = Math.min(scaleX, scaleY) * 0.9;
  const offsetX = (w - (sxMax - sxMin) * scale) / 2;
  const offsetY = (h - (syMax - syMin) * scale) / 2;

  const toPixel = (p: Point2D): [number, number] => [
    (p.x - sxMin) * scale + offsetX,
    (syMax - p.y) * scale + offsetY,  // flip Y
  ];

  // Color scale (Inferno)
  const colorScale = d3.scaleSequential(d3.interpolateInferno).domain([zMax, zMin]);

  // Clear container
  d3.select(container).html("");
  container.style.position = "relative";
  container.style.width = `${width}px`;
  container.style.height = `${height}px`;

  // Canvas for surface
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.style.position = "absolute";
  canvas.style.left = `${MARGIN.left}px`;
  canvas.style.top = `${MARGIN.top}px`;
  container.appendChild(canvas);

  const ctx = canvas.getContext("2d")!;

  // Draw quads
  for (const quad of quads) {
    const pixels = quad.corners2D.map(toPixel);
    ctx.beginPath();
    ctx.moveTo(pixels[0][0], pixels[0][1]);
    for (let i = 1; i < pixels.length; i++) ctx.lineTo(pixels[i][0], pixels[i][1]);
    ctx.closePath();
    ctx.fillStyle = colorScale(quad.loss);
    ctx.globalAlpha = 0.7;
    ctx.fill();
    // Wireframe
    ctx.globalAlpha = 0.15;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // SVG overlay for path + labels
  const svg = d3.select(container)
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("position", "absolute")
    .style("left", "0")
    .style("top", "0")
    .style("pointer-events", "none");

  const g = svg.append("g")
    .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

  // Project path points onto surface
  const pathPixels: [number, number][] = pathX.map((px, i) => {
    const nx = (px - xMin) / (xMax - xMin || 1);
    const ny = (pathY[i] - yMin) / (yMax - yMin || 1);
    // Interpolate Z value for this point
    const gx = nx * (resolution - 1);
    const gy = ny * (resolution - 1);
    const ix0 = Math.min(Math.floor(gx), resolution - 2);
    const iy0 = Math.min(Math.floor(gy), resolution - 2);
    const fx = gx - ix0;
    const fy = gy - iy0;
    const z = (1 - fx) * (1 - fy) * Z[iy0][ix0]
            + fx * (1 - fy) * Z[iy0][ix0 + 1]
            + (1 - fx) * fy * Z[iy0 + 1][ix0]
            + fx * fy * Z[iy0 + 1][ix0 + 1];
    const nz = ((z - zMin) / zRange) * zScale;
    const p2d = project({ x: nx, y: ny, z: nz });
    return toPixel(p2d);
  });

  // Dashed path line
  if (pathPixels.length > 1) {
    g.append("path")
      .attr("d", d3.line()(pathPixels)!)
      .attr("fill", "none")
      .attr("stroke", "white")
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "4,3")
      .attr("opacity", 0.8);
  }

  // Path dots (make SVG interactive)
  svg.style("pointer-events", "all");

  const tooltip = createChartTooltip(container);

  g.selectAll(".path-dot-3d")
    .data(d3.range(pathPixels.length))
    .join("circle")
    .attr("class", "path-dot-3d")
    .attr("cx", (i) => pathPixels[i][0])
    .attr("cy", (i) => pathPixels[i][1])
    .attr("r", 3)
    .attr("fill", "white")
    .attr("opacity", 0.8)
    .attr("cursor", "crosshair")
    .style("pointer-events", "all")
    .on("mouseenter", (event: MouseEvent, idx: number) => {
      const snap = snapshots?.[idx];
      const loss = snap ? (snap.metrics["loss"] ?? snap.metrics[Object.keys(snap.metrics)[0]] ?? 0) : 0;
      tooltip.show(event.offsetX, event.offsetY,
        `<div class="tt-label">Step ${idx + 1}</div>` +
        `<div><span class="tt-dim">Loss:</span> <span class="tt-value">${fmt(loss)}</span></div>`
      );
    })
    .on("mousemove", (event: MouseEvent) => tooltip.show(event.offsetX, event.offsetY))
    .on("mouseleave", () => tooltip.hide());

  // End point with violet glow
  if (pathPixels.length > 0) {
    const last = pathPixels[pathPixels.length - 1];
    g.append("circle").attr("cx", last[0]).attr("cy", last[1]).attr("r", 6).attr("fill", COLORS.primary).attr("opacity", 0.3);
    g.append("circle").attr("cx", last[0]).attr("cy", last[1]).attr("r", 3).attr("fill", COLORS.primary);

    // Start point
    const first = pathPixels[0];
    g.append("circle").attr("cx", first[0]).attr("cy", first[1]).attr("r", 5).attr("fill", "yellow").attr("stroke", COLORS.axisText).attr("stroke-width", 1);
  }

  // Title
  svg.append("text")
    .attr("x", MARGIN.left + w / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .style("font-weight", "bold")
    .text(title);

  // Axis labels at projected axis endpoints
  const xAxisEnd = toPixel(project({ x: 1, y: 0, z: 0 }));
  const yAxisEnd = toPixel(project({ x: 0, y: 1, z: 0 }));
  const zAxisEnd = toPixel(project({ x: 0, y: 0, z: zScale }));

  g.append("text")
    .attr("x", xAxisEnd[0] + 5)
    .attr("y", xAxisEnd[1] + 15)
    .style("font-size", "10px")
    .style("fill", COLORS.labelText)
    .text(xLabel.length > 15 ? "w₁" : xLabel);

  g.append("text")
    .attr("x", yAxisEnd[0] - 5)
    .attr("y", yAxisEnd[1] + 15)
    .attr("text-anchor", "end")
    .style("font-size", "10px")
    .style("fill", COLORS.labelText)
    .text(yLabel.length > 15 ? "w₂" : yLabel);

  g.append("text")
    .attr("x", zAxisEnd[0] - 10)
    .attr("y", zAxisEnd[1])
    .attr("text-anchor", "end")
    .style("font-size", "10px")
    .style("fill", COLORS.labelText)
    .text("Loss");
}
