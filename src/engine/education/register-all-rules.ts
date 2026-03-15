import { registerTabRules } from "./narrative-engine.ts";
import { dataRules, dataAnnotations } from "./rules/data-rules.ts";
import { exploreRules, exploreAnnotations } from "./rules/explore-rules.ts";
import { trainRules, trainAnnotations } from "./rules/train-rules.ts";
import { vizRules, vizAnnotations } from "./rules/viz-rules.ts";
import { playgroundRules, playgroundAnnotations } from "./rules/playground-rules.ts";
import { resultsRules, resultsAnnotations } from "./rules/results-rules.ts";
import { explainRules, explainAnnotations } from "./rules/explain-rules.ts";
import { biasRules, biasAnnotations } from "./rules/bias-rules.ts";
import { historyRules, historyAnnotations } from "./rules/history-rules.ts";

let registered = false;

export function registerAllRules(): void {
  if (registered) return;
  registered = true;

  registerTabRules("data", dataRules, dataAnnotations);
  registerTabRules("explore", exploreRules, exploreAnnotations);
  registerTabRules("train", trainRules, trainAnnotations);
  registerTabRules("viz", vizRules, vizAnnotations);
  registerTabRules("playground", playgroundRules, playgroundAnnotations);
  registerTabRules("results", resultsRules, resultsAnnotations);
  registerTabRules("explain", explainRules, explainAnnotations);
  registerTabRules("bias", biasRules, biasAnnotations);
  registerTabRules("history", historyRules, historyAnnotations);
}
