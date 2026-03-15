import { describe, it, expect } from "vitest";
import { dataRules, dataAnnotations } from "./data-rules.ts";
import { makeSnapshot } from "../__test-helpers__/make-snapshot.ts";

describe("data tab rules", () => {
  it("shows upload prompt when no data loaded (beginner)", () => {
    const snap = makeSnapshot();
    const results = dataRules.map((r) => r(snap, "beginner")).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.summary).toContain("CSV");
  });

  it("shows dataset info when data is loaded (beginner)", () => {
    const snap = makeSnapshot({
      hasData: true,
      fileName: "iris.csv",
      rowCount: 150,
      featureCount: 4,
      targetColumn: "species",
    });
    const results = dataRules.map((r) => r(snap, "beginner")).filter(Boolean);
    expect(results.some((r) => r!.summary.includes("iris.csv"))).toBe(true);
  });

  it("shows concise info for student mode", () => {
    const snap = makeSnapshot({
      hasData: true,
      fileName: "iris.csv",
      rowCount: 150,
      featureCount: 4,
      targetColumn: "species",
    });
    const results = dataRules.map((r) => r(snap, "student")).filter(Boolean);
    expect(results.some((r) => r!.summary.includes("150"))).toBe(true);
  });

  it("flags class imbalance via annotations", () => {
    const snap = makeSnapshot({
      hasData: true,
      classBalance: { "0": 90, "1": 10 },
      taskType: "classification",
    });
    const annos = dataAnnotations.flatMap((r) => r(snap, "beginner"));
    expect(annos.some((a) => a.type === "warning")).toBe(true);
  });

  it("no imbalance warning when classes are balanced", () => {
    const snap = makeSnapshot({
      hasData: true,
      classBalance: { "0": 50, "1": 50 },
      taskType: "classification",
    });
    const annos = dataAnnotations.flatMap((r) => r(snap, "beginner"));
    expect(annos.filter((a) => a.type === "warning")).toHaveLength(0);
  });
});
