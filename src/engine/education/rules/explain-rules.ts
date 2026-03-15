import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const noResultRule: NarrativeRule = (state, tone) => {
  if (state.hasResult) return null;
  return tone === "beginner"
    ? { summary: "Train a model first, then come here to understand why it makes each prediction", detail: "SHAP, LIME, and Counterfactual explanations reveal the reasoning behind individual predictions — making the model transparent.", priority: 10, source: "template" }
    : { summary: "No model to explain — train first", detail: "Post-hoc explanation methods (SHAP, LIME, Counterfactual) require a trained model.", priority: 10, source: "template" };
};

const hasResultRule: NarrativeRule = (state, tone) => {
  if (!state.hasResult) return null;
  return tone === "beginner"
    ? { summary: "Explore why your model makes each prediction using SHAP, LIME, or Counterfactual explanations", detail: "SHAP shows which features pushed a prediction up or down. LIME builds a simpler model to explain locally. Counterfactual shows what would need to change to flip a prediction.", priority: 5, source: "rule" }
    : { summary: "Model explanation: SHAP (Shapley attribution), LIME (local linear approximation), Counterfactual (minimal perturbation)", detail: "Select an instance to compute explanations. Compare methods for robust interpretability insights.", priority: 5, source: "rule" };
};

export const explainRules: NarrativeRule[] = [noResultRule, hasResultRule];
export const explainAnnotations: AnnotationRule[] = [];
