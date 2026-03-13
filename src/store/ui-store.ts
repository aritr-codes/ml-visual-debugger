import { create } from "zustand";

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

interface UIState {
  activeTab: TabId;
  tutorialMode: boolean;
  sidebarOpen: boolean;

  setActiveTab: (tab: TabId) => void;
  setTutorialMode: (on: boolean) => void;
  toggleSidebar: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  activeTab: "data",
  tutorialMode: false,
  sidebarOpen: true,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setTutorialMode: (on) => set({ tutorialMode: on }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));
