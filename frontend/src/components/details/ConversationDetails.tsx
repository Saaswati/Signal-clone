"use client";
/** "Chat settings" panel: profile, disappearing timer, mute, members and
 * admin controls (add/remove members, promote/demote, leave). */
import { useState } from "react";
import { ConversationAvatar, UserAvatar } from "@/components/common/Avatar";
import { Menu, soonProps, useMenu, type MenuItem } from "@/components/common/Controls";
import { Icon, type IconName } from "@/components/common/Icon";
import { openChatWithUser } from "@/lib/actions";
import { api, ApiError } from "@/lib/api";
import { DISAPPEARING_OPTIONS } from "@/lib/format";
import { commonGroups } from "@/lib/people";
import { resolveChatColor, usePrefs } from "@/store/prefs";
import { useChatActions } from "@/components/chat/useChatActions";
import type { Conversation, Member } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./details.module.css";
import { NotificationsPage } from "./NotificationsPage";
import { ChatColorPage } from "./ChatColorPage";

export function ConversationDetails({ conv }: { conv: Conversation }) {
  const meId = useAuth((st) => st.me!.id);
  const refresh = useChat((st) => st.refreshConversation);
  const upsert = useChat((st) => st.upsertConversation);
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);
  const setDetailsOpen = useUI((st) => st.setDetailsOpen);
  const detailsPage = useUI((st) => st.detailsPage);
  const setDetailsPage = useUI((st) => st.setDetailsPage);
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

  const conversations = useChat((st) => st.conversations);
  const globalColor = usePrefs((st) => st.chatColor);
  const chatColor = resolveChatColor(conv.chat_color ?? globalColor);
  const actions = useChatActions(conv);
  const muteMenu = useMenu();
  const nickMenu = useMenu();
  const groups = peer ? commonGroups(conversations, peer.id) : [];
  const timerLabel = DISAPPEARING_OPTIONS.find((o) => o.seconds === conv.disappearing_seconds)?.label ?? "Off";

  // onClick "soon" = feature not built yet (not-allowed cursor, no action).
  const quick = (icon: IconName, label: string, onClick: ((e: React.MouseEvent) => void) | "soon", active?: boolean) => (
    <button className={`${s.quick} ${active ? s.quickActive : ""}`} {...(onClick === "soon" ? soonProps : { onClick })}>
      <span className={s.quickIcon}>
        <Icon name={icon} size={20} />
      </span>
      {label}
    </button>
  );

  const item = (
    icon: IconName,
    label: string,
    onClick?: (() => void) | "soon",
    opts: { value?: React.ReactNode; danger?: boolean; desc?: string } = {},
  ) => (
    <div
      role="button"
      tabIndex={onClick === "soon" ? -1 : 0}
      className={`${s.item} ${opts.danger ? s.danger : ""}`}
      {...(onClick === "soon"
        ? soonProps
        : { onClick, onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && onClick?.() })}
    >
      <Icon name={icon} size={20} className={s.itemIcon} />
      <span className={s.itemText}>
        <span className={s.itemLabel}>{label}</span>
        {opts.desc && <span className={s.itemDesc}>{opts.desc}</span>}
      </span>
      {opts.value}
    </div>
  );

  const openSearch = () => {
    setDetailsOpen(false);
    useUI.getState().setSearchQuery("");
    window.dispatchEvent(new CustomEvent("signal:focus-search"));
  };

  if (detailsPage === "notifications") return <NotificationsPage conv={conv} />;
  if (detailsPage === "color") return <ChatColorPage conv={conv} />;

  return (
    <div className={s.panel}>
      <div className={s.inner}>
        <div className={s.top}>
          <ConversationAvatar conv={conv} size={68} />
          {peer && !conv.is_note_to_self ? (
            <button className={`${s.name} ${s.nameLink}`} onClick={() => openModal({ kind: "contactAbout", userId: peer.id })}>
              <span>{conv.title}</span>
              <Icon name="chevronRight" size={22} strokeWidth={2.2} />
            </button>
          ) : (
            <div className={s.name}>{conv.title}</div>
          )}
          {isGroup && <div className={s.sub}>{conv.members.length} members</div>}
          {isGroup && conv.description && <div className={s.about}>{conv.description}</div>}
        </div>

        {!conv.is_note_to_self && (
          <div className={s.quickActions}>
            {quick("video", "Video", "soon")}
            {!isGroup && quick("phone", "Audio", "soon")}
            {conv.is_muted
              ? quick("bellOff", "Muted", () => actions.unmute(), true)
              : quick("bell", "Mute", (e) => muteMenu.open(e))}
            {quick("search", "Search", openSearch)}
          </div>
        )}
        {muteMenu.anchor && <Menu anchor={muteMenu.anchor} onClose={muteMenu.close} items={actions.muteItems} align="center" />}

        <div className={s.card}>
          {!conv.is_note_to_self &&
            item("timerOff", "Disappearing messages", () => {}, {
              desc: isGroup
                ? "When enabled, messages sent and received in this group will disappear after they've been seen."
                : "When enabled, messages sent and received in this 1:1 chat will disappear after they've been seen.",
              value: (
                <button
                  className={s.pill}
                  onClick={(e) => {
                    e.stopPropagation();
                    timerMenu.open(e);
                  }}
                  aria-haspopup="menu"
                  aria-label="Disappearing messages timer"
                >
                  {timerLabel}
                  <Icon name="chevronDown" size={16} strokeWidth={2} />
                </button>
              ),
            })}
          {isAdmin && item("edit", "Edit group", () => openModal({ kind: "editGroup", conversationId: conv.id }))}
          {peer &&
            !conv.is_note_to_self &&
            item("edit", "Nickname", () => openModal({ kind: "nickname", userId: peer.id }), {
              value: peer.nickname ? (
                <button
                  className={s.moreBtn}
                  aria-label="Nickname options"
                  onClick={(e) => {
                    e.stopPropagation();
                    nickMenu.open(e);
                  }}
                >
                  <Icon name="more" size={20} />
                </button>
              ) : undefined,
            })}
          {item("palette", "Chat color", () => setDetailsPage("color"), {
            value: <span className={s.colorDot} style={{ background: chatColor.background }} aria-label={chatColor.name} />,
          })}
          {!conv.is_note_to_self && item("bell", "Notifications", () => setDetailsPage("notifications"))}
          {peer && !conv.is_note_to_self && item("shield", "View Safety Number", () => openModal({ kind: "safetyNumber", user: peer }))}
          {isGroup && item("link", "Group link", "soon", { value: <span className={s.itemValue}>Off</span> })}
        </div>
        {timerMenu.anchor && <Menu anchor={timerMenu.anchor} onClose={timerMenu.close} items={actions.timerItems} />}
        {nickMenu.anchor && peer && (
          <Menu
            anchor={nickMenu.anchor}
            onClose={nickMenu.close}
            items={[
              { label: "Edit", icon: "edit", onSelect: () => openModal({ kind: "nickname", userId: peer.id }) },
              {
                label: "Delete",
                icon: "trash",
                onSelect: () =>
                  run(async () => api.addContact({ phone: peer.phone, nickname: "" }).then(() => refresh(conv.id)), "Nickname removed"),
              },
            ]}
          />
        )}

        {peer && !conv.is_note_to_self && (
          <>
            <div className={s.sectionTitle}>
              {groups.length ? `${groups.length} group${groups.length === 1 ? "" : "s"} in common` : "No groups in common"}
            </div>
            <div className={s.card}>
              <button className={s.member} onClick={() => openModal({ kind: "addToGroup", userId: peer.id })}>
                <span className={s.addIcon}>
                  <Icon name="plus" size={20} />
                </span>
                <span className={s.memberName}>Add to a group</span>
              </button>
              {groups.map((g) => (
                <button
                  key={g.id}
                  className={s.member}
                  onClick={() => {
                    setDetailsOpen(false);
                    useChat.getState().select(g.id);
                  }}
                >
                  <ConversationAvatar conv={g} size={28} />
                  <span className={s.memberName}>{g.title}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {isGroup && (
          <>
            <div className={s.sectionTitle}>{conv.members.length} members</div>
            <div className={s.card}>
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
                    <UserAvatar user={m.user} size={36} />
                    <span className={s.memberBody}>
                      <span className={s.memberName}>{isMe ? "You" : m.user.nickname || m.user.display_name}</span>
                      {m.user.about && <span className={s.memberSub}>{m.user.about}</span>}
                    </span>
                    {m.role === "admin" && <span className={s.adminTag}>Admin</span>}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {!conv.is_note_to_self && (
          <div className={s.card}>
            {isGroup && item("logout", "Leave group", actions.confirmLeave, { danger: true })}
            {conv.is_blocked
              ? item("block", "Unblock", () => void actions.unblock(), { danger: true })
              : item("block", isGroup ? "Block group" : "Block", actions.confirmBlock, { danger: true })}
            {!isGroup && item("alert", "Report spam", actions.confirmReportSpam, { danger: true })}
          </div>
        )}
      </div>
      {memberMenu.anchor && menuMember && (
        <Menu anchor={memberMenu.anchor} onClose={memberMenu.close} items={memberItems(menuMember)} />
      )}
    </div>
  );
}
