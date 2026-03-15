import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const noResultRule: NarrativeRule = (state, tone) => {
  if (state.hasResult) return null;
  return tone === "beginner"
    ? {
        summary: "Train a model first to see how well it performs",
        detail: "Once you train a model, this tab shows metrics, charts, and detailed analysis of predictions.",
        priority: 10,
        source: "template",
      }
    : {
        summary: "No results — run training first",
        detail: "Train a model to generate evaluation metrics and visualizations.",
        priority: 10,
        source: "template",
      };
};

const classificationResultRule: NarrativeRule = (state, tone) => {
  if (!state.hasResult || state.taskType !== "classification" || !state.currentMetrics) return null;
  const acc = state.currentMetrics.accuracy;
  const f1 = state.currentMetrics.f1;
  if (acc == null) return null;

  const accPct = (acc * 100).toFixed(1);

  if (tone === "beginner") {
    let quality = "";
    let advice = "";
    if (acc > 0.9) {
      quality = "excellent";
      advice = "But watch out — if your classes are imbalanced, high accuracy can be misleading. Check the confusion matrix to see if it does well on all classes.";
    } else if (acc > 0.75) {
      quality = "decent";
      advice = "There's room for improvement. Try a different algorithm, tune hyperparameters, or check if the data has enough signal.";
    } else {
      quality = "struggling";
      advice = "The model is having trouble finding patterns. Try more features, a different algorithm, or check if the data is clean and the target is well-defined.";
    }
    return {
      summary: `Your model correctly predicts ${accPct}% of cases — that's ${quality}!`,
      detail: advice,
      priority: 10,
      source: "rule",
    };
  }

  return {
    summary: `Accuracy: ${accPct}%, F1: ${f1 != null ? (f1 * 100).toFixed(1) + "%" : "N/A"} — on held-out test set`,
    detail: "Check per-class metrics via confusion matrix. For imbalanced data, prefer F1 or ROC-AUC.",
    priority: 10,
    source: "rule",
  };
};

const regressionResultRule: NarrativeRule = (state, tone) => {
  if (!state.hasResult || state.taskType !== "regression" || !state.currentMetrics) return null;
  const { r2, rmse } = state.currentMetrics;
  if (r2 == null || rmse == null) return null;

  if (tone === "beginner") {
    const r2Pct = (r2 * 100).toFixed(0);
    let quality = "";
    if (r2 > 0.85) quality = "The model explains most of the variation — great fit!";
    else if (r2 > 0.6) quality = "The model captures some patterns but there's room to improve.";
    else quality = "The model is struggling to find strong patterns in the data.";
    return {
      summary: `Your model explains ${r2Pct}% of the data's variation (R²). Predictions are off by ~${rmse.toFixed(2)} on average`,
      detail: quality,
      priority: 10,
      source: "rule",
    };
  }

  return {
    summary: `R²=${r2.toFixed(3)}, RMSE=${rmse.toFixed(3)} on test set`,
    detail: "Check residual distribution for heteroscedasticity. Patterns in residuals indicate model misspecification.",
    priority: 10,
    source: "rule",
  };
};

const cvResultRule: NarrativeRule = (state, tone) => {
  if (!state.cvResult) return null;
  const mean = state.cvResult.meanMetrics;
  const std = state.cvResult.stdMetrics;
  const primaryKey = state.taskType === "classification" ? "accuracy" : "r2";
  const val = mean[primaryKey];
  const sd = std[primaryKey];
  if (val == null || sd == null) return null;

  return tone === "beginner"
    ? {
        summary: `Cross-validation averaged ${(val * 100).toFixed(1)}% across folds — more reliable than a single test`,
        detail: `The model was tested on ${state.cvResult.foldMetrics.length} different data splits. The ±${(sd * 100).toFixed(1)}% variation shows how stable the model is.`,
        priority: 8,
        source: "rule",
      }
    : {
        summary: `CV: ${primaryKey}=${(val * 100).toFixed(1)}%±${(sd * 100).toFixed(1)}% across ${state.cvResult.foldMetrics.length} folds`,
        detail: `Low std indicates stable generalization. Best fold: #${state.cvResult.bestFoldIndex + 1}.`,
        priority: 8,
        source: "rule",
      };
};

export const resultsRules: NarrativeRule[] = [
  noResultRule,
  classificationResultRule,
  regressionResultRule,
  cvResultRule,
];

const metricBadgeAnnotation: AnnotationRule = (state, tone) => {
  if (!state.hasResult || !state.currentMetrics) return [];
  const annotations: { type: "badge"; text: string; variant: "green" | "amber" | "red" }[] = [];

  if (state.taskType === "classification") {
    const acc = state.currentMetrics.accuracy;
    if (acc != null) {
      if (acc > 0.9) annotations.push({ type: "badge", text: tone === "beginner" ? "Excellent!" : "Strong", variant: "green" });
      else if (acc > 0.75) annotations.push({ type: "badge", text: tone === "beginner" ? "Decent" : "Moderate", variant: "amber" });
      else annotations.push({ type: "badge", text: tone === "beginner" ? "Needs work" : "Low", variant: "red" });
    }
  } else {
    const r2 = state.currentMetrics.r2;
    if (r2 != null) {
      if (r2 > 0.85) annotations.push({ type: "badge", text: tone === "beginner" ? "Great fit!" : "High R²", variant: "green" });
      else if (r2 > 0.6) annotations.push({ type: "badge", text: tone === "beginner" ? "Okay fit" : "Moderate R²", variant: "amber" });
      else annotations.push({ type: "badge", text: tone === "beginner" ? "Weak fit" : "Low R²", variant: "red" });
    }
  }

  return annotations;
};

export const resultsAnnotations: AnnotationRule[] = [metricBadgeAnnotation];
