/**
 * Global keyboard shortcuts. Signal Desktop uses Ctrl+N etc., but browsers
 * reserve some of those (Ctrl+N opens a window), so creation shortcuts use
 * Ctrl/⌘+Alt instead. The list doubles as the content of the help modal.
 */
import { useEffect } from "react";
import { api } from "@/lib/api";
import { sortConversations, useChat } from "@/store/chat";
import { useUI } from "@/store/ui";

export const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["Mod", "Alt", "N"], label: "Start a new chat" },
  { keys: ["Mod", "Alt", "G"], label: "Create a new group" },
  { keys: ["Mod", "F"], label: "Search (chats, calls or stories)" },
  { keys: ["Alt", "↑"], label: "Previous chat" },
  { keys: ["Alt", "↓"], label: "Next chat" },
  { keys: ["Mod", "Alt", "D"], label: "Open chat details" },
  { keys: ["Mod", "Alt", "M"], label: "Mute / unmute chat" },
  { keys: ["Mod", "U"], label: "Attach a file" },
  { keys: ["Enter"], label: "Send message" },
  { keys: ["Shift", "Enter"], label: "New line in message" },
  { keys: ["↑"], label: "Edit your last message (empty composer)" },
  { keys: ["Esc"], label: "Cancel reply or edit / close panel" },
  { keys: ["Mod", ","], label: "Open settings" },
  { keys: ["Mod", "/"], label: "Show keyboard shortcuts" },
];

export const emit = (name: "attach" | "focus-search" | "focus-composer") =>
  window.dispatchEvent(new CustomEvent(`signal:${name}`));

export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ui = useUI.getState();
      const chat = useChat.getState();
      const mod = e.metaKey || e.ctrlKey;
      const selected = chat.selectedId;

      const go = (fn: () => void) => {
        e.preventDefault();
        fn();
      };

      if (e.key === "Escape") {
        // An open popover (menu, reaction bar, emoji panel) closes itself;
        // don't also close the panel behind it.
        if (document.querySelector('[role="menu"], [role="dialog"][aria-label="Emoji"]')) return;
        if (ui.modal) return ui.closeModal();
        if (ui.selection) return ui.clearSelect();
        if (selected && chat.editing[selected]) return chat.setEditing(selected, null);
        if (selected && chat.replyTo[selected]) return chat.setReplyTo(selected, null);
        if (ui.detailsOpen && ui.detailsPage !== "main") return ui.setDetailsPage("main");
        if (ui.detailsOpen) return ui.setDetailsOpen(false);
        if (ui.sidebar !== "list") return ui.setSidebar("list");
        if (ui.searchQuery) return ui.setSearchQuery("");
        return;
      }
      if (ui.modal) return; // let modals own the keyboard

      if (mod && e.altKey && e.code === "KeyN") return go(() => ui.setSidebar("newChat"));
      if (mod && e.altKey && e.code === "KeyG") return go(() => ui.setSidebar("newGroup"));
      if (mod && e.altKey && e.code === "KeyD" && selected) return go(() => ui.setDetailsOpen(!ui.detailsOpen));
      if (mod && e.altKey && e.code === "KeyM" && selected)
        return go(() => {
          const c = chat.conversations[selected];
          api.updateMembership(selected, { is_muted: !c.is_muted }).then((u) => {
            chat.upsertConversation(u);
            ui.toast(u.is_muted ? "Chat muted" : "Chat unmuted");
          });
        });
      // Focus the search box of whichever tab is open (Chats, Calls, Stories).
      if (mod && !e.altKey && e.code === "KeyF")
        return go(() => {
          if (ui.nav === "settings") ui.setNav("chats");
          else if (ui.nav === "chats" && ui.sidebar !== "list" && ui.sidebar !== "newChat") ui.setSidebar("list");
          setTimeout(() => emit("focus-search"));
        });
      if (mod && e.code === "KeyU" && selected) return go(() => emit("attach"));
      if (mod && e.key === ",") return go(() => ui.setNav("settings"));
      if (mod && e.key === "/") return go(() => ui.openModal({ kind: "shortcuts" }));

      if (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        return go(() => {
          const list = sortConversations(Object.values(chat.conversations).filter((c) => !c.is_archived));
          if (!list.length) return;
          const idx = list.findIndex((c) => c.id === selected);
          const next = e.key === "ArrowUp" ? Math.max(0, idx - 1) : Math.min(list.length - 1, idx + 1);
          ui.setNav("chats");
          chat.select(list[idx === -1 ? 0 : next].id);
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
