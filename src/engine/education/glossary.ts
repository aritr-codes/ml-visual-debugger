/**
 * Educational glossary: 25 ML concepts × 3 explanation levels.
 * Levels: beginner (intuitive analogy), intermediate (technical summary), advanced (mathematical detail).
 */

export interface GlossaryEntry {
  id: string;
  term: string;
  category: "algorithm" | "metric" | "concept" | "technique" | "preprocessing";
  levels: {
    beginner: string;
    intermediate: string;
    advanced: string;
  };
}

export type GlossaryLevel = "beginner" | "intermediate" | "advanced";

export const GLOSSARY: GlossaryEntry[] = [
  // ── Algorithms ──────────────────────────────────────────────────────────────
  {
    id: "linear_regression",
    term: "Linear Regression",
    category: "algorithm",
    levels: {
      beginner:
        "Draws the best straight line through your data points, like fitting a ruler to a scatter plot. Used to predict a number (e.g., house price from size).",
      intermediate:
        "Finds the line (or hyperplane) y = Xw + b that minimizes the sum of squared differences between predicted and actual values. Trained via ordinary least squares or gradient descent.",
      advanced:
        "Minimizes L(w) = (1/2n)||Xw − y||² via closed-form w* = (XᵀX)⁻¹Xᵀy or iterative SGD update wₜ₊₁ = wₜ − η∇L. Assumes linear relationship, homoscedastic Gaussian noise, and independent observations.",
    },
  },
  {
    id: "logistic_regression",
    term: "Logistic Regression",
    category: "algorithm",
    levels: {
      beginner:
        "Like linear regression, but for yes/no questions. It draws a boundary and tells you the probability of being on each side.",
      intermediate:
        "Applies a sigmoid function σ(z) = 1/(1+e⁻ᶻ) to a linear combination of features, outputting probabilities. Trained by minimizing binary cross-entropy loss.",
      advanced:
        "Models P(y=1|x) = σ(wᵀx + b). Minimizes L = −(1/n)Σ[yᵢlog(ŷᵢ) + (1−yᵢ)log(1−ŷᵢ)] via SGD. The decision boundary is the hyperplane wᵀx + b = 0. Convex loss guarantees global optimum.",
    },
  },
  {
    id: "svm",
    term: "Support Vector Machine",
    category: "algorithm",
    levels: {
      beginner:
        "Finds the widest possible \"street\" between two groups of data points. The points closest to the street are called support vectors.",
      intermediate:
        "Finds the maximum-margin hyperplane separating classes. Uses hinge loss and regularization. Only the support vectors (points on or inside the margin) affect the solution.",
      advanced:
        "Minimizes L = (1/n)Σmax(0, 1 − yᵢ(wᵀxᵢ + b)) + λ||w||². The margin width is 2/||w||. Solved via subgradient descent: ∂L/∂w = λw − yᵢxᵢ when yᵢ(wᵀxᵢ+b) < 1, else λw.",
    },
  },
  {
    id: "decision_tree",
    term: "Decision Tree",
    category: "algorithm",
    levels: {
      beginner:
        "A flowchart of yes/no questions about your data. Each question splits the data into two groups until you reach a prediction at the bottom.",
      intermediate:
        "Recursively partitions feature space by choosing the split (feature + threshold) that maximizes information gain (or minimizes Gini impurity / MSE). Depth controls complexity.",
      advanced:
        "CART algorithm: at each node, finds argmin_{j,t} [Impurity(left) + Impurity(right)]. Gini = 1 − Σpₖ². For regression, impurity = variance. Pruning via max_depth or min_samples prevents overfitting.",
    },
  },
  {
    id: "random_forest",
    term: "Random Forest",
    category: "algorithm",
    levels: {
      beginner:
        "Builds many decision trees, each looking at a random subset of data. The final answer is the vote of all trees — the \"wisdom of the crowd.\"",
      intermediate:
        "An ensemble of decision trees trained on bootstrap samples (bagging). Each split considers a random subset of features. Reduces variance while maintaining low bias.",
      advanced:
        "Generates B trees, each on a bootstrap sample of size n. At each split, considers m = √p features (classification) or m = p/3 (regression). Prediction: majority vote or mean. OOB error estimates generalization without a test set.",
    },
  },
  {
    id: "gradient_boosting",
    term: "Gradient Boosting",
    category: "algorithm",
    levels: {
      beginner:
        "Builds trees one at a time, where each new tree tries to fix the mistakes of all previous trees combined. Like a team where each member corrects the others' errors.",
      intermediate:
        "Sequential ensemble: each tree fits the negative gradient (residuals) of the loss from the current ensemble. A learning rate shrinks each tree's contribution to prevent overfitting.",
      advanced:
        "At stage m: compute pseudo-residuals rᵢₘ = −∂L(yᵢ,F(xᵢ))/∂F(xᵢ), fit tree hₘ to rᵢₘ, update Fₘ(x) = Fₘ₋₁(x) + η·hₘ(x). For MSE loss, residuals are simply yᵢ − Fₘ₋₁(xᵢ). For log-loss, residuals are yᵢ − σ(Fₘ₋₁(xᵢ)).",
    },
  },
  {
    id: "mlp",
    term: "Neural Network (MLP)",
    category: "algorithm",
    levels: {
      beginner:
        "Layers of connected \"neurons\" that learn patterns. Data flows in, gets transformed through hidden layers, and a prediction comes out. Like a chain of simple decisions.",
      intermediate:
        "Multi-layer perceptron: alternating linear transformations and nonlinear activations. Trained via backpropagation — computing gradients layer by layer from output to input.",
      advanced:
        "Forward pass: aˡ = σ(Wˡaˡ⁻¹ + bˡ). Loss L = f(aᴸ, y). Backprop: δˡ = (Wˡ⁺¹)ᵀδˡ⁺¹ ⊙ σ'(zˡ). Weight update: Wˡ ← Wˡ − η·δˡ(aˡ⁻¹)ᵀ. Universal approximation theorem guarantees a sufficiently wide single hidden layer can approximate any continuous function.",
    },
  },
  {
    id: "knn",
    term: "K-Nearest Neighbors",
    category: "algorithm",
    levels: {
      beginner:
        "To classify a new point, look at its K closest neighbors and go with the majority vote. Like asking your nearest neighbors for advice.",
      intermediate:
        "Lazy learner: stores training data, predicts by finding K nearest points (Euclidean distance) and taking majority vote (classification) or mean (regression). K controls bias-variance tradeoff.",
      advanced:
        "ŷ = (1/K)Σᵢ∈N_K(x) yᵢ where N_K(x) = K-argmin_j ||x − xⱼ||₂. Time complexity O(nd) per query. Small K → low bias, high variance; large K → high bias, low variance. Feature scaling is critical since distance is scale-dependent.",
    },
  },

  // ── Metrics ─────────────────────────────────────────────────────────────────
  {
    id: "accuracy",
    term: "Accuracy",
    category: "metric",
    levels: {
      beginner:
        "The percentage of predictions that are correct. If you got 90 out of 100 right, accuracy is 90%.",
      intermediate:
        "Accuracy = correct predictions / total predictions. Can be misleading with imbalanced classes — a 99% accurate model might just predict the majority class.",
      advanced:
        "Acc = (TP + TN) / (TP + TN + FP + FN). For multiclass: micro-average counts all correct predictions. Macro-average computes per-class accuracy and averages. Not suitable when class priors differ significantly.",
    },
  },
  {
    id: "precision_recall",
    term: "Precision & Recall",
    category: "metric",
    levels: {
      beginner:
        "Precision: of all the things you said \"yes\" to, how many were actually yes? Recall: of all the actual \"yes\" cases, how many did you catch?",
      intermediate:
        "Precision = TP / (TP + FP) — how many positive predictions are correct. Recall = TP / (TP + FN) — how many actual positives are found. There is typically a tradeoff between the two.",
      advanced:
        "P = TP/(TP+FP), R = TP/(TP+FN). F1 = 2PR/(P+R) is the harmonic mean. For multiclass: macro-average treats all classes equally; weighted-average weights by class support. The precision-recall curve summarizes the tradeoff across thresholds.",
    },
  },
  {
    id: "r_squared",
    term: "R² (Coefficient of Determination)",
    category: "metric",
    levels: {
      beginner:
        "How much of the data's variation your model explains, from 0% to 100%. An R² of 0.85 means your model explains 85% of the pattern.",
      intermediate:
        "R² = 1 − (sum of squared residuals / total sum of squares). R² = 1 is perfect; R² = 0 means the model is no better than predicting the mean. Can be negative for very poor models.",
      advanced:
        "R² = 1 − SS_res/SS_tot where SS_res = Σ(yᵢ − ŷᵢ)² and SS_tot = Σ(yᵢ − ȳ)². Adjusted R² = 1 − (1−R²)(n−1)/(n−p−1) penalizes extra features. R² < 0 when the model is worse than a constant predictor.",
    },
  },
  {
    id: "rmse",
    term: "RMSE (Root Mean Squared Error)",
    category: "metric",
    levels: {
      beginner:
        "The average amount your predictions are off, in the same units as your data. An RMSE of 5 means predictions are typically about 5 units away from the truth.",
      intermediate:
        "RMSE = √(mean of squared errors). Penalizes large errors more than small ones due to squaring. Lower is better. Compare to MAE which treats all errors equally.",
      advanced:
        "RMSE = √((1/n)Σ(yᵢ − ŷᵢ)²). Relates to MSE as RMSE = √MSE. More sensitive to outliers than MAE due to quadratic penalty. Under Gaussian noise assumption, minimizing MSE is equivalent to maximum likelihood estimation.",
    },
  },
  {
    id: "roc_auc",
    term: "ROC Curve & AUC",
    category: "metric",
    levels: {
      beginner:
        "A graph showing the tradeoff between catching true positives and avoiding false alarms. AUC (area under the curve) summarizes this — 1.0 is perfect, 0.5 is random guessing.",
      intermediate:
        "ROC plots True Positive Rate vs False Positive Rate at every classification threshold. AUC = probability that the model ranks a random positive higher than a random negative. Threshold-independent metric.",
      advanced:
        "TPR = TP/(TP+FN), FPR = FP/(FP+TN). AUC = ∫₀¹ TPR(FPR) dFPR. Equivalent to the Wilcoxon-Mann-Whitney statistic. For multiclass: one-vs-rest (OVR) computes per-class ROC and averages. AUC is invariant to class prior and score calibration.",
    },
  },
  {
    id: "confusion_matrix",
    term: "Confusion Matrix",
    category: "metric",
    levels: {
      beginner:
        "A table that shows where your model gets confused — which categories it mixes up. The diagonal shows correct predictions; off-diagonal shows mistakes.",
      intermediate:
        "An N×N matrix where entry (i,j) counts samples with true label i predicted as j. Diagonal = correct. Derives TP, TN, FP, FN for each class. Essential for understanding per-class performance.",
      advanced:
        "C[i,j] = |{x : ŷ(x)=j, y(x)=i}|. Normalizing by row gives recall per class; by column gives precision per class. For binary: C = [[TN,FP],[FN,TP]]. Cohen's kappa κ = (acc − p_e)/(1 − p_e) corrects for chance agreement.",
    },
  },

  // ── Core Concepts ──────────────────────────────────────────────────────────
  {
    id: "overfitting",
    term: "Overfitting",
    category: "concept",
    levels: {
      beginner:
        "When your model memorizes the training data instead of learning the pattern. Like memorizing answers for a test instead of understanding the subject — fails on new questions.",
      intermediate:
        "The model has too much capacity relative to the training data, capturing noise as if it were signal. Training accuracy is high but test accuracy is low. Solutions: more data, regularization, simpler model.",
      advanced:
        "The model minimizes training loss but has high generalization error. Bias-variance decomposition: E[(y − ŷ)²] = Bias² + Variance + Noise. Overfitting = low bias, high variance. Regularization adds λ·R(w) to the loss, effectively constraining the hypothesis space.",
    },
  },
  {
    id: "bias_variance",
    term: "Bias-Variance Tradeoff",
    category: "concept",
    levels: {
      beginner:
        "Bias: your model is too simple and misses the pattern. Variance: your model is too complex and sees patterns in noise. You need to find the sweet spot in between.",
      intermediate:
        "Bias = error from wrong assumptions (underfitting). Variance = error from sensitivity to training data fluctuations (overfitting). Total error = bias² + variance + irreducible noise. Model complexity controls the tradeoff.",
      advanced:
        "For estimator ŷ: E[(y − ŷ)²] = [E(ŷ) − f(x)]² + E[(ŷ − E(ŷ))²] + σ². First term is bias², second is variance. Linear models have high bias, low variance. Deep trees have low bias, high variance. Regularization parameter λ controls the tradeoff.",
    },
  },
  {
    id: "gradient_descent",
    term: "Gradient Descent",
    category: "concept",
    levels: {
      beginner:
        "Imagine standing on a hilly landscape in fog. You feel the slope under your feet and take a step downhill. Repeat until you reach the bottom — that's how the model finds the best parameters.",
      intermediate:
        "Iteratively updates parameters in the direction of steepest loss decrease: w ← w − η·∇L. Learning rate η controls step size. Variants: batch (all data), SGD (one sample), mini-batch (subset).",
      advanced:
        "Update rule: wₜ₊₁ = wₜ − η∇L(wₜ). Convergence for convex L: O(1/T) for SGD, O(1/T²) with momentum. Adam combines momentum and adaptive learning rates: mₜ = β₁mₜ₋₁ + (1−β₁)gₜ, vₜ = β₂vₜ₋₁ + (1−β₂)gₜ². For non-convex losses, converges to local minima or saddle points.",
    },
  },
  {
    id: "learning_rate",
    term: "Learning Rate",
    category: "concept",
    levels: {
      beginner:
        "How big a step the model takes when learning. Too big and it overshoots; too small and it takes forever. Like adjusting your stride when walking downhill.",
      intermediate:
        "Hyperparameter η that scales gradient updates. Too high causes divergence (loss oscillates or increases). Too low causes slow convergence. Common practice: start at 0.01 or 0.001, use schedules or adaptive methods.",
      advanced:
        "For convergence of GD on L-smooth convex functions, require η < 2/L where L is the Lipschitz constant of ∇f. Adaptive methods (Adam, RMSProp) maintain per-parameter learning rates. Learning rate warmup prevents early instability in deep networks.",
    },
  },
  {
    id: "regularization",
    term: "Regularization",
    category: "concept",
    levels: {
      beginner:
        "A penalty that keeps the model simple, like a rule that says \"don't make any single factor too important.\" Prevents the model from memorizing noise.",
      intermediate:
        "Adds a penalty term to the loss: L_total = L_data + λ·R(w). L1 (lasso) uses |w| and encourages sparsity. L2 (ridge) uses w² and shrinks weights. λ controls regularization strength.",
      advanced:
        "L1: L + λΣ|wⱼ| — subdifferential includes 0, promoting exact zeros (feature selection). L2: L + λΣwⱼ² — equivalent to MAP estimation with Gaussian prior N(0, 1/(2λ)). Elastic net combines both: αL1 + (1−α)L2. Cross-validation selects optimal λ.",
    },
  },

  // ── Techniques ─────────────────────────────────────────────────────────────
  {
    id: "cross_validation",
    term: "Cross-Validation",
    category: "technique",
    levels: {
      beginner:
        "Instead of one train/test split, divide data into K parts. Train on K-1 parts, test on the remaining one. Rotate and average — gives a more reliable estimate of model quality.",
      intermediate:
        "K-fold CV: split data into K folds, train K models each leaving one fold out for validation. Average the K scores. Reduces variance of performance estimate. Stratified CV maintains class proportions.",
      advanced:
        "K-fold CV estimate: CVₖ = (1/K)Σₖ L(f₋ₖ, Dₖ). Bias-variance tradeoff in K: leave-one-out (K=n) has low bias but high variance; K=5 or 10 balances both. Nested CV uses outer loop for model evaluation and inner loop for hyperparameter selection to avoid optimistic bias.",
    },
  },
  {
    id: "feature_scaling",
    term: "Feature Scaling",
    category: "preprocessing",
    levels: {
      beginner:
        "Making all features use similar number ranges. Without scaling, a feature measured in thousands (like salary) would dominate one measured in single digits (like bedrooms).",
      intermediate:
        "Standardization: z = (x − μ) / σ (zero mean, unit variance). Min-max: x' = (x − min) / (max − min) (scales to [0,1]). Essential for distance-based and gradient-based algorithms. Tree-based methods are scale-invariant.",
      advanced:
        "Standardization assumes approximately Gaussian features. Robust scaling uses median and IQR: z = (x − median) / IQR. Fit scaler on training data only, apply same transform to test data to prevent data leakage. For SGD: scaling ensures isotropic loss landscape, improving convergence rate.",
    },
  },
  {
    id: "train_test_split",
    term: "Train/Test Split",
    category: "preprocessing",
    levels: {
      beginner:
        "Split your data into two piles: one to teach the model (training), one to test it (testing). Like studying from one set of flashcards, then testing yourself with a different set.",
      intermediate:
        "Typically 70-80% for training, 20-30% for testing. Random split with stratification (preserving class proportions). Never use test data during training — it should simulate unseen real-world data.",
      advanced:
        "Stratified splitting preserves P(y=k) in both sets. For time series, use temporal split (no shuffling). Validation set (or CV on training set) tunes hyperparameters; test set provides final unbiased estimate. Data leakage occurs when test information influences training (e.g., fitting scaler on all data).",
    },
  },

  // ── Explainability ─────────────────────────────────────────────────────────
  {
    id: "shap",
    term: "SHAP Values",
    category: "technique",
    levels: {
      beginner:
        "Explains each prediction by showing how much each feature pushed the prediction up or down from the average. Like splitting a restaurant bill fairly based on what each person ordered.",
      intermediate:
        "Based on Shapley values from game theory. For each feature, computes its average marginal contribution across all possible feature coalitions. Additive: base_value + Σ SHAP_values = prediction.",
      advanced:
        "φᵢ = Σ_{S⊆N\\{i}} [|S|!(|N|−|S|−1)!/|N|!] · [f(S∪{i}) − f(S)]. Kernel SHAP approximates via weighted linear regression on binary coalition masks with SHAP kernel weights πₓ(z') = (|N|−1) / [C(|N|,|z'|)·|z'|·(|N|−|z'|)]. Satisfies efficiency, symmetry, dummy, and linearity axioms.",
    },
  },
  {
    id: "lime",
    term: "LIME",
    category: "technique",
    levels: {
      beginner:
        "Explains a single prediction by creating a simpler model that behaves the same way in the neighborhood of that data point. Like zooming in until a curvy line looks straight.",
      intermediate:
        "Generates perturbed samples around the instance, gets model predictions, and fits a weighted linear model (weighted by proximity). The linear model's coefficients explain the local behavior of the complex model.",
      advanced:
        "ξ = argmin_{g∈G} L(f, g, πₓ) + Ω(g), where L measures how faithfully g approximates f near x, πₓ(z) = exp(−D(x,z)²/σ²) is the proximity kernel, and Ω(g) penalizes complexity. Typically G is the class of linear models with K non-zero weights.",
    },
  },
  {
    id: "counterfactual",
    term: "Counterfactual Explanation",
    category: "technique",
    levels: {
      beginner:
        "Answers \"what would need to change for the prediction to be different?\" For example: \"If your income were $5K higher, the loan would be approved.\"",
      intermediate:
        "Finds the smallest change to an input that flips the model's prediction. Searches the feature space for the nearest point with a different predicted class or a sufficiently different predicted value.",
      advanced:
        "Finds x' = argmin_{x'} d(x, x') subject to f(x') ≠ f(x). Distance d is often weighted by feature importance or inverse median absolute deviation. Multiple valid counterfactuals may exist; diverse counterfactual sets provide more actionable explanations.",
    },
  },
];

/** Look up a glossary entry by its ID. */
export function getGlossaryEntry(id: string): GlossaryEntry | undefined {
  return GLOSSARY.find((e) => e.id === id);
}

/** Search glossary by term or keyword. */
export function searchGlossary(query: string): GlossaryEntry[] {
  const q = query.toLowerCase();
  return GLOSSARY.filter(
    (e) =>
      e.term.toLowerCase().includes(q) ||
      e.id.includes(q) ||
      e.levels.beginner.toLowerCase().includes(q) ||
      e.levels.intermediate.toLowerCase().includes(q)
  );
}

/** Get all entries in a category. */
export function getByCategory(
  category: GlossaryEntry["category"]
): GlossaryEntry[] {
  return GLOSSARY.filter((e) => e.category === category);
}
