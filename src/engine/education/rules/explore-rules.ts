import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const noDataRule: NarrativeRule = (state, tone) => {
  if (state.hasData) return null;
  return tone === "beginner"
    ? { summary: "Load data first to explore patterns and distributions", detail: "The Explore tab shows histograms, scatter plots, and correlations to help you understand your data before training.", priority: 10, source: "template" }
    : { summary: "No data — upload or select sample to begin EDA", detail: "Exploratory data analysis reveals distributions, correlations, and outliers.", priority: 10, source: "template" };
};

const dataReadyRule: NarrativeRule = (state, tone) => {
  if (!state.hasData || !state.targetColumn) return null;
  return tone === "beginner"
    ? { summary: `Explore how your ${state.featureCount} features relate to "${state.targetColumn}"`, detail: "Look for features that clearly separate classes (classification) or correlate with the target (regression). Strong patterns here usually mean better models.", priority: 5, source: "rule" }
    : { summary: `EDA: ${state.featureCount} features, target="${state.targetColumn}"`, detail: "Check distributions for skewness, correlations for multicollinearity, scatter plots for non-linear relationships.", priority: 5, source: "rule" };
};

const insightRule: NarrativeRule = (state) => {
  if (!state.topInsight) return null;
  return {
    summary: `Key finding: ${state.topInsight.badge}`,
    detail: state.topInsight.detail,
    priority: 3,
    source: "rule",
  };
};

export const exploreRules: NarrativeRule[] = [noDataRule, dataReadyRule, insightRule];
export const exploreAnnotations: AnnotationRule[] = [];
