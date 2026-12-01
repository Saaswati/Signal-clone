"use client";
/**
 * The timeline. Responsibilities:
 *  - group messages into clusters (same sender, < 3 min apart, same day)
 *  - date separators and the "Unread messages" divider
 *  - scroll management: open at the unread divider/bottom, stick to bottom
 *    as messages arrive, keep position when older pages load above
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ConversationAvatar, UserAvatar } from "@/components/common/Avatar";
import { Spinner } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { useNow } from "@/hooks/useNow";
import { dayKey, daySeparator } from "@/lib/format";
import { commonGroups, commonGroupsLine, groupMembersLine } from "@/lib/people";
import { systemText } from "@/lib/messageText";
import type { Conversation, Message } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./chat.module.css";
import { MessageBubble } from "./MessageBubble";

const CLUSTER_GAP_MS = 3 * 60_000;

type Entry =
  | { kind: "date"; key: string; label: string }
  | { kind: "unread"; key: string; count: number }
  | { kind: "system"; key: string; m: Message }
  | { kind: "msg"; key: string; m: Message; own: boolean; first: boolean; last: boolean };

function buildEntries(items: Message[], meId: number, readPointer: number | null, now: Date): Entry[] {
  const senderOf = (m: Message) => (m.id < 0 ? meId : m.sender_id);
  const entries: Entry[] = [];
  const unreadCount =
    readPointer === null ? 0 : items.filter((m) => m.id > readPointer && m.kind === "text" && senderOf(m) !== meId).length;
  let unreadPlaced = false;
  let prev: Message | null = null;

  for (const m of items) {
    const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
    if (newDay) entries.push({ kind: "date", key: `d-${dayKey(m.created_at)}`, label: daySeparator(m.created_at, now) });

    if (!unreadPlaced && unreadCount && readPointer !== null && m.id > readPointer && m.kind === "text" && senderOf(m) !== meId) {
      entries.push({ kind: "unread", key: "unread", count: unreadCount });
      unreadPlaced = true;
    }

    if (m.kind === "system") {
      entries.push({ kind: "system", key: `m-${m.id}`, m });
      prev = m;
      continue;
    }

    const joins =
      prev &&
      !newDay &&
      prev.kind === "text" &&
      senderOf(prev) === senderOf(m) &&
      new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < CLUSTER_GAP_MS &&
      entries[entries.length - 1]?.kind === "msg";
    if (joins) (entries[entries.length - 1] as Extract<Entry, { kind: "msg" }>).last = false;
    entries.push({
      kind: "msg",
      key: m.client_id ? `c-${m.client_id}` : `m-${m.id}`,
      m,
      own: senderOf(m) === meId,
      first: !joins,
      last: true,
    });
    prev = m;
  }
  return entries;
}

export function MessageList({ conv, readPointerAtOpen }: { conv: Conversation; readPointerAtOpen: number | null }) {
  const me = useAuth((st) => st.me!);
  const bucket = useChat((st) => st.messages[conv.id]);
  const users = useChat((st) => st.users);
  const typingMap = useChat((st) => st.typing[conv.id]);
  const loadOlder = useChat((st) => st.loadOlder);
  const focusMessageId = useUI((st) => st.focusMessageId);
  const setFocusMessage = useUI((st) => st.setFocusMessage);
  const toast = useUI((st) => st.toast);
  const now = useNow();

  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const restore = useRef<{ height: number; top: number } | null>(null);
  const positioned = useRef(false);
  const [showJump, setShowJump] = useState(false);
  const [flashId, setFlashId] = useState<number | null>(null);

  const items = useMemo(
    () => (bucket?.items ?? []).filter((m) => !m.expires_at || new Date(m.expires_at).getTime() > now.getTime()),
    [bucket?.items, now],
  );
  const entries = useMemo(() => buildEntries(items, me.id, readPointerAtOpen, now), [items, me.id, readPointerAtOpen, now]);
  // Respect the privacy setting: with typing indicators off you don't see others'.
  const typers = me.typing_indicators_enabled ? Object.keys(typingMap ?? {}).map(Number).filter((id) => id !== me.id) : [];

  const scrollToBottom = (smooth = false) => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };

  const scrollToMessage = useCallback(
    (id: number) => {
      const el = scroller.current?.querySelector<HTMLElement>(`[data-mid="${id}"]`);
      if (!el) {
        toast("Original message not found");
        return;
      }
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      setFlashId(id);
      setTimeout(() => setFlashId((cur) => (cur === id ? null : cur)), 1600);
    },
    [toast],
  );

  // Initial position once the first page is in.
  useLayoutEffect(() => {
    if (positioned.current || !bucket?.loaded) return;
    positioned.current = true;
    const el = scroller.current;
    if (!el) return;
    if (focusMessageId) {
      scrollToMessage(focusMessageId);
      setFocusMessage(null);
      return;
    }
    const divider = el.querySelector<HTMLElement>("[data-unread-divider]");
    if (divider) el.scrollTop = divider.offsetTop - 60;
    else el.scrollTop = el.scrollHeight;
  }, [bucket?.loaded, focusMessageId, scrollToMessage, setFocusMessage]);

  // Search result clicked while this chat is already open.
  useEffect(() => {
    if (positioned.current && focusMessageId) {
      scrollToMessage(focusMessageId);
      setFocusMessage(null);
    }
  }, [focusMessageId, scrollToMessage, setFocusMessage]);

  // Keep position when older messages are prepended.
  const firstId = items[0]?.id;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && restore.current) {
      el.scrollTop = el.scrollHeight - restore.current.height + restore.current.top;
      restore.current = null;
    }
  }, [firstId]);

  // Stick to the bottom for new messages (always for our own).
  const last = items[items.length - 1];
  const lastKey = last ? `${last.id}:${last.client_id}` : "";
  useLayoutEffect(() => {
    if (!positioned.current || !last) return;
    const mine = last.id < 0 || last.sender_id === me.id;
    if (atBottom.current || mine) scrollToBottom(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey, typers.length]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    atBottom.current = distance < 120;
    setShowJump(distance > 400);
    if (el.scrollTop < 120 && bucket?.hasMore && !bucket.loading) {
      restore.current = { height: el.scrollHeight, top: el.scrollTop };
      void loadOlder(conv.id);
    }
  };

  const typingUser = typers.length ? users[typers[0]] : undefined;

  return (
    <>
      <div className={s.timeline} ref={scroller} onScroll={onScroll} role="log" aria-live="polite">
        <div className={s.timelineInner}>
          {bucket?.loading && (
            <div className={s.loadingOlder}>
              <Spinner />
            </div>
          )}
          {bucket?.loaded && !bucket.hasMore && <Hero conv={conv} />}

          {entries.map((e) => {
            if (e.kind === "date") return <div key={e.key} className={s.dateSep}>{e.label}</div>;
            if (e.kind === "unread")
              return (
                <div key={e.key} className={s.unreadSep} data-unread-divider>
                  {e.count} Unread message{e.count === 1 ? "" : "s"}
                </div>
              );
            if (e.kind === "system")
              return (
                <div key={e.key} className={s.system} data-mid={e.m.id}>
                  {e.m.meta?.event === "timer_changed" ? <Icon name="timer" size={14} /> : e.m.meta?.event === "group_created" ? <Icon name="users" size={14} /> : null}
                  {systemText(e.m, me.id, users)}
                </div>
              );
            return (
              <MessageBubble
                key={e.key}
                m={e.m}
                conv={conv}
                own={e.own}
                first={e.first}
                last={e.last}
                flash={flashId === e.m.id}
                onQuoteClick={scrollToMessage}
              />
            );
          })}

          {typers.length > 0 && (
            <div className={`${s.row} ${s.rowClusterStart} ${s.in}`}>
              {conv.type === "group" && (
                <div className={s.avatarSlot}>{typingUser && <UserAvatar user={typingUser} size={28} />}</div>
              )}
              <div className={s.typing} aria-label="Typing">
                <i />
                <i />
                <i />
              </div>
            </div>
          )}
        </div>
      </div>
      {showJump && (
        <button className={s.scrollDown} onClick={() => scrollToBottom(true)} aria-label="Scroll to latest message">
          <Icon name="chevronDown" size={22} />
        </button>
      )}
    </>
  );
}

/** Top-of-chat card (Signal's "conversation hero"): avatar overlapping a
 * rounded bordered card, the name (opens the About card in 1:1 chats), a
 * "Name not verified" chip for people outside your contacts, and a line
 * about shared groups / group members. */
function Hero({ conv }: { conv: Conversation }) {
  const meId = useAuth((st) => st.me!.id);
  const conversations = useChat((st) => st.conversations);
  const openModal = useUI((st) => st.openModal);
  const peer = conv.peer;

  let chip: React.ReactNode = null;
  let line: React.ReactNode = null;
  let about = "";
  if (conv.is_note_to_self) {
    chip = (
      <span className={s.heroChip}>
        <Icon name="checkCircle" size={16} strokeWidth={1.8} />
        Official chat
      </span>
    );
    about = "You can add notes for yourself in this chat. If your account has any linked devices, new notes will be synced.";
  } else if (conv.type === "group") {
    const others = conv.members.filter((m) => m.user.id !== meId);
    if (others.length && !others.some((m) => m.user.is_contact)) chip = <UnverifiedChip />;
    line = <HeroLine>{groupMembersLine(others.map((m) => m.user.nickname || m.user.display_name))}</HeroLine>;
    about = conv.description;
  } else if (peer) {
    if (!peer.is_contact) chip = <UnverifiedChip />;
    line = <HeroLine>{commonGroupsLine(commonGroups(conversations, peer.id))}</HeroLine>;
  }

  const name = (
    <>
      <span>{conv.title}</span>
      {conv.is_note_to_self && <Icon name="verified" size={20} className={s.verified} />}
    </>
  );
  return (
    <div className={s.hero}>
      <span className={s.heroAvatar}>
        <ConversationAvatar conv={conv} size={60} />
      </span>
      {peer && !conv.is_note_to_self ? (
        <button className={`${s.heroName} ${s.heroNameLink}`} onClick={() => openModal({ kind: "contactAbout", userId: peer.id })}>
          {name}
          <Icon name="chevronRight" size={18} strokeWidth={2.2} className={s.heroChevron} />
        </button>
      ) : (
        <div className={s.heroName}>{name}</div>
      )}
      {chip}
      {line}
      {about && <div className={s.heroAbout}>{about}</div>}
    </div>
  );
}

function UnverifiedChip() {
  return (
    <span className={`${s.heroChip} ${s.heroChipUnverified}`}>
      <Icon name="userQuestion" size={15} strokeWidth={1.8} />
      Name not verified
    </span>
  );
}

function HeroLine({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.heroLine}>
      <Icon name="users" size={15} />
      <span>{children}</span>
    </div>
  );
}
