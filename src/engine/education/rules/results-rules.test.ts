import { describe, it, expect } from "vitest";
import { resultsRules, resultsAnnotations } from "./results-rules.ts";
import { makeSnapshot } from "../__test-helpers__/make-snapshot.ts";

describe("results tab rules", () => {
  it("shows no-result prompt when no training done", () => {
    const results = resultsRules.map((r) => r(makeSnapshot(), "beginner")).filter(Boolean);
    expect(results.some((r) => r!.summary.toLowerCase().includes("train"))).toBe(true);
  });

  it("interprets classification accuracy (beginner)", () => {
    const snap = makeSnapshot({
      hasResult: true,
      taskType: "classification",
      currentMetrics: { accuracy: 0.94, f1: 0.93, precision: 0.92, recall: 0.95 },
    });
    const results = resultsRules.map((r) => r(snap, "beginner")).filter(Boolean);
    expect(results.some((r) => r!.summary.includes("94"))).toBe(true);
  });

  it("interprets regression R² (student)", () => {
    const snap = makeSnapshot({
      hasResult: true,
      taskType: "regression",
      currentMetrics: { r2: 0.85, rmse: 2.3, mae: 1.8, mse: 5.29 },
    });
    const results = resultsRules.map((r) => r(snap, "student")).filter(Boolean);
    expect(results.some((r) => r!.summary.includes("0.85") || r!.summary.includes("85"))).toBe(true);
  });

  it("produces accuracy badge annotation for high accuracy", () => {
    const snap = makeSnapshot({
      hasResult: true,
      taskType: "classification",
      currentMetrics: { accuracy: 0.95, f1: 0.94 },
    });
    const annos = resultsAnnotations.flatMap((r) => r(snap, "beginner"));
    expect(annos.some((a) => a.type === "badge" && a.variant === "green")).toBe(true);
  });

  it("produces warning annotation for low accuracy", () => {
    const snap = makeSnapshot({
      hasResult: true,
      taskType: "classification",
      currentMetrics: { accuracy: 0.55, f1: 0.5 },
    });
    const annos = resultsAnnotations.flatMap((r) => r(snap, "beginner"));
    expect(annos.some((a) => a.variant === "red" || a.variant === "amber")).toBe(true);
  });
});
