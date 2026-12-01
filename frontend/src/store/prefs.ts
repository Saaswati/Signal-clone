/** Device-local preferences (Signal Desktop keeps these per device too).
 * Persisted to localStorage. Settings that affect other users (read
 * receipts, typing indicators) live on the server instead — see `Me`. */
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePref = "system" | "light" | "dark";
export type FontSize = "small" | "normal" | "large";
export type NotifyShow = "all" | "name" | "none";
export type BadgeCount = "messages" | "chats";
export type MediaQuality = "standard" | "high";

/** Selectable bubble colours (Settings → Appearance → Chat color). */
export const CHAT_COLORS: { id: string; name: string; value: string }[] = [
  { id: "ultramarine", name: "Ultramarine", value: "#2c5be6" },
  { id: "crimson", name: "Crimson", value: "#cf163e" },
  { id: "vermilion", name: "Vermilion", value: "#c73f0a" },
  { id: "burlap", name: "Burlap", value: "#6f6a58" },
  { id: "forest", name: "Forest", value: "#3b7845" },
  { id: "wintergreen", name: "Wintergreen", value: "#1d8663" },
  { id: "teal", name: "Teal", value: "#077d92" },
  { id: "blue", name: "Blue", value: "#336ba3" },
  { id: "indigo", name: "Indigo", value: "#6058ca" },
  { id: "violet", name: "Violet", value: "#9932c8" },
  { id: "plum", name: "Plum", value: "#aa377a" },
  { id: "taupe", name: "Taupe", value: "#8f616a" },
  { id: "steel", name: "Steel", value: "#71717f" },
];

export const ZOOM_LEVELS = [0.75, 0.9, 1, 1.25, 1.5];

export interface Prefs {
  // Appearance
  theme: ThemePref;
  fontSize: FontSize;
  chatColor: string;
  zoom: number;
  // Chats
  enterToSend: boolean;
  spellCheck: boolean;
  linkPreviews: boolean;
  // Notifications
  notificationsEnabled: boolean;
  notifyShow: NotifyShow;
  reactionNotifications: boolean;
  unreadReminders: boolean;
  notificationSound: boolean;
  inChatSounds: boolean;
  badgeCount: BadgeCount;
  includeMutedInBadge: boolean;
  // General
  openAtLogin: boolean;
  micAccess: boolean;
  cameraAccess: boolean;
  autoUpdate: boolean;
  // Calls
  incomingCalls: boolean;
  callSounds: boolean;
  alwaysRelay: boolean;
  // Privacy (device-side)
  defaultTimer: number;
  storiesEnabled: boolean;
  sealedSenderIcon: boolean;
  autoKeyVerification: boolean;
  // Data usage
  autoPhotos: boolean;
  autoVideos: boolean;
  autoAudio: boolean;
  autoDocuments: boolean;
  mediaQuality: MediaQuality;
  // UI
  navExpanded: boolean;
  promoDismissed: boolean;
  addressBookPhotos: boolean;
  formattingPopover: boolean;
  convertEmoticons: boolean;
  /** 0 = default yellow, 1–5 = Fitzpatrick skin tones. */
  skinTone: number;
  storyViewReceipts: boolean;
  lastContactImport: string | null;
}

export const DEFAULT_PREFS: Prefs = {
  theme: "system",
  fontSize: "normal",
  chatColor: "ultramarine",
  zoom: 1,
  enterToSend: true,
  spellCheck: true,
  linkPreviews: false,
  notificationsEnabled: true,
  notifyShow: "all",
  reactionNotifications: true,
  unreadReminders: false,
  notificationSound: false,
  inChatSounds: false,
  badgeCount: "messages",
  includeMutedInBadge: false,
  openAtLogin: false,
  micAccess: false,
  cameraAccess: false,
  autoUpdate: true,
  incomingCalls: true,
  callSounds: true,
  alwaysRelay: false,
  defaultTimer: 0,
  storiesEnabled: true,
  sealedSenderIcon: false,
  autoKeyVerification: true,
  autoPhotos: true,
  autoVideos: true,
  autoAudio: true,
  autoDocuments: true,
  mediaQuality: "standard",
  navExpanded: false,
  promoDismissed: false,
  addressBookPhotos: false,
  formattingPopover: true,
  convertEmoticons: true,
  skinTone: 0,
  storyViewReceipts: true,
  lastContactImport: null,
};

interface PrefsState extends Prefs {
  set: (patch: Partial<Prefs>) => void;
  resetNotifications: () => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFS,
      set: (patch) => set(patch),
      resetNotifications: () =>
        set({
          notificationsEnabled: DEFAULT_PREFS.notificationsEnabled,
          notifyShow: DEFAULT_PREFS.notifyShow,
          reactionNotifications: DEFAULT_PREFS.reactionNotifications,
          unreadReminders: DEFAULT_PREFS.unreadReminders,
          notificationSound: DEFAULT_PREFS.notificationSound,
          inChatSounds: DEFAULT_PREFS.inChatSounds,
          badgeCount: DEFAULT_PREFS.badgeCount,
          includeMutedInBadge: DEFAULT_PREFS.includeMutedInBadge,
        }),
    }),
    { name: "signal.prefs", version: 2, migrate: (old) => ({ ...DEFAULT_PREFS, ...(old as object) }) },
  ),
);
