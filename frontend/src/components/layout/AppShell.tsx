"use client";
/**
 * Main layout: nav rail | sidebar (list) | main pane — the Signal Desktop
 * three-column structure. On phones it collapses to one column with a bottom
 * tab bar (`data-view` switches between list and main).
 */
import { useEffect } from "react";
import { ComingSoon } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { ChatPane } from "@/components/chat/ChatPane";
import { ModalHost } from "@/components/modals/ModalHost";
import { SettingsContent, SettingsNav } from "@/components/settings/Settings";
import { PlaceholderSidebar } from "@/components/sidebar/PlaceholderSidebar";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useRealtime } from "@/hooks/useRealtime";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./layout.module.css";
import { NavRail } from "./NavRail";

function EmptyChat() {
  return (
    <div className={s.empty}>
      <div className={s.emptyLogo}>
        <Icon name="chat" size={52} strokeWidth={1.5} />
      </div>
      <h2>Welcome to Signal</h2>
      <p>Select a chat from the list, or start a new one with the compose button.</p>
      <div className={s.emptyLock}>
        <Icon name="lock" size={14} />
        Your messages are end-to-end encrypted (simulated)
      </div>
    </div>
  );
}

export function AppShell() {
  const nav = useUI((st) => st.nav);
  const settingsDetailOpen = useUI((st) => st.settingsDetailOpen);
  const selectedId = useChat((st) => st.selectedId);
  const conversations = useChat((st) => st.conversations);
  const loadConversations = useChat((st) => st.loadConversations);

  useRealtime();
  useKeyboardShortcuts();

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  // Unread count in the tab title, like the desktop app's dock badge.
  const totalUnread = Object.values(conversations).reduce((n, c) => n + (c.is_muted ? 0 : c.unread_count), 0);
  useEffect(() => {
    document.title = totalUnread ? `(${totalUnread}) Signal` : "Signal";
  }, [totalUnread]);

  const mobileView =
    (nav === "chats" && selectedId) || (nav === "settings" && settingsDetailOpen) ? "main" : "list";

  return (
    <div className={s.app} data-view={mobileView}>
      <NavRail unread={totalUnread} />
      <aside className={s.sidebar}>
        {nav === "chats" && <Sidebar />}
        {nav === "calls" && <PlaceholderSidebar kind="calls" />}
        {nav === "stories" && <PlaceholderSidebar kind="stories" />}
        {nav === "settings" && <SettingsNav />}
      </aside>
      <section className={s.main}>
        {nav === "chats" && (selectedId && conversations[selectedId] ? <ChatPane key={selectedId} conversationId={selectedId} /> : <EmptyChat />)}
        {nav === "calls" && (
          <ComingSoon icon="phone" title="Voice & video calls" text="Private, end-to-end encrypted calls are coming soon to this clone." />
        )}
        {nav === "stories" && (
          <ComingSoon icon="stories" title="Stories" text="Share moments that disappear after 24 hours. Coming soon." />
        )}
        {nav === "settings" && <SettingsContent />}
      </section>
      <ModalHost />
    </div>
  );
}
