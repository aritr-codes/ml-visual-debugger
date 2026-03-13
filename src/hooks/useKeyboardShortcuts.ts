import { useEffect } from "react";
import { useUIStore } from "../store/ui-store.ts";
import type { TabId } from "../store/ui-store.ts";

/**
 * Global keyboard shortcuts for the application.
 *
 * - Space: Play/Pause (on viz/playground tabs)
 * - Left/Right arrows: Step back/forward (on viz tab)
 * - 1-8: Switch tabs
 * - ?: Toggle tutorial mode
 */
export function useKeyboardShortcuts(handlers?: {
  onPlayPause?: () => void;
  onStepForward?: () => void;
  onStepBack?: () => void;
}) {
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setTutorialMode = useUIStore((s) => s.setTutorialMode);

  useEffect(() => {
    const TAB_MAP: Record<string, TabId> = {
      "1": "data",
      "2": "explore",
      "3": "train",
      "4": "viz",
      "5": "playground",
      "6": "results",
      "7": "explain",
      "8": "bias",
      "9": "history",
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      // Tab switching with number keys
      if (TAB_MAP[e.key]) {
        e.preventDefault();
        setActiveTab(TAB_MAP[e.key]);
        return;
      }

      // Space: play/pause
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        handlers?.onPlayPause?.();
        return;
      }

      // Arrow keys: step
      if (e.key === "ArrowRight") {
        e.preventDefault();
        handlers?.onStepForward?.();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlers?.onStepBack?.();
        return;
      }

      // ?: toggle tutorial mode
      if (e.key === "?") {
        e.preventDefault();
        setTutorialMode(!useUIStore.getState().tutorialMode);
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlers, setActiveTab, setTutorialMode]);
}
