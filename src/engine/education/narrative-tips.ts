import type { NarrativeFragment, ToneMode } from "./narrative-types.ts";

const BEGINNER_TIPS = [
  "Did you know? Most ML models work best when features are on similar scales. That's why we offer a 'Scale Features' option!",
  "Did you know? A model that memorizes training data (overfitting) will fail on new data. Early stopping helps prevent this.",
  "Did you know? Random Forest combines many decision trees to get a more reliable answer — like asking multiple experts.",
  "Did you know? The confusion matrix shows exactly which categories your model mixes up — not just overall accuracy.",
  "Did you know? SHAP values tell you how much each feature contributed to a specific prediction, not just overall importance.",
  "Did you know? K-Fold Cross-Validation tests your model multiple times on different data splits for a more reliable score.",
  "Did you know? Decision trees are easy to interpret but can overfit. Random forests fix this by averaging many trees.",
  "Did you know? A 95% accurate model might still be bad if 95% of your data is one class — always check class balance!",
  "Did you know? Learning rate controls how fast a model learns. Too fast = overshooting, too slow = never converging.",
  "Did you know? LIME explains individual predictions by building a simple model that mimics the complex one locally.",
  "Did you know? Counterfactual explanations answer 'what would need to change?' — great for actionable insights.",
  "Did you know? R² of 0.85 means your model explains 85% of the variation in the data. Higher is generally better.",
  "Did you know? KNN has no training phase — it just remembers all data and looks up neighbors at prediction time.",
  "Did you know? Gradient boosting builds trees sequentially, each one correcting the previous trees' mistakes.",
  "Did you know? SVM finds the widest possible gap between classes. Points on the edge of the gap are 'support vectors'.",
];

const STUDENT_TIPS = [
  "Tip: Standardization (z-score) is preferred over min-max for algorithms sensitive to outliers (SVM, KNN).",
  "Tip: Cross-validation gives a more robust generalization estimate than a single train/test split.",
  "Tip: SHAP values satisfy additivity — individual feature contributions sum to the difference from the baseline.",
  "Tip: For imbalanced datasets, F1-score or ROC-AUC are better metrics than raw accuracy.",
  "Tip: Early stopping monitors validation loss with a patience parameter to avoid overfitting iterative models.",
  "Tip: LIME's fidelity (R²) tells you how well the local linear model approximates the original model nearby.",
  "Tip: Random Forest uses bootstrap aggregation (bagging) — each tree trains on a random sample with replacement.",
  "Tip: Gradient boosting's learning rate shrinks each tree's contribution, trading more trees for lower variance.",
  "Tip: The confusion matrix diagonal gives per-class accuracy; off-diagonal reveals systematic misclassifications.",
  "Tip: Counterfactual explanations find the minimal perturbation to flip a prediction — useful for recourse analysis.",
  "Tip: KNN's K controls bias-variance: small K = low bias/high variance, large K = high bias/low variance.",
  "Tip: Linear SVM's C parameter trades off margin width (generalization) vs. classification accuracy (training fit).",
  "Tip: MLP universal approximation holds for single hidden layers, but deeper networks often learn better representations.",
  "Tip: Residual plots should show random scatter. Patterns indicate systematic errors or violated assumptions.",
  "Tip: ROC-AUC is threshold-independent — it measures ranking quality, not calibration.",
];

let beginnerIdx = 0;
let studentIdx = 0;

export function getTip(tone: ToneMode): NarrativeFragment {
  const pool = tone === "beginner" ? BEGINNER_TIPS : STUDENT_TIPS;
  const idx = tone === "beginner" ? beginnerIdx : studentIdx;
  const text = pool[idx % pool.length];

  if (tone === "beginner") {
    beginnerIdx = (beginnerIdx + 1) % pool.length;
  } else {
    studentIdx = (studentIdx + 1) % pool.length;
  }

  return {
    summary: text,
    detail: "",
    priority: 0,
    source: "tip",
  };
}
