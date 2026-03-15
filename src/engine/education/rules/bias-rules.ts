import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const noResultRule: NarrativeRule = (state, tone) => {
  if (state.hasResult) return null;
  return tone === "beginner"
    ? { summary: "Train a model first, then check if it treats all groups fairly", detail: "Bias analysis reveals whether your model performs differently for different groups — an important ethical consideration.", priority: 10, source: "template" }
    : { summary: "No model to audit — train first", detail: "Fairness analysis requires a trained model. Select a sensitive feature to compute disparity metrics.", priority: 10, source: "template" };
};

const hasResultRule: NarrativeRule = (state, tone) => {
  if (!state.hasResult) return null;
  return tone === "beginner"
    ? { summary: "Select a sensitive feature (like gender or age group) to check if your model treats groups equally", detail: "The analysis compares accuracy, prediction rates, and error rates across groups. Large differences may indicate unfair bias in the model.", priority: 5, source: "rule" }
    : { summary: "Configure protected attribute for fairness analysis — computes demographic parity and equalized odds", detail: "Compare group-level metrics to identify systematic disparities. DI ratio outside 0.8–1.2 indicates potential unfairness.", priority: 5, source: "rule" };
};

export const biasRules: NarrativeRule[] = [noResultRule, hasResultRule];
export const biasAnnotations: AnnotationRule[] = [];
