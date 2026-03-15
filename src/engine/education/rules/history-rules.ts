import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const emptyHistoryRule: NarrativeRule = (state, tone) => {
  if (state.runCount > 0) return null;
  return tone === "beginner"
    ? { summary: "Your training runs will appear here for comparison — try different algorithms!", detail: "Each time you train a model, it's saved here. Compare metrics side by side to find the best approach for your data.", priority: 5, source: "template" }
    : { summary: "Run history empty — complete training runs to compare", detail: "Up to 10 runs are stored. Compare algorithms and hyperparameter configurations.", priority: 5, source: "template" };
};

const hasRunsRule: NarrativeRule = (state, tone) => {
  if (state.runCount === 0) return null;
  return tone === "beginner"
    ? { summary: `You've tried ${state.runCount} model${state.runCount > 1 ? "s" : ""} — compare them below to find the best one`, detail: "Look at the radar chart to see which model does best across all metrics. The loss overlay shows how each model trained over time.", priority: 5, source: "rule" }
    : { summary: `${state.runCount} run${state.runCount > 1 ? "s" : ""} recorded — compare metrics and training dynamics`, detail: "Use radar chart for multi-metric comparison. Loss overlay reveals convergence differences.", priority: 5, source: "rule" };
};

export const historyRules: NarrativeRule[] = [emptyHistoryRule, hasRunsRule];
export const historyAnnotations: AnnotationRule[] = [];
