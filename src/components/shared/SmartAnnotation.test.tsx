import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SmartAnnotation } from "./SmartAnnotation.tsx";

describe("SmartAnnotation", () => {
  it("renders badge variant with correct text", () => {
    render(<SmartAnnotation type="badge" text="Excellent!" variant="green" />);
    expect(screen.getByText("Excellent!")).toBeInTheDocument();
  });

  it("renders hint variant with italic styling", () => {
    render(<SmartAnnotation type="hint" text="Consider this" />);
    const el = screen.getByText("Consider this");
    expect(el).toBeInTheDocument();
    expect(el.className).toContain("italic");
  });

  it("renders warning variant with warning icon text", () => {
    render(<SmartAnnotation type="warning" text="Watch out" />);
    expect(screen.getByText("Watch out")).toBeInTheDocument();
  });

  it("applies green color class for green variant badge", () => {
    render(<SmartAnnotation type="badge" text="Good" variant="green" />);
    const el = screen.getByText("Good");
    expect(el.className).toContain("emerald");
  });
});
