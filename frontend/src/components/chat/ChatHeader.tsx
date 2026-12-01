"use client";
import { ConversationAvatar } from "@/components/common/Avatar";
import { IconButton, Menu, useMenu, type MenuItem } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { useNow } from "@/hooks/useNow";
import { api } from "@/lib/api";
import { firstName, lastSeen, timerShort } from "@/lib/format";
import type { Conversation } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./chat.module.css";

export function ChatHeader({ conv }: { conv: Conversation }) {
  const meId = useAuth((st) => st.me!.id);
  const presence = useChat((st) => (conv.peer ? st.presence[conv.peer.id] : undefined));
  const select = useChat((st) => st.select);
  const upsert = useChat((st) => st.upsertConversation);
  const detailsOpen = useUI((st) => st.detailsOpen);
  const setDetailsOpen = useUI((st) => st.setDetailsOpen);
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);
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

  const patchMe = async (patch: { is_muted?: boolean; is_pinned?: boolean; is_archived?: boolean }, msg: string) => {
    try {
      upsert(await api.updateMembership(conv.id, patch));
      toast(msg);
    } catch {
      toast("Couldn't update this chat");
    }
  };

  const calls = (kind: "Video" | "Voice") =>
    openModal({ kind: "comingSoon", title: `${kind} calls`, description: `${kind} calling isn't available in this clone yet.` });

  const items: MenuItem[] = [
    { label: "Chat settings", icon: "info", onSelect: () => setDetailsOpen(true) },
    {
      label: conv.is_muted ? "Unmute notifications" : "Mute notifications",
      icon: conv.is_muted ? "bell" : "bellOff",
      onSelect: () => void patchMe({ is_muted: !conv.is_muted }, conv.is_muted ? "Notifications unmuted" : "Notifications muted"),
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
  ];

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
          <IconButton icon="video" label="Video call" onClick={() => calls("Video")} />
          <IconButton icon="phone" label="Voice call" onClick={() => calls("Voice")} />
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
