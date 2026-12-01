"use client";
/**
 * Main layout: nav rail | sidebar (list) | main pane — the Signal Desktop
 * three-column structure. On phones it collapses to one column with a bottom
 * tab bar (`data-view` switches between list and main).
 */
import { useEffect } from "react";
import { Icon } from "@/components/common/Icon";
import { ChatPane } from "@/components/chat/ChatPane";
import { ModalHost } from "@/components/modals/ModalHost";
import { SettingsContent, SettingsNav } from "@/components/settings/Settings";
import { CallsPane, CallsSidebar } from "@/components/sidebar/CallsSidebar";
import { StoriesPane, StoriesSidebar } from "@/components/sidebar/StoriesSidebar";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useRealtime } from "@/hooks/useRealtime";
import { api } from "@/lib/api";
import { useChat } from "@/store/chat";
import { usePrefs } from "@/store/prefs";
import { useUI } from "@/store/ui";
import s from "./layout.module.css";
import { NavRail } from "./NavRail";

/** Right pane when no chat is open — Signal's "Welcome" screen. */
function EmptyChat() {
  const openModal = useUI((st) => st.openModal);
  return (
    <div className={s.empty}>
      <Icon name="chat" size={96} strokeWidth={1.4} className={s.emptyLogo} />
      <h2>Welcome to Signal</h2>
      <p>
        See{" "}
        <button className={s.linkBtn} onClick={() => openModal({ kind: "whatsNew" })}>
          what&apos;s new
        </button>{" "}
        in this update
      </p>
      <div className={s.emptyFooter}>Signal clone · end-to-end encryption is simulated</div>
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

  // A scanned QR code / shared link (?u=username) opens that person's profile.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const username = params.get("u");
    if (!username) return;
    window.history.replaceState(null, "", window.location.pathname);
    api
      .lookup({ username })
      .then((user) => useUI.getState().openModal({ kind: "userCard", user }))
      .catch(() => useUI.getState().toast("That username link isn't valid"));
  }, []);

  // Badge = dock badge equivalent; Settings → Notifications → Unread badges.
  const badgeCount = usePrefs((st) => st.badgeCount);
  const includeMuted = usePrefs((st) => st.includeMutedInBadge);
  const storiesEnabled = usePrefs((st) => st.storiesEnabled);
  const totalUnread = Object.values(conversations).reduce(
    (n, c) => (c.is_muted && !includeMuted ? n : n + (badgeCount === "chats" ? (c.unread_count > 0 ? 1 : 0) : c.unread_count)),
    0,
  );
  useEffect(() => {
    if (!storiesEnabled && nav === "stories") useUI.getState().setNav("chats");
  }, [storiesEnabled, nav]);
  useEffect(() => {
    document.title = totalUnread ? `(${totalUnread}) Signal` : "Signal";
  }, [totalUnread]);

  const mobileView =
    (nav === "chats" && selectedId) || (nav === "settings" && settingsDetailOpen) ? "main" : "list";

  return (
    <div className={s.app} data-view={mobileView} data-nav={nav}>
      <NavRail unread={totalUnread} />
      <aside className={s.sidebar}>
        {nav === "chats" && <Sidebar />}
        {nav === "calls" && <CallsSidebar />}
        {nav === "stories" && <StoriesSidebar />}
        {nav === "settings" && <SettingsNav />}
      </aside>
      <section className={s.main}>
        {nav === "chats" && (selectedId && conversations[selectedId] ? <ChatPane key={selectedId} conversationId={selectedId} /> : <EmptyChat />)}
        {nav === "calls" && <CallsPane />}
        {nav === "stories" && <StoriesPane />}
        {nav === "settings" && <SettingsContent />}
      </section>
      <ModalHost />
    </div>
  );
}
