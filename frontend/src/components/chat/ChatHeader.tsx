"use client";
import { ConversationAvatar } from "@/components/common/Avatar";
import { IconButton, Menu, useMenu, type MenuItem } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { useNow } from "@/hooks/useNow";
import { firstName, lastSeen, timerShort } from "@/lib/format";
import type { Conversation } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./chat.module.css";
import { useChatActions } from "./useChatActions";

export function ChatHeader({ conv }: { conv: Conversation }) {
  const meId = useAuth((st) => st.me!.id);
  const presence = useChat((st) => (conv.peer ? st.presence[conv.peer.id] : undefined));
  const select = useChat((st) => st.select);
  const detailsOpen = useUI((st) => st.detailsOpen);
  const detailsPage = useUI((st) => st.detailsPage);
  const setDetailsOpen = useUI((st) => st.setDetailsOpen);
  const now = useNow();
  const menu = useMenu();

  let subtitle = "";
  if (conv.type === "group") {
    const others = conv.members.filter((m) => m.user.id !== meId).map((m) => firstName(m.user.nickname || m.user.display_name));
    subtitle = conv.members.length > 6 ? `${conv.members.length} members` : ["You", ...others].join(", ");
  } else if (conv.is_note_to_self) {
    subtitle = "Official chat";
  } else if (conv.peer && presence) {
    subtitle = presence.is_online ? "Online" : lastSeen(presence.last_seen_at, now);
  }

  const isGroup = conv.type === "group";
  const actions = useChatActions(conv);
  const { patchMe } = actions;

  const items: MenuItem[] = [
    ...(conv.is_note_to_self ? [] : [{ label: "Disappearing messages", icon: "timer" as const, submenu: actions.timerItems }]),
    { label: "Mute notifications", icon: "bellOff", submenu: actions.muteItems },
    { label: isGroup ? "Group settings" : "Chat settings", icon: "settings", onSelect: () => setDetailsOpen(true) },
    { label: "All media", icon: "image", soon: true },
    { label: "", divider: true },
    { label: "Select messages", icon: "selectCircle", onSelect: () => useUI.getState().startSelect(conv.id) },
    { label: "", divider: true },
    {
      label: "Mark as unread",
      icon: "chatUnread",
      onSelect: async () => {
        await patchMe({ marked_unread: true });
        // Leave the chat so opening it doesn't immediately mark it read again.
        select(null);
      },
    },
    {
      label: conv.is_pinned ? "Unpin chat" : "Pin chat",
      icon: "pin",
      onSelect: () => void patchMe({ is_pinned: !conv.is_pinned }, conv.is_pinned ? "Chat unpinned" : "Chat pinned"),
    },
    {
      label: conv.is_archived ? "Unarchive" : "Archive",
      icon: "archive",
      onSelect: async () => {
        await patchMe({ is_archived: !conv.is_archived }, conv.is_archived ? "Chat unarchived" : "Chat archived");
        if (!conv.is_archived) select(null);
      },
    },
    ...(conv.is_note_to_self
      ? []
      : [
          conv.is_blocked
            ? { label: "Unblock", icon: "block" as const, onSelect: () => void actions.unblock() }
            : { label: "Block", icon: "block" as const, onSelect: actions.confirmBlock },
        ]),
    { label: "Delete", icon: "trash", onSelect: actions.confirmDelete },
    ...(isGroup ? [{ label: "Leave group", icon: "logout" as const, onSelect: actions.confirmLeave }] : []),
  ];

  // Signal: with chat settings open, the header is just a back arrow
  // (plus the sub-page title, e.g. "Notifications").
  if (detailsOpen) {
    const SUB_TITLES = { notifications: "Notifications", whileMuted: "While muted", color: "Chat Color" } as const;
    const sub = detailsPage === "main" ? null : SUB_TITLES[detailsPage];
    return (
      <header className={`${s.header} ${s.headerBare}`}>
        <IconButton
          icon="back"
          label="Back"
          size={22}
          onClick={() =>
            detailsPage === "whileMuted"
              ? useUI.getState().setDetailsPage("notifications")
              : sub
                ? useUI.getState().setDetailsPage("main")
                : setDetailsOpen(false)
          }
        />
        {sub && <h2 className={s.headerPageTitle}>{sub}</h2>}
      </header>
    );
  }

  return (
    <header className={s.header}>
      <IconButton icon="back" label="Back to chats" className={s.mobileBack} onClick={() => (detailsOpen ? setDetailsOpen(false) : select(null))} />
      <button className={s.headerMain} onClick={() => setDetailsOpen(!detailsOpen)} aria-label="Open chat settings">
        <ConversationAvatar conv={conv} size={32} />
        <span className={s.headerText}>
          <span className={s.headerTitle}>
            {conv.title}
            {conv.is_note_to_self && <Icon name="verified" size={16} style={{ color: "var(--accent)" }} />}
            {conv.disappearing_seconds > 0 && (
              <span className={s.timerBadge} data-tip="Disappearing messages">
                <Icon name="timer" size={14} />
                {timerShort(conv.disappearing_seconds)}
              </span>
            )}
            {conv.is_muted && <Icon name="bellOff" size={14} style={{ color: "var(--text-3)" }} />}
          </span>
          {subtitle && <span className={s.headerSub}>{subtitle}</span>}
        </span>
      </button>
      {!conv.is_note_to_self && (
        <div className={s.headerActions}>
          <IconButton icon="video" label="Video call" soon />
          {!isGroup && <IconButton icon="phone" label="Voice call" soon />}
        </div>
      )}
      <IconButton
        icon="search"
        label="Search"
        size={22}
        className={s.hideMobile}
        onClick={() => {
          useUI.getState().setSearchQuery("");
          window.dispatchEvent(new CustomEvent("signal:focus-search"));
        }}
      />
      <IconButton icon="more" label="More options" size={22} onClick={menu.open} />
      {menu.anchor && <Menu anchor={menu.anchor} onClose={menu.close} items={items} />}
    </header>
  );
}

