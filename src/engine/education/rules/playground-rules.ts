import type { NarrativeRule, AnnotationRule } from "../narrative-types.ts";

const introRule: NarrativeRule = (state, tone) => {
  if (state.playgroundIsPlaying || state.playgroundEpoch > 0) return null;
  return tone === "beginner"
    ? { summary: "This is a sandbox — play with neural network settings and watch it learn in real-time", detail: "Pick a dataset shape, adjust the number of layers and neurons, then hit Play. Watch the colored regions form as the network figures out the pattern.", priority: 5, source: "template" }
    : { summary: "Interactive MLP playground — adjust architecture and observe decision boundaries in real-time", detail: "Experiment with depth, width, activation functions, and learning rate. Observe how architecture choices affect boundary complexity.", priority: 5, source: "template" };
};

const playingRule: NarrativeRule = (state, tone) => {
  if (!state.playgroundIsPlaying && state.playgroundEpoch === 0) return null;
  const { playgroundEpoch: epoch, playgroundLoss: loss } = state;
  return tone === "beginner"
    ? { summary: `Epoch ${epoch} — loss: ${loss.toFixed(4)}. Watch the decision boundary shift as the network learns`, detail: "The colored regions show what the network predicts for each point in space. When the regions match the data points, the network has learned the pattern!", priority: 8, source: "rule" }
    : { summary: `Epoch ${epoch}, loss=${loss.toFixed(4)} — boundary updates in real-time`, detail: `Architecture: ${state.playgroundLayers.join("→")} neurons, activation=${state.playgroundActivation}. Try XOR or spiral for non-linear challenges.`, priority: 8, source: "rule" };
};

export const playgroundRules: NarrativeRule[] = [introRule, playingRule];
export const playgroundAnnotations: AnnotationRule[] = [];
