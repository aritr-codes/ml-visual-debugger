import { describe, it, expect } from "vitest";
import { getTip } from "./narrative-tips.ts";

describe("getTip", () => {
  it("returns a NarrativeFragment with source 'tip'", () => {
    const tip = getTip("beginner");
    expect(tip.source).toBe("tip");
    expect(tip.summary.length).toBeGreaterThan(0);
    expect(tip.detail).toBe("");
    expect(tip.priority).toBe(0);
  });

  it("returns different content for beginner vs student", () => {
    const beginnerTips = new Set<string>();
    const studentTips = new Set<string>();
    for (let i = 0; i < 50; i++) {
      beginnerTips.add(getTip("beginner").summary);
      studentTips.add(getTip("student").summary);
    }
    const overlap = [...beginnerTips].filter((t) => studentTips.has(t));
    expect(overlap.length).toBeLessThan(beginnerTips.size);
  });

  it("cycles through the full pool without repeating until exhausted", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 15; i++) {
      seen.add(getTip("beginner").summary);
    }
    expect(seen.size).toBe(15);
  });
});
