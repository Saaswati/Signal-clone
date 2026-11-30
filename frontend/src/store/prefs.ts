/** Device-local preferences (Signal keeps these per device too). */
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePref = "system" | "light" | "dark";
export type FontSize = "small" | "normal" | "large";

interface PrefsState {
  theme: ThemePref;
  fontSize: FontSize;
  enterToSend: boolean;
  showToasts: boolean;
  desktopNotifications: boolean;
  notificationSound: boolean;
  showMessageContent: boolean;
  set: (patch: Partial<Omit<PrefsState, "set">>) => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      theme: "system",
      fontSize: "normal",
      enterToSend: true,
      showToasts: true,
      desktopNotifications: false,
      notificationSound: true,
      showMessageContent: true,
      set: (patch) => set(patch),
    }),
    { name: "signal.prefs" },
  ),
);
