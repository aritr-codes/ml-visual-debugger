export interface ChartTooltip {
  show(x: number, y: number, html?: string): void;
  hide(): void;
  destroy(): void;
}

export function createChartTooltip(container: HTMLElement): ChartTooltip {
  // Ensure container is positioned for absolute children
  const style = getComputedStyle(container);
  if (style.position === "static") {
    container.style.position = "relative";
  }

  const el = document.createElement("div");
  el.className = "chart-tooltip";
  container.appendChild(el);

  let lastHtml = "";

  return {
    show(x: number, y: number, html?: string) {
      if (html !== undefined) {
        lastHtml = html;
        el.innerHTML = html;
      } else {
        el.innerHTML = lastHtml;
      }

      // Position with edge detection
      const containerRect = container.getBoundingClientRect();
      const tooltipWidth = el.offsetWidth || 200;
      const tooltipHeight = el.offsetHeight || 60;

      let left = x + 12;
      let top = y - tooltipHeight - 8;

      // Flip right if overflow
      if (left + tooltipWidth > containerRect.width) {
        left = x - tooltipWidth - 12;
      }
      // Flip below if overflow top
      if (top < 0) {
        top = y + 16;
      }

      el.style.left = `${Math.max(0, left)}px`;
      el.style.top = `${Math.max(0, top)}px`;
      el.classList.add("visible");
    },
    hide() {
      el.classList.remove("visible");
    },
    destroy() {
      el.remove();
    },
  };
}

/** Format a number for tooltip display */
export function fmt(n: number, decimals = 3): string {
  if (Number.isInteger(n)) return n.toString();
  return n.toFixed(decimals);
}

/** Append an educational note to tooltip HTML when tutorialMode is active */
export function eduNote(tutorialMode: boolean, note: string): string {
  if (!tutorialMode) return "";
  return `<div class="tt-dim" style="margin-top: 4px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 4px;">${note}</div>`;
}
