"use client";
/** "Chat settings" panel: profile, disappearing timer, mute, members and
 * admin controls (add/remove members, promote/demote, leave). */
import { useState } from "react";
import { ConversationAvatar, UserAvatar } from "@/components/common/Avatar";
import { Menu, soonProps, useMenu, type MenuItem } from "@/components/common/Controls";
import { Icon, type IconName } from "@/components/common/Icon";
import { openChatWithUser } from "@/lib/actions";
import { api, ApiError } from "@/lib/api";
import { DISAPPEARING_OPTIONS, prettyPhone } from "@/lib/format";
import type { Conversation, Member } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./details.module.css";

export function ConversationDetails({ conv }: { conv: Conversation }) {
  const meId = useAuth((st) => st.me!.id);
  const upsert = useChat((st) => st.upsertConversation);
  const refresh = useChat((st) => st.refreshConversation);
  const removeConversation = useChat((st) => st.removeConversation);
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);
  const setDetailsOpen = useUI((st) => st.setDetailsOpen);
  const memberMenu = useMenu();
  const timerMenu = useMenu();
  const [menuMember, setMenuMember] = useState<Member | null>(null);

  const isGroup = conv.type === "group";
  const isAdmin = isGroup && conv.my_role === "admin";
  const peer = conv.peer;

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Something went wrong");
    }
  };

  const setTimer = (seconds: number) =>
    run(async () => upsert(await api.updateConversation(conv.id, { disappearing_seconds: seconds })));

  const toggleMute = () =>
    run(async () => upsert(await api.updateMembership(conv.id, { is_muted: !conv.is_muted })), conv.is_muted ? "Notifications unmuted" : "Notifications muted");

  const leave = () =>
    openModal({
      kind: "confirm",
      title: "Leave group?",
      body: "You will no longer be able to send or receive messages in this group.",
      confirmLabel: "Leave",
      danger: true,
      onConfirm: () =>
        run(async () => {
          await api.removeMember(conv.id, meId);
          removeConversation(conv.id);
          setDetailsOpen(false);
        }, `You left "${conv.title}"`),
    });

  const memberItems = (m: Member): MenuItem[] => {
    const name = m.user.nickname || m.user.display_name;
    const items: MenuItem[] = [{ label: `Message ${name}`, icon: "chat", onSelect: () => void openChatWithUser(m.user.id) }];
    if (!m.user.is_contact) {
      items.push({
        label: "Add to contacts",
        icon: "userPlus",
        onSelect: () => run(async () => api.addContact({ phone: m.user.phone }).then(() => refresh(conv.id)), `${name} added to contacts`),
      });
    }
    if (isAdmin) {
      items.push(
        { label: "", divider: true, onSelect: () => {} },
        m.role === "admin"
          ? { label: "Remove as admin", icon: "shield", onSelect: () => run(async () => upsert(await api.setRole(conv.id, m.user.id, "member")), `${name} is no longer an admin`) }
          : { label: "Make admin", icon: "shield", onSelect: () => run(async () => upsert(await api.setRole(conv.id, m.user.id, "admin")), `${name} is now an admin`) },
        {
          label: "Remove from group",
          icon: "trash",
          danger: true,
          onSelect: () =>
            openModal({
              kind: "confirm",
              title: `Remove ${name}?`,
              body: `${name} will be removed from "${conv.title}".`,
              confirmLabel: "Remove",
              danger: true,
              onConfirm: () => run(async () => api.removeMember(conv.id, m.user.id).then(() => refresh(conv.id)), `${name} removed`),
            }),
        },
      );
    }
    return items;
  };

  // onClick "soon" = feature not built yet (not-allowed cursor, no action).
  const quick = (icon: IconName, label: string, onClick: (() => void) | "soon") => (
    <button className={s.quick} {...(onClick === "soon" ? soonProps : { onClick })}>
      <Icon name={icon} size={20} />
      {label}
    </button>
  );

  const item = (icon: IconName, label: string, onClick?: (() => void) | "soon", value?: React.ReactNode, danger?: boolean) => (
    <button className={`${s.item} ${danger ? s.danger : ""}`} {...(onClick === "soon" ? soonProps : { onClick })}>
      <Icon name={icon} size={20} className={s.itemIcon} />
      <span className={s.itemLabel}>{label}</span>
      {value}
    </button>
  );

  return (
    <div className={s.panel}>
      <div className={s.inner}>
        <div className={s.top}>
          <ConversationAvatar conv={conv} size={80} />
          <div className={s.name}>{conv.title}</div>
          {isGroup && <div className={s.sub}>Group · {conv.members.length} members</div>}
          {peer && <div className={s.sub}>{prettyPhone(peer.phone)}{peer.username ? ` · @${peer.username}` : ""}</div>}
          {(isGroup ? conv.description : peer?.about) && <div className={s.about}>{isGroup ? conv.description : peer?.about}</div>}
        </div>

        {!conv.is_note_to_self && (
          <div className={s.quickActions}>
            {quick("video", "Video", "soon")}
            {quick("phone", "Audio", "soon")}
            {quick(conv.is_muted ? "bell" : "bellOff", conv.is_muted ? "Unmute" : "Mute", toggleMute)}
            {quick("search", "Search", () => {
              setDetailsOpen(false);
              useUI.getState().setSearchQuery("");
              window.dispatchEvent(new CustomEvent("signal:focus-search"));
            })}
          </div>
        )}

        <div className={s.section}>
          <button className={s.item} onClick={timerMenu.open} aria-haspopup="menu" aria-label="Disappearing messages timer">
            <Icon name="timer" size={20} className={s.itemIcon} />
            <span className={s.itemLabel}>Disappearing messages</span>
            <span className={s.itemValue}>
              {DISAPPEARING_OPTIONS.find((o) => o.seconds === conv.disappearing_seconds)?.label ?? "Off"}
              <Icon name="chevronRight" size={14} />
            </span>
          </button>
          {timerMenu.anchor && (
            <Menu
              anchor={timerMenu.anchor}
              onClose={timerMenu.close}
              items={DISAPPEARING_OPTIONS.map((o) => ({
                label: o.label,
                icon: o.seconds === conv.disappearing_seconds ? ("check" as const) : undefined,
                onSelect: () => void setTimer(o.seconds),
              }))}
            />
          )}
          {isAdmin && item("edit", "Edit group", () => openModal({ kind: "editGroup", conversationId: conv.id }))}
          {peer && item("shield", "View safety number", () => openModal({ kind: "safetyNumber", user: peer }))}
          {item("pin", conv.is_pinned ? "Unpin chat" : "Pin chat", () =>
            run(async () => upsert(await api.updateMembership(conv.id, { is_pinned: !conv.is_pinned })), conv.is_pinned ? "Chat unpinned" : "Chat pinned"),
          )}
          {peer &&
            (peer.is_contact
              ? item("user", "Remove from contacts", () =>
                  run(async () => api.removeContact(peer.id).then(() => refresh(conv.id)), "Removed from contacts"),
                )
              : item("userPlus", "Add to contacts", () =>
                  run(async () => api.addContact({ phone: peer.phone }).then(() => refresh(conv.id)), "Added to contacts"),
                ))}
        </div>

        {isGroup && (
          <div className={s.section}>
            <div className={s.sectionTitle}>
              <span>{conv.members.length} members</span>
            </div>
            {isAdmin && (
              <button className={s.member} onClick={() => openModal({ kind: "addMembers", conversationId: conv.id })}>
                <span className={s.addIcon}>
                  <Icon name="plus" size={20} />
                </span>
                <span className={s.memberName}>Add members</span>
              </button>
            )}
            {conv.members.map((m) => {
              const isMe = m.user.id === meId;
              return (
                <button
                  key={m.user.id}
                  className={s.member}
                  onClick={(e) => {
                    if (isMe) return;
                    setMenuMember(m);
                    memberMenu.open(e);
                  }}
                >
                  <UserAvatar user={m.user} size={40} />
                  <span className={s.memberBody}>
                    <span className={s.memberName}>{isMe ? "You" : m.user.nickname || m.user.display_name}</span>
                    {m.user.about && <span className={s.memberSub}>{m.user.about}</span>}
                  </span>
                  {m.role === "admin" && <span className={s.adminTag}>Admin</span>}
                </button>
              );
            })}
            {item("link", "Group link", "soon", <span className={s.itemValue}>Off</span>)}
          </div>
        )}

        <div className={s.section}>
          {isGroup && item("logout", "Leave group", leave, undefined, true)}
          {peer && item("block", "Block", "soon", undefined, true)}
        </div>
      </div>
      {memberMenu.anchor && menuMember && (
        <Menu anchor={memberMenu.anchor} onClose={memberMenu.close} items={memberItems(menuMember)} />
      )}
    </div>
  );
}
