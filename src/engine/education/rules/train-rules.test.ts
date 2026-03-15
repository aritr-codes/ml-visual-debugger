import { describe, it, expect } from "vitest";
import { trainRules, trainAnnotations } from "./train-rules.ts";
import { makeSnapshot } from "../__test-helpers__/make-snapshot.ts";

describe("train tab rules", () => {
  it("shows no-data prompt when data not loaded", () => {
    const results = trainRules.map((r) => r(makeSnapshot(), "beginner")).filter(Boolean);
    expect(results.some((r) => r!.summary.toLowerCase().includes("data"))).toBe(true);
  });

  it("shows algorithm guidance when data loaded (beginner)", () => {
    const snap = makeSnapshot({
      hasData: true,
      targetColumn: "y",
      selectedAlgorithm: "random_forest",
    });
    const results = trainRules.map((r) => r(snap, "beginner")).filter(Boolean);
    expect(results.some((r) => r!.summary.toLowerCase().includes("random forest"))).toBe(true);
  });

  it("shows training progress during training", () => {
    const snap = makeSnapshot({
      hasData: true,
      targetColumn: "y",
      isTraining: true,
      trainingProgress: 0.5,
    });
    const results = trainRules.map((r) => r(snap, "student")).filter(Boolean);
    expect(results.some((r) => r!.summary.includes("50%"))).toBe(true);
  });

  it("notes early stopping when enabled", () => {
    const snap = makeSnapshot({
      hasData: true,
      targetColumn: "y",
      earlyStopEnabled: true,
    });
    const annos = trainAnnotations.flatMap((r) => r(snap, "beginner"));
    expect(annos.some((a) => a.text.toLowerCase().includes("early"))).toBe(true);
  });
});
