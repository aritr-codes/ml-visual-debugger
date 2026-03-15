import { describe, it, expect } from "vitest";
import { registerAllRules } from "./register-all-rules.ts";
import { generateNarrative } from "./narrative-engine.ts";
import { makeSnapshot } from "./__test-helpers__/make-snapshot.ts";
import type { TabId } from "../../store/ui-store.ts";

describe("registerAllRules", () => {
  it("registers rules for all 9 tabs so generateNarrative returns content", () => {
    registerAllRules();
    const tabs: TabId[] = ["data", "explore", "train", "viz", "playground", "results", "explain", "bias", "history"];
    for (const tab of tabs) {
      const result = generateNarrative(tab, makeSnapshot(), "beginner");
      expect(result.banner).not.toBeNull();
      expect(result.banner!.summary.length).toBeGreaterThan(0);
    }
  });
});
