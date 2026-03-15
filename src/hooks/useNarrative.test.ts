import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useNarrative } from "./useNarrative.ts";

describe("useNarrative hook", () => {
  it("returns banner for data tab with no data loaded", () => {
    const { result } = renderHook(() => useNarrative("data"));
    expect(result.current.banner).not.toBeNull();
    expect(result.current.banner!.summary.length).toBeGreaterThan(0);
  });

  it("returns banner for results tab", () => {
    const { result } = renderHook(() => useNarrative("results"));
    expect(result.current.banner).not.toBeNull();
  });

  it("returns annotations array (may be empty)", () => {
    const { result } = renderHook(() => useNarrative("data"));
    expect(Array.isArray(result.current.annotations)).toBe(true);
  });
});
