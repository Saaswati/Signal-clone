// Mirrors backend/app/schemas.py — the API contract.

export type ISODate = string;

export type WhileMuted = "none" | "mentions" | "calls" | "mentions_calls";

export interface User {
  id: number;
  phone: string;
  username: string | null;
  display_name: string;
  about: string;
  avatar_color: string;
  avatar_url: string | null;
  is_online: boolean;
  last_seen_at: ISODate;
  is_contact: boolean;
  nickname: string | null;
  /** Your private note about this contact. */
  note?: string | null;
}

export interface Me extends Omit<User, "is_contact" | "nickname"> {
  read_receipts_enabled: boolean;
  typing_indicators_enabled: boolean;
  keep_muted_archived: boolean;
  created_at: ISODate;
}

export interface Attachment {
  id: number;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  url: string;
  is_image: boolean;
}

export interface Reaction {
  user_id: number;
  emoji: string;
}

export interface ReplyPreview {
  id: number;
  sender_id: number | null;
  body: string;
  deleted: boolean;
  attachment: Attachment | null;
}

/** "sending" and "failed" exist only on the client, before the server answers. */
export type MessageStatus = "sending" | "failed" | "sent" | "delivered" | "read";

export type SystemEvent =
  | { event: "group_created"; actor_id: number; title: string }
  | { event: "member_added"; actor_id: number; target_ids: number[] }
  | { event: "member_removed"; actor_id: number; target_ids: number[] }
  | { event: "member_left"; actor_id: number; target_ids: number[] }
  | { event: "role_changed"; actor_id: number; target_ids: number[]; role: "admin" | "member" }
  | { event: "title_changed"; actor_id: number; title: string }
  | { event: "timer_changed"; actor_id: number; seconds: number }
  | { event: "message_pinned"; actor_id: number; message_id: number };

export interface Message {
  id: number;
  conversation_id: number;
  sender_id: number | null;
  client_id: string | null;
  kind: "text" | "system";
  body: string;
  meta: SystemEvent | null;
  reply_to: ReplyPreview | null;
  attachments: Attachment[];
  reactions: Reaction[];
  created_at: ISODate;
  expires_at: ISODate | null;
  deleted: boolean;
  edited_at: ISODate | null;
  is_forwarded: boolean;
  status: MessageStatus | null;
}

export interface Member {
  user: User;
  role: "admin" | "member";
  joined_at: ISODate;
}

export interface Conversation {
  id: number;
  type: "direct" | "group";
  title: string;
  description: string;
  avatar_color: string;
  avatar_url: string | null;
  is_note_to_self: boolean;
  peer: User | null;
  members: Member[];
  my_role: "admin" | "member";
  disappearing_seconds: number;
  is_muted: boolean;
  /** When a timed mute ends; null while muted "Always" or not muted. */
  muted_until?: string | null;
  is_pinned: boolean;
  /** "Mark as unread": shows an unread dot until the chat is opened. */
  marked_unread?: boolean;
  /** What still notifies while this chat is muted. */
  while_muted?: WhileMuted;
  /** Occasionally remind about unread messages while muted. */
  unread_reminders?: boolean;
  /** My bubble colour for this chat (palette id or "#rrggbb"); null = app-wide colour. */
  chat_color?: string | null;
  /** Pinned messages, most recently pinned first (up to 3). */
  pinned_messages?: Message[];
  /** 1:1 chats: I have blocked the other person. */
  is_blocked?: boolean;
  is_archived: boolean;
  unread_count: number;
  last_read_message_id: number;
  last_message: Message | null;
  created_at: ISODate;
  last_activity_at: ISODate;
}

export interface SearchResult {
  conversations: Conversation[];
  contacts: User[];
  messages: { conversation_id: number; conversation_title: string; message: Message }[];
}

// ---- Realtime events (server -> client)
export type ServerEvent =
  | { type: "message.new"; message: Message }
  | { type: "message.status"; conversation_id: number; updates: { id: number; status: MessageStatus }[] }
  | { type: "message.reactions"; conversation_id: number; message_id: number; reactions: Reaction[] }
  | { type: "message.deleted"; conversation_id: number; message_id: number }
  | { type: "message.expired"; conversation_id: number; message_ids: number[] }
  | { type: "message.hidden"; conversation_id: number; message_ids: number[] }
  | { type: "message.edited"; conversation_id: number; message_id: number; body: string; edited_at: ISODate }
  | { type: "conversation.changed"; conversation_id: number }
  | { type: "conversation.removed"; conversation_id: number }
  | { type: "conversation.read"; conversation_id: number; message_id: number }
  | { type: "typing"; conversation_id: number; user_id: number; is_typing: boolean }
  | { type: "presence"; user_id: number; is_online: boolean; last_seen_at: ISODate }
  | { type: "user.updated"; user: User }
  | { type: "pong" };
