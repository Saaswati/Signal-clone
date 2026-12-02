"use client";
/** "Chat settings" panel: profile, disappearing timer, mute, members and
 * admin controls (add/remove members, promote/demote, leave). */
import { useState } from "react";
import { ConversationAvatar, UserAvatar } from "@/components/common/Avatar";
import { Menu, soonProps, useMenu } from "@/components/common/Controls";
import { Icon, type IconName } from "@/components/common/Icon";
import { api, ApiError } from "@/lib/api";
import { DISAPPEARING_OPTIONS } from "@/lib/format";
import { commonGroups } from "@/lib/people";
import { resolveChatColor, usePrefs } from "@/store/prefs";
import { useChatActions } from "@/components/chat/useChatActions";
import type { Conversation } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./details.module.css";
import { NotificationsPage, WhileMutedPage } from "./NotificationsPage";
import { ChatColorPage } from "./ChatColorPage";

export function ConversationDetails({ conv }: { conv: Conversation }) {
  const meId = useAuth((st) => st.me!.id);
  const refresh = useChat((st) => st.refreshConversation);
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);
  const setDetailsOpen = useUI((st) => st.setDetailsOpen);
  const detailsPage = useUI((st) => st.detailsPage);
  const setDetailsPage = useUI((st) => st.setDetailsPage);
  const timerMenu = useMenu();
  const [memberQuery, setMemberQuery] = useState<string | null>(null);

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
    opts: { value?: React.ReactNode; danger?: boolean; desc?: string; tall?: boolean } = {},
  ) => (
    <div
      role="button"
      tabIndex={onClick === "soon" ? -1 : 0}
      className={`${s.item} ${opts.danger ? s.danger : ""} ${opts.value || opts.tall ? s.itemTall : ""}`}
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
  if (detailsPage === "whileMuted") return <WhileMutedPage conv={conv} />;
  if (detailsPage === "color") return <ChatColorPage conv={conv} />;

  return (
    <div className={s.panel}>
      <div className={s.inner}>
        <div className={s.top}>
          <ConversationAvatar conv={conv} size={80} />
          {peer && !conv.is_note_to_self ? (
            <button className={`${s.name} ${s.nameLink}`} onClick={() => openModal({ kind: "contactAbout", userId: peer.id })}>
              <span>{conv.title}</span>
              <Icon name="chevronRight" size={22} strokeWidth={2.2} />
            </button>
          ) : (
            <div className={s.name}>
              {conv.title}
              {conv.is_note_to_self && <Icon name="verified" size={26} className={s.nameBadge} />}
            </div>
          )}
          {isGroup &&
            (conv.description ? (
              <div className={s.about}>{conv.description}</div>
            ) : (
              <button
                className={s.descPlaceholder}
                onClick={() =>
                  isAdmin ? openModal({ kind: "editGroup", conversationId: conv.id }) : toast("Only admins can edit the group description")
                }
              >
                Add group description...
              </button>
            ))}
        </div>

        <div className={s.quickActions}>
          {!conv.is_note_to_self && quick("video", "Video", "soon")}
          {!isGroup && !conv.is_note_to_self && quick("phone", "Audio", "soon")}
          {conv.is_muted
            ? quick("bellOff", "Muted", () => actions.unmute(), true)
            : quick("bell", "Mute", (e) => muteMenu.open(e))}
          {quick("search", "Search", openSearch)}
        </div>
        {muteMenu.anchor && <Menu anchor={muteMenu.anchor} onClose={muteMenu.close} items={actions.muteItems} align="center" />}

        <div className={s.card}>
          {item("timerOff", "Disappearing messages", () => {}, {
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
              tall: true,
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
          {item("bell", "Notifications", () => setDetailsPage("notifications"))}
          {conv.is_note_to_self &&
            item("media", "Media, links, and files", () => openModal({ kind: "comingSoon", title: "Media, links, and files" }))}
          {peer && !conv.is_note_to_self && item("shield", "View Safety Number", () => openModal({ kind: "safetyNumber", user: peer }))}
          {isAdmin && item("link", "Group link", "soon", { value: <span className={s.itemValue}>Off</span> })}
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
            <div className={s.sectionHead}>
              <span className={s.sectionTitle}>
                {groups.length ? `${groups.length} group${groups.length === 1 ? "" : "s"} in common` : "No groups in common"}
              </span>
            </div>
            <div className={s.card}>
              <button className={`${s.member} ${s.memberCompact}`} onClick={() => openModal({ kind: "addToGroup", userId: peer.id })}>
                <span className={s.addIcon}>
                  <Icon name="plus" size={20} />
                </span>
                <span className={s.memberName}>Add to a group</span>
              </button>
              {groups.map((g) => (
                <button
                  key={g.id}
                  className={`${s.member} ${s.memberCompact}`}
                  onClick={() => {
                    setDetailsOpen(false);
                    useChat.getState().select(g.id);
                  }}
                >
                  <ConversationAvatar conv={g} size={32} />
                  <span className={s.memberName}>{g.title}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {isGroup && (
          <>
            <div className={s.sectionHead}>
              {memberQuery === null ? (
                <span className={s.sectionTitle}>{conv.members.length} members</span>
              ) : (
                <input
                  autoFocus
                  className={s.memberSearch}
                  placeholder="Search members"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && setMemberQuery(null)}
                />
              )}
              <button
                className={s.sectionBtn}
                aria-label={memberQuery === null ? "Search members" : "Close search"}
                onClick={() => setMemberQuery(memberQuery === null ? "" : null)}
              >
                <Icon name={memberQuery === null ? "search" : "close"} size={20} />
              </button>
            </div>
            <div className={s.card}>
              {memberQuery === null && (
                <button
                  className={`${s.member} ${s.memberCompact}`}
                  onClick={() =>
                    isAdmin ? openModal({ kind: "addMembers", conversationId: conv.id }) : toast("Only admins can add members")
                  }
                >
                  <span className={s.addIcon}>
                    <Icon name="plus" size={20} />
                  </span>
                  <span className={s.memberName}>Add members</span>
                </button>
              )}
              {conv.members
                .filter((m) =>
                  memberQuery
                    ? (m.user.id === meId ? "You" : m.user.nickname || m.user.display_name).toLowerCase().includes(memberQuery.toLowerCase())
                    : true,
                )
                .map((m) => {
                  const isMe = m.user.id === meId;
                  return (
                    <button
                      key={m.user.id}
                      className={s.member}
                      onClick={() => openModal({ kind: "groupMember", conversationId: conv.id, userId: m.user.id })}
                    >
                      <UserAvatar user={m.user} size={36} />
                      <span className={s.memberBody}>
                        <span className={s.memberName}>{isMe ? "You" : m.user.nickname || m.user.display_name}</span>
                        {isMe && (
                          <span className={s.memberSub}>
                            Add member label
                            <Icon name="chevronRight" size={14} strokeWidth={2} />
                          </span>
                        )}
                      </span>
                      {m.role === "admin" && <span className={s.adminTag}>Admin</span>}
                    </button>
                  );
                })}
            </div>
            <div className={s.card}>
              {item("tag", "Member label", () => openModal({ kind: "comingSoon", title: "Member label" }))}
              {item("users", "Requests & Invites", () => openModal({ kind: "comingSoon", title: "Requests & Invites" }), {
                value: <span className={s.itemValue}>0</span>,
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
            {item("alert", "Report spam", actions.confirmReportSpam, { danger: true })}
          </div>
        )}
      </div>
    </div>
  );
}
