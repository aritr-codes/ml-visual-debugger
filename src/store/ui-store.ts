import { create } from "zustand";
import { loadTutorialMode, saveTutorialMode } from "../engine/persistence.ts";

export type TabId =
  | "data"
  | "explore"
  | "train"
  | "viz"
  | "playground"
  | "results"
  | "explain"
  | "bias"
  | "history";

export interface Toast {
  id: string;
  type: "success" | "error" | "info" | "warning";
  message: string;
  duration?: number;
}

export type InstanceSource = "scatter" | "confusion" | "residual" | "browser";

interface UIState {
  activeTab: TabId;
  tutorialMode: boolean;
  sidebarOpen: boolean;
  toasts: Toast[];
  selectedInstance: { index: number; source: InstanceSource } | null;

  setActiveTab: (tab: TabId) => void;
  setTutorialMode: (on: boolean) => void;
  toggleSidebar: () => void;
  addToast: (toast: Omit<Toast, "id">) => void;
  removeToast: (id: string) => void;
  setSelectedInstance: (instance: { index: number; source: InstanceSource } | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  activeTab: "data",
  tutorialMode: loadTutorialMode(),
  sidebarOpen: true,
  toasts: [],
  selectedInstance: null,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setTutorialMode: (on) => {
    set({ tutorialMode: on });
    saveTutorialMode(on);
  },
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  addToast: (toast) =>
    set((s) => ({
      toasts: [
        ...s.toasts.slice(-2), // keep max 3
        { ...toast, id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
      ],
    })),
  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setSelectedInstance: (instance) => set({ selectedInstance: instance }),
}));
