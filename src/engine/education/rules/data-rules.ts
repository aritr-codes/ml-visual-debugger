import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const noDataRule: NarrativeRule = (state, tone) => {
  if (state.hasData) return null;
  return tone === "beginner"
    ? {
        summary: "Start by loading a CSV file or picking a sample dataset below",
        detail: "A CSV (comma-separated values) file is a simple spreadsheet format. Each row is one example, each column is a feature. The model will learn patterns from these examples.",
        priority: 10,
        source: "template",
      }
    : {
        summary: "Load a dataset to begin — CSV with headers expected",
        detail: "Upload a CSV or use a sample dataset. Numeric columns are auto-detected. Select a target column and task type to proceed.",
        priority: 10,
        source: "template",
      };
};

const dataLoadedRule: NarrativeRule = (state, tone) => {
  if (!state.hasData || !state.fileName) return null;
  const { fileName, rowCount, featureCount, targetColumn } = state;

  if (!targetColumn) {
    return tone === "beginner"
      ? {
          summary: `You loaded ${fileName} with ${rowCount} rows and ${featureCount} columns — now pick a target column`,
          detail: "The target column is what you want the model to predict. All other columns become features (inputs). Choose the column that contains the outcome you're interested in.",
          priority: 8,
          source: "rule",
        }
      : {
          summary: `${fileName}: ${rowCount}×${featureCount} — select target column to continue`,
          detail: "Designate the dependent variable. Remaining numeric columns become features.",
          priority: 8,
          source: "rule",
        };
  }

  return tone === "beginner"
    ? {
        summary: `You loaded ${fileName} with ${rowCount} rows and ${featureCount} features. Target: "${targetColumn}"`,
        detail: `The model will learn to predict "${targetColumn}" using the other columns. ${
          state.taskType === "classification"
            ? "This is a classification task — the model predicts categories."
            : "This is a regression task — the model predicts a number."
        }`,
        priority: 6,
        source: "rule",
      }
    : {
        summary: `${fileName}: ${rowCount}×${featureCount}, target="${targetColumn}", task=${state.taskType}`,
        detail: `${state.selectedFeatures.length} features selected. Test split: ${(state.testSize * 100).toFixed(0)}%.`,
        priority: 6,
        source: "rule",
      };
};

export const dataRules: NarrativeRule[] = [noDataRule, dataLoadedRule];

const imbalanceAnnotation: AnnotationRule = (state, tone) => {
  if (!state.hasData || !state.classBalance || state.taskType !== "classification") return [];
  const counts = Object.values(state.classBalance);
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return [];
  const maxRatio = Math.max(...counts) / total;

  if (maxRatio > 0.7) {
    const pct = (maxRatio * 100).toFixed(0);
    return [
      {
        type: "warning" as const,
        text:
          tone === "beginner"
            ? `One class has ${pct}% of the data — this imbalance can trick models into always guessing the majority`
            : `Class imbalance detected (${pct}% majority) — consider stratified splits and F1/AUC over accuracy`,
      },
    ];
  }
  return [];
};

export const dataAnnotations: AnnotationRule[] = [imbalanceAnnotation];
