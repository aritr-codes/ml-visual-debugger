import { describe, it, expect } from "vitest";
import { exploreRules } from "./explore-rules.ts";
import { vizRules } from "./viz-rules.ts";
import { playgroundRules } from "./playground-rules.ts";
import { explainRules } from "./explain-rules.ts";
import { biasRules } from "./bias-rules.ts";
import { historyRules } from "./history-rules.ts";
import { makeSnapshot } from "../__test-helpers__/make-snapshot.ts";

describe("explore rules", () => {
  it("has no-data fallback", () => {
    const results = exploreRules.map((r) => r(makeSnapshot(), "beginner")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
  });

  it("shows exploration guidance when data loaded", () => {
    const snap = makeSnapshot({ hasData: true, featureCount: 5, targetColumn: "y" });
    const results = exploreRules.map((r) => r(snap, "beginner")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
  });
});

describe("viz rules", () => {
  it("shows no-training prompt when no result", () => {
    const results = vizRules.map((r) => r(makeSnapshot(), "student")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
  });

  it("shows training playback info when result exists", () => {
    const snap = makeSnapshot({ hasResult: true });
    const results = vizRules.map((r) => r(snap, "beginner")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
  });
});

describe("playground rules", () => {
  it("shows playground intro", () => {
    const results = playgroundRules.map((r) => r(makeSnapshot(), "beginner")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
  });

  it("shows training info when playing", () => {
    const snap = makeSnapshot({ playgroundIsPlaying: true, playgroundEpoch: 50, playgroundLoss: 0.3 });
    const results = playgroundRules.map((r) => r(snap, "student")).filter(Boolean);
    expect(results.some((r) => r!.summary.includes("50"))).toBe(true);
  });
});

describe("explain rules", () => {
  it("shows no-result prompt when no training done", () => {
    const results = explainRules.map((r) => r(makeSnapshot(), "beginner")).filter(Boolean);
    expect(results.some((r) => r!.summary.toLowerCase().includes("train"))).toBe(true);
  });

  it("shows explain guidance when result exists", () => {
    const snap = makeSnapshot({ hasResult: true });
    const results = explainRules.map((r) => r(snap, "beginner")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
  });
});

describe("bias rules", () => {
  it("shows no-result prompt", () => {
    const results = biasRules.map((r) => r(makeSnapshot(), "beginner")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
  });
});

describe("history rules", () => {
  it("shows empty history prompt", () => {
    const results = historyRules.map((r) => r(makeSnapshot(), "student")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
  });

  it("shows run count when runs exist", () => {
    const snap = makeSnapshot({ runCount: 3 });
    const results = historyRules.map((r) => r(snap, "beginner")).filter(Boolean);
    expect(results.some((r) => r!.summary.includes("3"))).toBe(true);
  });
});
