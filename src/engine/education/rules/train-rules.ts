import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const ALGO_DESCRIPTIONS: Record<string, { beginner: string; student: string }> = {
  logistic_regression: {
    beginner: "Logistic Regression draws a boundary line to separate categories",
    student: "Logistic Regression: linear classifier with sigmoid output, trained via cross-entropy",
  },
  linear_regression: {
    beginner: "Linear Regression fits the best straight line through your data",
    student: "Linear Regression: OLS minimizing squared residuals",
  },
  decision_tree: {
    beginner: "Decision Tree asks yes/no questions to sort data into groups",
    student: "Decision Tree: recursive partitioning via Gini impurity / MSE",
  },
  random_forest: {
    beginner: "Random Forest asks many decision trees and takes a vote",
    student: "Random Forest: bagged ensemble of decorrelated trees",
  },
  knn: {
    beginner: "KNN predicts by looking at the closest examples in the training data",
    student: "KNN: lazy learner using Euclidean distance, K controls bias-variance",
  },
  mlp: {
    beginner: "Neural Network learns through layers of connected neurons",
    student: "MLP: multi-layer perceptron trained via backpropagation",
  },
  gradient_boosting: {
    beginner: "Gradient Boosting builds trees one by one, each fixing previous mistakes",
    student: "Gradient Boosting: sequential ensemble fitting negative gradients",
  },
  linear_svm: {
    beginner: "SVM finds the widest gap between classes",
    student: "Linear SVM: maximum-margin classifier with hinge loss",
  },
};

const noDataRule: NarrativeRule = (state, tone) => {
  if (state.hasData && state.targetColumn) return null;
  return tone === "beginner"
    ? {
        summary: "Load and configure data first, then come back to train",
        detail: "You need to upload a dataset and select a target column before training a model.",
        priority: 10,
        source: "template",
      }
    : {
        summary: "No data configured — load dataset and select target first",
        detail: "Training requires prepared data with a designated target variable.",
        priority: 10,
        source: "template",
      };
};

const trainingInProgressRule: NarrativeRule = (state, tone) => {
  if (!state.isTraining) return null;
  const pct = (state.trainingProgress * 100).toFixed(0);
  return tone === "beginner"
    ? {
        summary: `Your model is learning patterns from the data... ${pct}% complete`,
        detail: "The algorithm is adjusting its internal parameters to minimize prediction errors on the training data.",
        priority: 15,
        source: "rule",
      }
    : {
        summary: `Training in progress — ${pct}% epochs complete`,
        detail: "Model is optimizing parameters via the configured algorithm's training loop.",
        priority: 15,
        source: "rule",
      };
};

const algorithmSelectedRule: NarrativeRule = (state, tone) => {
  if (!state.hasData || !state.targetColumn || state.isTraining) return null;
  const desc = ALGO_DESCRIPTIONS[state.selectedAlgorithm];
  if (!desc) return null;
  const text = tone === "beginner" ? desc.beginner : desc.student;
  return {
    summary: text,
    detail:
      tone === "beginner"
        ? "Adjust the settings below or hit Train to see how it performs. You can always try different algorithms later."
        : "Configure hyperparameters and train. Compare results across algorithms via the History tab.",
    priority: 5,
    source: "rule",
  };
};

export const trainRules: NarrativeRule[] = [
  noDataRule,
  trainingInProgressRule,
  algorithmSelectedRule,
];

const earlyStopAnnotation: AnnotationRule = (state, tone) => {
  if (!state.earlyStopEnabled) return [];
  return [
    {
      type: "hint" as const,
      text:
        tone === "beginner"
          ? "Early stopping is on — training will stop if the model stops improving"
          : "Early stopping enabled — monitors validation loss with configured patience",
    },
  ];
};

const cvAnnotation: AnnotationRule = (state, tone) => {
  if (!state.cvEnabled) return [];
  return [
    {
      type: "hint" as const,
      text:
        tone === "beginner"
          ? "Cross-validation is on — your model will be tested multiple times for a more reliable score"
          : "K-fold CV enabled — expect K separate training runs for robust evaluation",
    },
  ];
};

export const trainAnnotations: AnnotationRule[] = [earlyStopAnnotation, cvAnnotation];
