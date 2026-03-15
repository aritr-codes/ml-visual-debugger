import type { NarrativeFragment, ToneMode } from "./narrative-types.ts";

export function getTip(tone: ToneMode): NarrativeFragment {
  return {
    summary: tone === "beginner"
      ? "Did you know? Most ML models work best when features are on similar scales."
      : "Tip: Standardization (z-score) is preferred over min-max for algorithms sensitive to outliers.",
    detail: "",
    priority: 0,
    source: "tip",
  };
}
