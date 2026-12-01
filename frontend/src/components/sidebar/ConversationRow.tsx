"use client";
import { memo } from "react";
import { ConversationAvatar } from "@/components/common/Avatar";
import { Icon } from "@/components/common/Icon";
import { StatusIcon } from "@/components/chat/MessageStatus";
import { useNow } from "@/hooks/useNow";
import { firstName, listTime } from "@/lib/format";
import { describeMessage, nameOf } from "@/lib/messageText";
import type { Conversation } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import s from "./sidebar.module.css";

interface Props {
  conv: Conversation;
  selected: boolean;
  onSelect: (id: number) => void;
}

function ConversationRowImpl({ conv, selected, onSelect }: Props) {
  const meId = useAuth((st) => st.me!.id);
  const users = useChat((st) => st.users);
  const typingMap = useChat((st) => st.typing[conv.id]);
  const peerPresence = useChat((st) => (conv.peer ? st.presence[conv.peer.id] : undefined));
  const draftText = useChat((st) => (st.editing[conv.id] ? "" : (st.drafts[conv.id] ?? "").trim()));
  const hasQuote = useChat((st) => !!st.replyTo[conv.id]);
  const now = useNow();

  const typers = Object.keys(typingMap ?? {}).map(Number);
  const m = conv.last_message;
  const unread = conv.unread_count > 0 || !!conv.marked_unread;
  const mine = m && m.kind === "text" && m.sender_id === meId;

  const hasDraft = !!draftText || hasQuote;
  let preview: React.ReactNode = null;
  if (hasDraft && !typers.length) {
    // Signal: "Draft: <text>", or "Draft: (quote)" when only a reply is pending.
    preview = (
      <>
        <span className={s.draftLabel}>Draft: </span>
        {draftText || "(quote)"}
      </>
    );
  } else if (typers.length) {
    const who = conv.type === "group" ? `${firstName(nameOf(typers[0], meId, users))} is ` : "";
    preview = <span className={s.typingText}>{who}typing…</span>;
  } else if (m) {
    const text = describeMessage(m, meId, users);
    const showSender = conv.type === "group" && m.kind === "text" && m.sender_id !== meId;
    preview = (
      <>
        {showSender && <span className={s.previewSender}>{firstName(nameOf(m.sender_id, meId, users))}: </span>}
        <span className={m.deleted ? s.previewDeleted : undefined}>{text}</span>
      </>
    );
  } else if (conv.is_note_to_self) {
    preview = "Notes to yourself";
  }

  return (
    <button
      className={`${s.row} ${selected ? s.rowSelected : ""}`}
      onClick={() => onSelect(conv.id)}
      aria-current={selected ? "true" : undefined}
      data-conversation-id={conv.id}
    >
      <ConversationAvatar conv={conv} size={48} online={peerPresence?.is_online} />
      <div className={s.rowBody}>
        <div className={s.rowTop}>
          <span className={s.rowName}>
            <span>{conv.title}</span>
            {conv.is_note_to_self && <Icon name="verified" size={16} style={{ color: "var(--accent)", flexShrink: 0 }} />}
            {conv.is_muted && <Icon name="bellOff" size={14} className={s.rowMuted} />}
          </span>
          {m && <span className={`${s.rowTime} ${unread ? s.rowTimeUnread : ""}`}>{listTime(m.created_at, now)}</span>}
        </div>
        <div className={s.rowBottom}>
          <span className={`${s.rowPreview} ${unread ? s.rowPreviewUnread : ""}`}>{preview}</span>
          {conv.is_pinned && !unread && <Icon name="pin" size={14} className={s.pinIcon} />}
          {/* Signal shows the delivery status on the right, under the time */}
          {!unread && mine && m?.status && !typers.length && !hasDraft && (
            <span className={s.statusWrap}>
              <StatusIcon status={m.status} size={13} />
            </span>
          )}
          {unread && (
            <span className={`${s.unreadBadge} ${conv.is_muted ? s.unreadBadgeMuted : ""}`}>
              {/* "Mark as unread" with nothing new shows an empty badge, like Signal */}
              {conv.unread_count > 99 ? "99+" : conv.unread_count || ""}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

export const ConversationRow = memo(ConversationRowImpl);
