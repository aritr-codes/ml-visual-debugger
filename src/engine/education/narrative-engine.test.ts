import { describe, it, expect } from "vitest";
import { generateNarrative, registerTabRules } from "./narrative-engine.ts";
import type {
  NarrativeFragment,
  SmartAnnotationData,
  ToneMode,
  AppSnapshot,
  NarrativeRule,
  AnnotationRule,
} from "./narrative-types.ts";
import { makeSnapshot } from "./__test-helpers__/make-snapshot.ts";

describe("narrative types", () => {
  it("NarrativeFragment has required fields", () => {
    const frag: NarrativeFragment = {
      summary: "Test summary",
      detail: "Test detail",
      priority: 10,
      source: "rule",
    };
    expect(frag.summary).toBe("Test summary");
    expect(frag.source).toBe("rule");
  });

  it("SmartAnnotationData supports badge, hint, warning types", () => {
    const badge: SmartAnnotationData = { type: "badge", text: "Good!", variant: "green" };
    const hint: SmartAnnotationData = { type: "hint", text: "Consider this" };
    const warning: SmartAnnotationData = { type: "warning", text: "Watch out" };
    expect(badge.type).toBe("badge");
    expect(hint.type).toBe("hint");
    expect(warning.type).toBe("warning");
  });

  it("AppSnapshot can be constructed with minimal data", () => {
    const snap: AppSnapshot = {
      hasData: false, fileName: null, rowCount: 0, featureCount: 0,
      targetColumn: null, taskType: "classification", classBalance: null,
      missingValues: 0, selectedFeatures: [], testSize: 0.2,
      selectedAlgorithm: "logistic_regression", isTraining: false,
      trainingProgress: 0, hasResult: false, currentMetrics: null,
      runCount: 0, earlyStopEnabled: false, cvEnabled: false, cvResult: null,
      tutorialMode: false,
      playgroundDataset: "circle", playgroundEpoch: 0, playgroundLoss: 0,
      playgroundIsPlaying: false, playgroundLayers: [4, 4], playgroundActivation: "tanh",
    };
    expect(snap.hasData).toBe(false);
  });

  it("ToneMode maps from tutorialMode boolean", () => {
    const tutorialMode = true;
    const tone: ToneMode = tutorialMode ? "beginner" : "student";
    expect(tone).toBe("beginner");
  });
});

describe("generateNarrative", () => {
  it("falls back to a tip when no rules match", () => {
    const result = generateNarrative("data", makeSnapshot(), "student");
    expect(result.banner).not.toBeNull();
    expect(result.banner!.source).toBe("tip");
  });

  it("returns highest-priority fragment as banner", () => {
    const lowRule: NarrativeRule = () => ({
      summary: "Low", detail: "Low detail", priority: 1, source: "rule",
    });
    const highRule: NarrativeRule = () => ({
      summary: "High", detail: "High detail", priority: 10, source: "rule",
    });
    registerTabRules("data", [lowRule, highRule], []);
    const result = generateNarrative("data", makeSnapshot(), "student");
    expect(result.banner?.summary).toBe("High");
  });

  it("collects annotations from annotation rules", () => {
    const annoRule: AnnotationRule = () => [
      { type: "badge", text: "Good", variant: "green" },
    ];
    registerTabRules("results", [], [annoRule]);
    const result = generateNarrative("results", makeSnapshot(), "beginner");
    expect(result.annotations).toHaveLength(1);
    expect(result.annotations[0].text).toBe("Good");
  });
});
