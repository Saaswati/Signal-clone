/** Transient UI state: which panes are open, modals and toasts. */
import { create } from "zustand";
import type { Message, User } from "@/lib/types";

export type NavTab = "chats" | "calls" | "stories" | "settings";
export type SidebarView = "list" | "newChat" | "newGroup" | "archived";
export type SettingsSection =
  | "profile"
  | "account"
  | "donate"
  | "general"
  | "appearance"
  | "chats"
  | "calls"
  | "notifications"
  | "privacy"
  | "data"
  | "backups";

export type Modal =
  | { kind: "findUser"; by: "phone" | "username" }
  | { kind: "userCard"; user: User }
  | { kind: "addMembers"; conversationId: number }
  | { kind: "editGroup"; conversationId: number }
  | { kind: "safetyNumber"; user: User }
  | { kind: "messageInfo"; message: Message }
  | { kind: "comingSoon"; title: string; description?: string }
  | { kind: "confirm"; title: string; body: string; confirmLabel: string; danger?: boolean; onConfirm: () => void }
  | { kind: "shortcuts" }
  | { kind: "whatsNew" }
  | { kind: "chatColor" }
  | { kind: "lightbox"; url: string; name: string }
  | { kind: "forward"; messages: Message[] }
  | { kind: "deleteMessage"; messages: Message[]; canEveryone: boolean }
  | { kind: "storyPrivacy" }
  | { kind: "qrCode" }
  | { kind: "muteUntil"; conversationId: number }
  | { kind: "contactAbout"; userId: number }
  | { kind: "signalConnection"; userId: number }
  | { kind: "nickname"; userId: number }
  | { kind: "addToGroup"; userId: number }
  | { kind: "groupMember"; conversationId: number; userId: number };

export interface Toast {
  id: number;
  text: string;
  /** Optional click action (e.g. open the conversation). */
  onClick?: () => void;
}

/** Sub-pages of the chat settings panel. */
export type DetailsPage = "main" | "notifications" | "whileMuted" | "color";

interface UIState {
  nav: NavTab;
  sidebar: SidebarView;
  settingsSection: SettingsSection;
  /** Mobile only: settings detail page is showing instead of the list. */
  settingsDetailOpen: boolean;
  detailsOpen: boolean;
  /** Sub-page of the chat settings panel. */
  detailsPage: DetailsPage;
  /** "Select messages" mode: the chat and the picked message ids. */
  selection: { conversationId: number; ids: number[] } | null;
  startSelect: (conversationId: number, firstId?: number) => void;
  toggleSelect: (id: number) => void;
  clearSelect: () => void;
  searchQuery: string;
  unreadOnly: boolean;
  modal: Modal | null;
  toasts: Toast[];
  connected: boolean;
  /** Message to scroll to and flash (from search results / quote clicks). */
  focusMessageId: number | null;
  setFocusMessage: (id: number | null) => void;
  setNav: (nav: NavTab) => void;
  setSidebar: (v: SidebarView) => void;
  setSettingsSection: (s: SettingsSection) => void;
  closeSettingsDetail: () => void;
  setDetailsOpen: (open: boolean) => void;
  setDetailsPage: (page: DetailsPage) => void;
  setSearchQuery: (q: string) => void;
  toggleUnreadOnly: () => void;
  openModal: (m: Modal) => void;
  closeModal: () => void;
  toast: (text: string, onClick?: () => void) => void;
  dismissToast: (id: number) => void;
  setConnected: (c: boolean) => void;
}

let toastSeq = 0;

export const useUI = create<UIState>((set, get) => ({
  nav: "chats",
  sidebar: "list",
  settingsSection: "general",
  settingsDetailOpen: false,
  detailsOpen: false,
  detailsPage: "main",
  selection: null,
  startSelect: (conversationId, firstId) => set({ selection: { conversationId, ids: firstId ? [firstId] : [] } }),
  toggleSelect: (id) => {
    const sel = get().selection;
    if (!sel) return;
    set({ selection: { ...sel, ids: sel.ids.includes(id) ? sel.ids.filter((x) => x !== id) : [...sel.ids, id] } });
  },
  clearSelect: () => set({ selection: null }),
  searchQuery: "",
  unreadOnly: false,
  modal: null,
  toasts: [],
  connected: false,
  focusMessageId: null,
  setFocusMessage: (focusMessageId) => set({ focusMessageId }),
  setNav: (nav) => set({ nav, sidebar: "list" }),
  setSidebar: (sidebar) => set({ sidebar, nav: "chats" }),
  setSettingsSection: (settingsSection) => set({ settingsSection, settingsDetailOpen: true }),
  closeSettingsDetail: () => set({ settingsDetailOpen: false }),
  setDetailsOpen: (detailsOpen) => set({ detailsOpen, detailsPage: "main" }),
  setDetailsPage: (detailsPage) => set({ detailsPage }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  toggleUnreadOnly: () => set({ unreadOnly: !get().unreadOnly }),
  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),
  toast: (text, onClick) => {
    const id = ++toastSeq;
    // Signal shows one toast at a time; newest replaces older ones.
    set({ toasts: [{ id, text, onClick }] });
    setTimeout(() => get().dismissToast(id), 4000);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  setConnected: (connected) => set({ connected }),
}));
