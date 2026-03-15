import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const noResultRule: NarrativeRule = (state, tone) => {
  if (state.hasResult) return null;
  return tone === "beginner"
    ? { summary: "Train a model first to watch how it learns step by step", detail: "This tab shows an animated replay of the training process — you can see decision boundaries form and loss decrease.", priority: 10, source: "template" }
    : { summary: "No training data — run training to visualize the learning process", detail: "Training playback shows loss curves, decision boundaries, and parameter evolution across epochs.", priority: 10, source: "template" };
};

const hasResultRule: NarrativeRule = (state, tone) => {
  if (!state.hasResult) return null;
  return tone === "beginner"
    ? { summary: "Use the playback controls to watch your model learn — see how the decision boundary shifts over time", detail: "Press Play to animate training. Watch the loss chart go down as the model improves. If loss bounces around, the learning rate may be too high.", priority: 5, source: "rule" }
    : { summary: "Training playback ready — step through epochs to inspect parameter evolution", detail: "Observe loss convergence, decision boundary evolution, and coefficient changes across training iterations.", priority: 5, source: "rule" };
};

export const vizRules: NarrativeRule[] = [noResultRule, hasResultRule];
export const vizAnnotations: AnnotationRule[] = [];
