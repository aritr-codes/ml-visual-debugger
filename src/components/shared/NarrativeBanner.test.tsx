import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { NarrativeBanner } from "./NarrativeBanner.tsx";
import type { NarrativeFragment } from "../../engine/education/narrative-types.ts";

const mockBanner: NarrativeFragment = {
  summary: "Your model got 94% accuracy",
  detail: "Check the confusion matrix for per-class breakdown.",
  priority: 10,
  source: "rule",
};

vi.mock("../../hooks/useNarrative.ts", () => ({
  useNarrative: () => ({
    banner: mockBanner,
    annotations: [],
  }),
}));

describe("NarrativeBanner", () => {
  it("renders the summary text", () => {
    render(<NarrativeBanner tab="results" />);
    expect(screen.getByText("Your model got 94% accuracy")).toBeInTheDocument();
  });

  it("does not show detail by default (collapsed)", () => {
    render(<NarrativeBanner tab="results" />);
    expect(screen.queryByText("Check the confusion matrix for per-class breakdown.")).not.toBeInTheDocument();
  });

  it("expands to show detail when chevron is clicked", () => {
    render(<NarrativeBanner tab="results" />);
    const toggle = screen.getByRole("button");
    fireEvent.click(toggle);
    expect(screen.getByText("Check the confusion matrix for per-class breakdown.")).toBeInTheDocument();
  });

  it("collapses again when chevron is clicked a second time", () => {
    render(<NarrativeBanner tab="results" />);
    const toggle = screen.getByRole("button");
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(screen.queryByText("Check the confusion matrix for per-class breakdown.")).not.toBeInTheDocument();
  });
});
