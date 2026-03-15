import type {
  TabId,
  NarrativeRule,
  AnnotationRule,
  NarrativeOutput,
  NarrativeFragment,
  AppSnapshot,
  ToneMode,
} from "./narrative-types.ts";
import { getTip } from "./narrative-tips.ts";

const tabRules = new Map<TabId, NarrativeRule[]>();
const tabAnnotationRules = new Map<TabId, AnnotationRule[]>();

export function registerTabRules(
  tab: TabId,
  rules: NarrativeRule[],
  annotations: AnnotationRule[]
): void {
  tabRules.set(tab, rules);
  tabAnnotationRules.set(tab, annotations);
}

export function generateNarrative(
  tab: TabId,
  state: AppSnapshot,
  tone: ToneMode
): NarrativeOutput {
  const rules = tabRules.get(tab) ?? [];
  const fragments: NarrativeFragment[] = [];

  for (const rule of rules) {
    const result = rule(state, tone);
    if (result) fragments.push(result);
  }

  const annoRules = tabAnnotationRules.get(tab) ?? [];
  const annotations = annoRules.flatMap((rule) => rule(state, tone));

  let banner: NarrativeFragment | null = null;
  if (fragments.length > 0) {
    fragments.sort((a, b) => b.priority - a.priority);
    banner = fragments[0];
  } else {
    banner = getTip(tone);
  }

  return { banner, annotations };
}
