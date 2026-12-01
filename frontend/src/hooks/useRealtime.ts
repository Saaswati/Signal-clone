/** Wires the WebSocket to the stores. Mounted once by AppShell. */
import { useEffect } from "react";
import { api } from "@/lib/api";
import { describeMessage } from "@/lib/messageText";
import { inChatSound, notifyIncoming } from "@/lib/notify";
import { usePrefs } from "@/store/prefs";
import { RealtimeSocket, socketRef } from "@/lib/socket";
import type { Message, ServerEvent } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";

/** Is the user actually looking at this conversation right now? */
export function isViewing(conversationId: number) {
  return (
    useChat.getState().selectedId === conversationId &&
    useUI.getState().nav === "chats" &&
    typeof document !== "undefined" &&
    document.visibilityState === "visible"
  );
}

export function markConversationRead(conversationId: number, messageId: number) {
  useChat.getState().markReadLocal(conversationId, messageId);
  api.markRead(conversationId, messageId).catch(() => {});
}

async function onIncoming(m: Message, meId: number) {
  const chat = useChat.getState();
  if (!chat.conversations[m.conversation_id]) {
    // First message of a new chat or group we were just added to.
    await chat.refreshConversation(m.conversation_id);
  }
  useChat.getState().ingestMessage(m, meId);
  if (m.kind !== "text" || m.sender_id === meId) return;

  // Our device has it: this is what turns the sender's tick into a double tick.
  socketRef.send({ type: "delivered", message_ids: [m.id] });

  if (isViewing(m.conversation_id)) {
    markConversationRead(m.conversation_id, m.id);
    inChatSound();
    return;
  }
  const conv = useChat.getState().conversations[m.conversation_id];
  if (!conv) return;
  const sender = useChat.getState().users[m.sender_id ?? 0];
  const senderName = sender?.nickname || sender?.display_name || "Someone";
  const onOpen = () => {
    useUI.getState().setNav("chats");
    useChat.getState().select(m.conversation_id);
  };

  if (conv.is_muted) {
    // Chat settings → Notifications → "While muted": mentions still notify.
    const mentionsAllowed = conv.while_muted === "mentions" || conv.while_muted === "mentions_calls";
    if (conv.type === "group" && mentionsAllowed && mentionsMe(m.body)) {
      notifyIncoming({ sender: senderName, title: `${senderName} @ ${conv.title}`, body: m.body, onOpen });
      return;
    }
    // "Unread reminders": at most one nudge per muted chat per hour.
    if (conv.unread_reminders) {
      const last = lastReminder.get(conv.id) ?? 0;
      if (Date.now() - last > REMINDER_EVERY_MS) {
        lastReminder.set(conv.id, Date.now());
        const n = useChat.getState().conversations[conv.id]?.unread_count ?? 1;
        notifyIncoming({ sender: conv.title, title: conv.title, body: `${n} unread message${n === 1 ? "" : "s"}`, onOpen });
      }
    }
    return;
  }

  notifyIncoming({
    sender: senderName,
    title: conv.type === "group" ? `${senderName} @ ${conv.title}` : conv.title,
    body: describeMessage(m, meId, useChat.getState().users),
    onOpen,
  });
}

const REMINDER_EVERY_MS = 60 * 60_000;
const lastReminder = new Map<number, number>();

/** "@Aarav" / "@aarav.01" in a message counts as mentioning me. */
function mentionsMe(body: string) {
  const me = useAuth.getState().me;
  if (!me || !body.includes("@")) return false;
  const text = body.toLowerCase();
  const handles = [me.display_name.split(" ")[0], me.display_name, me.username ?? ""]
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return handles.some((h) => text.includes(`@${h}`));
}

function handle(e: ServerEvent, meId: number) {
  const chat = useChat.getState();
  switch (e.type) {
    case "message.new":
      void onIncoming(e.message, meId);
      break;
    case "message.status":
      chat.applyStatus(e.conversation_id, e.updates);
      break;
    case "message.reactions": {
      // "Reaction notifications": someone reacted to one of my messages.
      const msg = chat.messages[e.conversation_id]?.items.find((x) => x.id === e.message_id);
      const before = new Set(msg?.reactions.map((r) => `${r.user_id}${r.emoji}`));
      chat.applyReactions(e.conversation_id, e.message_id, e.reactions);
      const added = e.reactions.find((r) => r.user_id !== meId && !before.has(`${r.user_id}${r.emoji}`));
      if (msg && msg.sender_id === meId && added && usePrefs.getState().reactionNotifications) {
        const u = chat.users[added.user_id];
        notifyIncoming({
          sender: u?.display_name ?? "Someone",
          title: u?.nickname || u?.display_name || "Someone",
          body: `Reacted ${added.emoji} to your message`,
          onOpen: () => {
            useUI.getState().setNav("chats");
            useChat.getState().select(e.conversation_id);
          },
        });
      }
      break;
    }
    case "message.deleted":
      chat.applyDeleted(e.conversation_id, e.message_id);
      break;
    case "message.expired":
    case "message.hidden":
      chat.applyExpired(e.conversation_id, e.message_ids);
      break;
    case "message.edited":
      chat.applyEdited(e.conversation_id, e.message_id, e.body, e.edited_at);
      break;
    case "conversation.changed":
      void chat.refreshConversation(e.conversation_id);
      break;
    case "conversation.removed": {
      const title = chat.conversations[e.conversation_id]?.title;
      chat.removeConversation(e.conversation_id);
      if (title) useUI.getState().toast(`You were removed from "${title}"`);
      break;
    }
    case "conversation.read":
      chat.markReadLocal(e.conversation_id, e.message_id);
      break;
    case "typing":
      chat.setTyping(e.conversation_id, e.user_id, e.is_typing);
      break;
    case "presence":
      chat.applyPresence(e.user_id, { is_online: e.is_online, last_seen_at: e.last_seen_at });
      break;
    case "user.updated":
      chat.applyUser(e.user);
      break;
  }
}

export function useRealtime() {
  const meId = useAuth((s) => s.me?.id);

  useEffect(() => {
    const token = localStorage.getItem("signal.token");
    if (!meId || !token) return;

    const socket = new RealtimeSocket(token, {
      onEvent: (e) => handle(e, meId),
      // On every (re)connect, resync whatever we may have missed.
      onOpen: () => {
        const chat = useChat.getState();
        void chat.loadConversations();
        if (chat.selectedId) void chat.loadMessages(chat.selectedId, true);
      },
      onStatusChange: (c) => useUI.getState().setConnected(c),
      // e.g. the server restarted with a fresh database and our token is
      // gone: /me answers 401, which signs us out and stops the retries.
      onHandshakeFailed: () => void api.me().catch(() => {}),
    });
    socketRef.set(socket);
    socket.connect();
    return () => {
      socket.close();
      socketRef.set(null);
    };
  }, [meId]);

  // Expire stale typing indicators (if the "stopped typing" event was lost).
  useEffect(() => {
    const t = setInterval(() => {
      const { typing } = useChat.getState();
      const now = Date.now();
      let changed = false;
      const next: typeof typing = {};
      for (const [cid, users] of Object.entries(typing)) {
        const alive = Object.fromEntries(Object.entries(users).filter(([, exp]) => exp > now));
        if (Object.keys(alive).length !== Object.keys(users).length) changed = true;
        next[Number(cid)] = alive;
      }
      if (changed) useChat.setState({ typing: next });
    }, 2000);
    return () => clearInterval(t);
  }, []);
}
