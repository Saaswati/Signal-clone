/**
 * Conversations, messages, typing and presence.
 *
 * Optimistic sending: a message is inserted immediately with a temporary
 * negative id and status "sending". It is reconciled with the server copy by
 * `client_id`, whichever arrives first — the POST response or the WebSocket
 * echo — so it never duplicates.
 */
import { create } from "zustand";
import { api, ApiError } from "@/lib/api";
import { uid } from "@/lib/format";
import type { Attachment, Conversation, Message, MessageStatus, Reaction, User } from "@/lib/types";

interface MessageBucket {
  items: Message[];
  hasMore: boolean;
  loading: boolean;
  loaded: boolean;
}

interface Presence {
  is_online: boolean;
  last_seen_at: string;
}

const STATUS_RANK: Record<MessageStatus, number> = { failed: 0, sending: 1, sent: 2, delivered: 3, read: 4 };
/** Statuses only move forward (a late "delivered" must not undo "read"). */
const advance = (current: MessageStatus | null, next: MessageStatus) =>
  !current || STATUS_RANK[next] > STATUS_RANK[current] ? next : current;

let tempIdSeq = -1;

interface ChatState {
  conversations: Record<number, Conversation>;
  loaded: boolean;
  selectedId: number | null;
  messages: Record<number, MessageBucket>;
  /** conversationId -> userId -> expiry timestamp (ms) */
  typing: Record<number, Record<number, number>>;
  presence: Record<number, Presence>;
  users: Record<number, User>;
  replyTo: Record<number, Message | null>;
  /** Message currently being edited in each conversation's composer. */
  editing: Record<number, Message | null>;
  drafts: Record<number, string>;

  loadConversations: () => Promise<void>;
  refreshConversation: (id: number) => Promise<Conversation | null>;
  upsertConversation: (c: Conversation) => void;
  removeConversation: (id: number) => void;
  select: (id: number | null) => void;

  loadMessages: (id: number, force?: boolean) => Promise<void>;
  loadOlder: (id: number) => Promise<void>;
  sendMessage: (id: number, body: string, attachments?: Attachment[]) => Promise<void>;
  retry: (conversationId: number, clientId: string) => Promise<void>;
  ingestMessage: (m: Message, meId: number) => void;
  applyStatus: (conversationId: number, updates: { id: number; status: MessageStatus }[]) => void;
  applyReactions: (conversationId: number, messageId: number, reactions: Reaction[]) => void;
  applyDeleted: (conversationId: number, messageId: number) => void;
  applyExpired: (conversationId: number, ids: number[]) => void;
  applyEdited: (conversationId: number, messageId: number, body: string, editedAt: string | null) => void;
  setEditing: (conversationId: number, m: Message | null) => void;
  markReadLocal: (conversationId: number, messageId: number) => void;
  setTyping: (conversationId: number, userId: number, isTyping: boolean) => void;
  applyPresence: (userId: number, p: Presence) => void;
  applyUser: (u: User) => void;
  setReplyTo: (conversationId: number, m: Message | null) => void;
  setDraft: (conversationId: number, text: string) => void;
  reset: () => void;
}

const initial = {
  conversations: {},
  loaded: false,
  selectedId: null,
  messages: {},
  typing: {},
  presence: {},
  users: {},
  replyTo: {},
  editing: {},
  drafts: {},
};

/** Collect every user we can see so sender names/avatars resolve anywhere. */
function harvestUsers(convs: Conversation[], users: Record<number, User>, presence: Record<number, Presence>) {
  const u = { ...users };
  const p = { ...presence };
  for (const c of convs) {
    for (const m of c.members) {
      u[m.user.id] = m.user;
      p[m.user.id] = { is_online: m.user.is_online, last_seen_at: m.user.last_seen_at };
    }
  }
  return { users: u, presence: p };
}

export const useChat = create<ChatState>((set, get) => {
  const patchMessages = (conversationId: number, fn: (items: Message[]) => Message[]) => {
    const bucket = get().messages[conversationId];
    if (!bucket) return;
    set({ messages: { ...get().messages, [conversationId]: { ...bucket, items: fn(bucket.items) } } });
  };

  const patchConversation = (id: number, fn: (c: Conversation) => Conversation) => {
    const c = get().conversations[id];
    if (c) set({ conversations: { ...get().conversations, [id]: fn(c) } });
  };

  /** Replace a temp message by client_id or id; otherwise append in order. */
  const upsertMessage = (items: Message[], m: Message): Message[] => {
    const idx = items.findIndex((x) => x.id === m.id || (m.client_id && x.client_id === m.client_id));
    if (idx >= 0) {
      const prev = items[idx];
      const merged = { ...m, status: m.status ? advance(prev.status === "sending" ? null : prev.status, m.status) : prev.status };
      const next = items.slice();
      next[idx] = merged;
      return next;
    }
    const next = [...items, m];
    // Keep chronological order; pending (negative id) messages stay last.
    next.sort((a, b) => (a.id < 0 ? Infinity : a.id) - (b.id < 0 ? Infinity : b.id));
    return next;
  };

  const doSend = async (conversationId: number, temp: Message, attachmentIds: number[]) => {
    try {
      const saved = await api.send(conversationId, {
        body: temp.body,
        client_id: temp.client_id!,
        reply_to_id: temp.reply_to?.id ?? null,
        attachment_ids: attachmentIds,
      });
      patchMessages(conversationId, (items) => upsertMessage(items, saved));
      patchConversation(conversationId, (c) => ({
        ...c,
        last_message: c.last_message && c.last_message.id > saved.id ? c.last_message : saved,
        last_activity_at: saved.created_at,
      }));
    } catch (e) {
      patchMessages(conversationId, (items) =>
        items.map((x) => (x.client_id === temp.client_id && x.id < 0 ? { ...x, status: "failed" } : x)),
      );
      if (e instanceof ApiError && e.status !== 0) console.warn("send failed:", e.message);
    }
  };

  return {
    ...initial,

    loadConversations: async () => {
      const list = await api.conversations();
      const map: Record<number, Conversation> = {};
      for (const c of list) map[c.id] = c;
      set({ conversations: map, loaded: true, ...harvestUsers(list, get().users, get().presence) });
    },

    refreshConversation: async (id) => {
      try {
        const c = await api.conversation(id);
        get().upsertConversation(c);
        return c;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) get().removeConversation(id);
        return null;
      }
    },

    upsertConversation: (c) =>
      set({ conversations: { ...get().conversations, [c.id]: c }, ...harvestUsers([c], get().users, get().presence) }),

    removeConversation: (id) => {
      const { [id]: _removed, ...rest } = get().conversations;
      set({ conversations: rest, selectedId: get().selectedId === id ? null : get().selectedId });
    },

    select: (id) => set({ selectedId: id }),

    loadMessages: async (id, force = false) => {
      const existing = get().messages[id];
      if (existing && (existing.loading || (existing.loaded && !force))) return;
      set({
        messages: {
          ...get().messages,
          [id]: { items: existing?.items ?? [], hasMore: existing?.hasMore ?? false, loading: true, loaded: existing?.loaded ?? false },
        },
      });
      try {
        const page = await api.messages(id);
        // Keep any still-pending optimistic messages on a forced resync.
        const pending = (get().messages[id]?.items ?? []).filter((m) => m.id < 0);
        set({
          messages: {
            ...get().messages,
            [id]: { items: [...page.messages, ...pending], hasMore: page.has_more, loading: false, loaded: true },
          },
        });
      } catch {
        set({ messages: { ...get().messages, [id]: { items: [], hasMore: false, loading: false, loaded: false } } });
      }
    },

    loadOlder: async (id) => {
      const bucket = get().messages[id];
      if (!bucket || bucket.loading || !bucket.hasMore) return;
      const oldest = bucket.items.find((m) => m.id > 0);
      if (!oldest) return;
      set({ messages: { ...get().messages, [id]: { ...bucket, loading: true } } });
      const page = await api.messages(id, oldest.id);
      const cur = get().messages[id];
      set({
        messages: {
          ...get().messages,
          [id]: { ...cur, items: [...page.messages, ...cur.items], hasMore: page.has_more, loading: false },
        },
      });
    },

    sendMessage: async (conversationId, body, attachments = []) => {
      const conv = get().conversations[conversationId];
      const reply = get().replyTo[conversationId];
      const now = new Date();
      const temp: Message = {
        id: tempIdSeq--,
        conversation_id: conversationId,
        sender_id: -1, // replaced by the server copy; UI treats negative ids as own
        client_id: uid(),
        kind: "text",
        body,
        meta: null,
        reply_to: reply
          ? { id: reply.id, sender_id: reply.sender_id, body: reply.body, deleted: false, attachment: reply.attachments[0] ?? null }
          : null,
        attachments,
        reactions: [],
        created_at: now.toISOString(),
        expires_at: conv?.disappearing_seconds ? new Date(now.getTime() + conv.disappearing_seconds * 1000).toISOString() : null,
        deleted: false,
        edited_at: null,
        is_forwarded: false,
        status: "sending",
      };
      patchMessages(conversationId, (items) => [...items, temp]);
      set({ replyTo: { ...get().replyTo, [conversationId]: null } });
      await doSend(conversationId, temp, attachments.map((a) => a.id));
    },

    retry: async (conversationId, clientId) => {
      const temp = get().messages[conversationId]?.items.find((m) => m.client_id === clientId && m.id < 0);
      if (!temp) return;
      patchMessages(conversationId, (items) => items.map((x) => (x === temp ? { ...x, status: "sending" } : x)));
      await doSend(conversationId, temp, temp.attachments.map((a) => a.id));
    },

    ingestMessage: (m, meId) => {
      // Decide "is this new?" before inserting, so replays (e.g. after a
      // reconnect) never double-count unread messages.
      const alreadyKnown =
        (get().messages[m.conversation_id]?.items.some((x) => x.id === m.id) ?? false) ||
        (get().conversations[m.conversation_id]?.last_message?.id ?? 0) >= m.id;
      patchMessages(m.conversation_id, (items) => upsertMessage(items, m));
      const before = get().conversations[m.conversation_id];
      // Muted + archived chats may stay archived (Settings → Chats); the
      // server decides, so ask it rather than guessing.
      const askServer = before?.is_archived && before.is_muted;
      patchConversation(m.conversation_id, (c) => {
        const isNewer = !c.last_message || c.last_message.id <= m.id;
        const fromOther = m.kind === "text" && m.sender_id !== meId;
        return {
          ...c,
          last_message: isNewer ? m : c.last_message,
          last_activity_at: isNewer ? m.created_at : c.last_activity_at,
          unread_count: fromOther && !alreadyKnown ? c.unread_count + 1 : c.unread_count,
          is_archived: askServer ? c.is_archived : false,
        };
      });
      if (askServer) void get().refreshConversation(m.conversation_id);
      // A message ends that sender's typing indicator.
      if (m.sender_id) get().setTyping(m.conversation_id, m.sender_id, false);
    },

    applyStatus: (conversationId, updates) => {
      const byId = new Map(updates.map((u) => [u.id, u.status]));
      patchMessages(conversationId, (items) =>
        items.map((m) => (byId.has(m.id) ? { ...m, status: advance(m.status, byId.get(m.id)!) } : m)),
      );
      patchConversation(conversationId, (c) =>
        c.last_message && byId.has(c.last_message.id)
          ? { ...c, last_message: { ...c.last_message, status: advance(c.last_message.status, byId.get(c.last_message.id)!) } }
          : c,
      );
    },

    applyReactions: (conversationId, messageId, reactions) =>
      patchMessages(conversationId, (items) => items.map((m) => (m.id === messageId ? { ...m, reactions } : m))),

    applyDeleted: (conversationId, messageId) => {
      const tombstone = (m: Message): Message => ({ ...m, deleted: true, body: "", attachments: [], reactions: [], reply_to: null });
      patchMessages(conversationId, (items) => items.map((m) => (m.id === messageId ? tombstone(m) : m)));
      patchConversation(conversationId, (c) =>
        c.last_message?.id === messageId ? { ...c, last_message: tombstone(c.last_message) } : c,
      );
    },

    applyExpired: (conversationId, ids) => {
      const gone = new Set(ids);
      patchMessages(conversationId, (items) => items.filter((m) => !gone.has(m.id)));
      const c = get().conversations[conversationId];
      if (c?.last_message && gone.has(c.last_message.id)) void get().refreshConversation(conversationId);
    },

    applyEdited: (conversationId, messageId, body, editedAt) => {
      const edit = (m: Message): Message => (m.id === messageId ? { ...m, body, edited_at: editedAt } : m);
      patchMessages(conversationId, (items) =>
        items.map((m) => {
          const next = edit(m);
          // Quotes of the edited message show the new text too.
          return next.reply_to?.id === messageId ? { ...next, reply_to: { ...next.reply_to, body } } : next;
        }),
      );
      patchConversation(conversationId, (c) => (c.last_message ? { ...c, last_message: edit(c.last_message) } : c));
    },

    setEditing: (conversationId, m) =>
      set({
        editing: { ...get().editing, [conversationId]: m },
        // Editing and replying are mutually exclusive, like Signal.
        replyTo: m ? { ...get().replyTo, [conversationId]: null } : get().replyTo,
      }),

    markReadLocal: (conversationId, messageId) =>
      patchConversation(conversationId, (c) => ({
        ...c,
        unread_count: 0,
        marked_unread: false,
        last_read_message_id: Math.max(c.last_read_message_id, messageId),
      })),

    setTyping: (conversationId, userId, isTyping) => {
      const current = { ...(get().typing[conversationId] ?? {}) };
      if (isTyping) current[userId] = Date.now() + 6000;
      else if (current[userId]) delete current[userId];
      else return;
      set({ typing: { ...get().typing, [conversationId]: current } });
    },

    applyPresence: (userId, p) => set({ presence: { ...get().presence, [userId]: p } }),

    applyUser: (u) => {
      const existing = get().users[u.id];
      // Keep viewer-specific fields (contact/nickname) from our own copy.
      const merged = existing ? { ...u, is_contact: existing.is_contact, nickname: existing.nickname } : u;
      const conversations = { ...get().conversations };
      for (const c of Object.values(conversations)) {
        if (!c.members.some((m) => m.user.id === u.id)) continue;
        const members = c.members.map((m) => (m.user.id === u.id ? { ...m, user: merged } : m));
        const isPeer = c.peer?.id === u.id;
        conversations[c.id] = {
          ...c,
          members,
          peer: isPeer ? merged : c.peer,
          title: isPeer ? merged.nickname || merged.display_name : c.title,
          avatar_url: isPeer ? merged.avatar_url : c.avatar_url,
          avatar_color: isPeer ? merged.avatar_color : c.avatar_color,
        };
      }
      set({ users: { ...get().users, [u.id]: merged }, conversations });
    },

    setReplyTo: (conversationId, m) =>
      set({
        replyTo: { ...get().replyTo, [conversationId]: m },
        editing: m ? { ...get().editing, [conversationId]: null } : get().editing,
      }),
    setDraft: (conversationId, text) => set({ drafts: { ...get().drafts, [conversationId]: text } }),
    reset: () => set({ ...initial }),
  };
});

/** Conversation list order: pinned first, then most recent activity. */
export function sortConversations(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    return new Date(b.last_activity_at).getTime() - new Date(a.last_activity_at).getTime();
  });
}
