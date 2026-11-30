"use client";
import { memo, useState, type ReactNode } from "react";
import { UserAvatar } from "@/components/common/Avatar";
import { Menu, useMenu, type MenuItem } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { useNow } from "@/hooks/useNow";
import { emit } from "@/hooks/useKeyboardShortcuts";
import { api, mediaUrl } from "@/lib/api";
import { contactNameColor } from "@/lib/colors";
import { bubbleTime, fileSize } from "@/lib/format";
import { nameOf } from "@/lib/messageText";
import type { Attachment, Conversation, Message } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./chat.module.css";
import { StatusIcon } from "./MessageStatus";
import { ReactionPicker } from "./ReactionPicker";

interface Props {
  m: Message;
  conv: Conversation;
  own: boolean;
  first: boolean;
  last: boolean;
  flash: boolean;
  onQuoteClick: (id: number) => void;
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;

function linkify(text: string): ReactNode[] {
  return text.split(URL_RE).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className={s.link}>
        {part}
      </a>
    ) : (
      part
    ),
  );
}

/** 1–3 emoji and nothing else → render large without a bubble. */
function isJumbomoji(text: string): boolean {
  if (!text || text.length > 24) return false;
  if (!/^[\p{Extended_Pictographic}\p{Emoji_Component}‍️\s]+$/u.test(text)) return false;
  if (/^[\d#*\s]+$/.test(text)) return false;
  const count =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text.trim())].length
      : [...text.trim()].length;
  return count <= 3;
}

function AttachmentView({ att, onlyContent, meta }: { att: Attachment; onlyContent: boolean; meta: ReactNode }) {
  const openModal = useUI((st) => st.openModal);
  const url = mediaUrl(att.url)!;
  if (att.is_image) {
    return (
      <div
        className={`${s.imageWrap} ${onlyContent ? s.imageOnly : ""}`}
        onClick={() => openModal({ kind: "lightbox", url, name: att.file_name })}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={s.image} src={url} alt={att.file_name} loading="lazy" />
        {onlyContent && meta}
      </div>
    );
  }
  return (
    <a className={s.file} href={url} target="_blank" rel="noopener noreferrer" download={att.file_name}>
      <span className={s.fileIcon}>
        <Icon name="file" size={22} />
      </span>
      <span>
        <span className={s.fileName}>{att.file_name}</span>
        <span className={s.fileSize}>{fileSize(att.size_bytes)}</span>
      </span>
    </a>
  );
}

function MessageBubbleImpl({ m, conv, own, first, last, flash, onQuoteClick }: Props) {
  const me = useAuth((st) => st.me!);
  const users = useChat((st) => st.users);
  const setReplyTo = useChat((st) => st.setReplyTo);
  const retry = useChat((st) => st.retry);
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);
  const now = useNow();
  const menu = useMenu();
  const [pickerAnchor, setPickerAnchor] = useState<DOMRect | null>(null);

  const isGroup = conv.type === "group";
  const pending = m.id < 0;
  const canInteract = !pending && !m.deleted;
  const jumbo = !m.deleted && !m.attachments.length && !m.reply_to && isJumbomoji(m.body);
  const image = m.attachments.find((a) => a.is_image);
  const imageOnly = !!image && !m.body && m.attachments.length === 1;
  const showMeta = last || m.status === "failed" || m.status === "sending";

  const myReaction = m.reactions.find((r) => r.user_id === me.id)?.emoji;
  const reactionGroups = Object.entries(
    m.reactions.reduce<Record<string, number[]>>((acc, r) => ((acc[r.emoji] ??= []).push(r.user_id), acc), {}),
  );

  const react = async (emoji: string) => {
    setPickerAnchor(null);
    try {
      if (myReaction === emoji) await api.unreact(m.id);
      else await api.react(m.id, emoji);
    } catch {
      toast("Couldn't react to this message");
    }
  };

  const reply = () => {
    setReplyTo(conv.id, m);
    emit("focus-composer");
  };

  const menuItems: MenuItem[] = [
    ...(m.status === "failed" && m.client_id ? [{ label: "Send again", icon: "send" as const, onSelect: () => void retry(conv.id, m.client_id!) }] : []),
    ...(canInteract
      ? [
          { label: "Reply", icon: "reply" as const, onSelect: reply },
          {
            label: "React",
            icon: "smile" as const,
            onSelect: () => setPickerAnchor(menu.anchor),
          },
        ]
      : []),
    ...(m.body && !m.deleted
      ? [
          {
            label: "Copy text",
            icon: "copy" as const,
            onSelect: () => navigator.clipboard?.writeText(m.body).then(() => toast("Copied text to clipboard")),
          },
        ]
      : []),
    ...(canInteract ? [{ label: "Info", icon: "info" as const, onSelect: () => openModal({ kind: "messageInfo", message: m }) }] : []),
    ...(own && canInteract
      ? [
          { label: "", divider: true, onSelect: () => {} },
          {
            label: "Delete for everyone",
            icon: "trash" as const,
            danger: true,
            onSelect: () =>
              openModal({
                kind: "confirm",
                title: "Delete for everyone?",
                body: "This message will be deleted for everyone in the chat.",
                confirmLabel: "Delete",
                danger: true,
                onConfirm: () => api.deleteMessage(m.id).catch(() => toast("Couldn't delete the message")),
              }),
          },
        ]
      : []),
  ];

  const metaContent = (
    <>
      {m.expires_at && <Icon name="timer" size={12} />}
      {m.status === "failed" ? (
        <button className={s.metaRetry} onClick={() => m.client_id && retry(conv.id, m.client_id)}>
          Not sent. Click to retry
        </button>
      ) : (
        <span title={new Date(m.created_at).toLocaleString()}>{bubbleTime(m.created_at, now)}</span>
      )}
      {own && m.status && m.status !== "failed" && <StatusIcon status={m.status} />}
    </>
  );
  const meta = showMeta && <span className={s.meta}>{metaContent}</span>;
  const overlayMeta = <span className={`${s.meta} ${s.metaOverlay}`}>{metaContent}</span>;

  const sender = !own && isGroup && m.sender_id ? users[m.sender_id] : undefined;
  const classes = [
    s.row,
    own ? `${s.rowOut} ${s.out}` : s.in,
    first && s.rowClusterStart,
    !first && s.notFirst,
    !last && s.notLast,
    reactionGroups.length > 0 && s.rowHasReactions,
    flash && s.flash,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      data-mid={m.id}
      onContextMenu={(e) => {
        if (!menuItems.length) return;
        e.preventDefault();
        menu.openAt(e.clientX, e.clientY);
      }}
    >
      {isGroup && !own && (
        <div className={s.avatarSlot}>{last && sender && <UserAvatar user={sender} size={28} />}</div>
      )}

      <div className={s.stack}>
        <div className={`${s.bubble} ${jumbo ? s.jumbo : ""}`}>
          {first && sender && (
            <span className={s.sender} style={{ color: contactNameColor(sender.id) }}>
              {sender.nickname || sender.display_name}
            </span>
          )}
          {m.reply_to && (
            <button className={s.quote} onClick={() => onQuoteClick(m.reply_to!.id)}>
              <span className={s.quoteName}>{nameOf(m.reply_to.sender_id, me.id, users)}</span>
              <span className={s.quoteText}>
                {m.reply_to.deleted
                  ? "This message was deleted."
                  : m.reply_to.body || (m.reply_to.attachment?.is_image ? "📷 Photo" : m.reply_to.attachment?.file_name)}
              </span>
            </button>
          )}
          {m.deleted ? (
            <span className={s.deleted}>{own ? "You deleted this message." : "This message was deleted."}</span>
          ) : (
            <>
              {m.attachments.map((a) => (
                <AttachmentView key={a.id} att={a} onlyContent={imageOnly} meta={showMeta ? overlayMeta : null} />
              ))}
              {m.body && linkify(m.body)}
            </>
          )}
          {!imageOnly && meta}
        </div>

        {reactionGroups.length > 0 && (
          <div className={s.reactions}>
            {reactionGroups.map(([emoji, ids]) => (
              <button
                key={emoji}
                className={`${s.reactionPill} ${ids.includes(me.id) ? s.reactionMine : ""}`}
                title={ids.map((id) => nameOf(id, me.id, users)).join(", ")}
                onClick={() => void react(emoji)}
              >
                {emoji}
                {ids.length > 1 && <span>{ids.length}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {menuItems.length > 0 && (
        <div className={`${s.actions} ${menu.anchor || pickerAnchor ? s.actionsOpen : ""}`}>
          {canInteract && (
            <button
              className={s.actionBtn}
              aria-label="React"
              title="React"
              onClick={(e) => setPickerAnchor(e.currentTarget.getBoundingClientRect())}
            >
              <Icon name="smile" size={18} />
            </button>
          )}
          {canInteract && (
            <button className={s.actionBtn} aria-label="Reply" title="Reply" onClick={reply}>
              <Icon name="reply" size={18} />
            </button>
          )}
          <button className={s.actionBtn} aria-label="More actions" title="More actions" onClick={menu.open}>
            <Icon name="more" size={18} />
          </button>
        </div>
      )}

      {menu.anchor && <Menu anchor={menu.anchor} onClose={menu.close} items={menuItems} />}
      {pickerAnchor && (
        <ReactionPicker anchor={pickerAnchor} selected={myReaction} onPick={react} onClose={() => setPickerAnchor(null)} />
      )}
    </div>
  );
}

export const MessageBubble = memo(MessageBubbleImpl);
