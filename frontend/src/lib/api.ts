/** Thin typed wrapper around the REST API. */
import type { Attachment, Conversation, Me, Message, SearchResult, User, WhileMuted } from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
export const WS_URL = `${API_URL.replace(/^http/, "ws")}/ws`;

const TOKEN_KEY = "signal.token";

export const tokenStore = {
  get: (): string | null => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Called when the server says our session is gone (set by the auth store). */
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

async function request<T>(path: string, init: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.json !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection.");
  }

  if (res.status === 401) onUnauthorized();
  if (!res.ok) {
    let message = res.statusText || "Something went wrong";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") message = data.detail;
      else if (Array.isArray(data.detail) && data.detail[0]?.msg) message = data.detail[0].msg;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, message);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

/** Backend serves uploads at relative paths; make them absolute. */
export const mediaUrl = (path: string | null | undefined) =>
  !path ? null : path.startsWith("http") ? path : `${API_URL}${path}`;

const formWith = (file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return fd;
};

export const api = {
  // auth
  requestOtp: (phone: string) =>
    request<{ phone: string; is_registered: boolean; dev_code: string }>("/api/auth/request-otp", {
      method: "POST",
      json: { phone },
    }),
  verifyOtp: (phone: string, code: string) =>
    request<{ token: string; user: Me; is_new_user: boolean }>("/api/auth/verify-otp", {
      method: "POST",
      json: { phone, code },
    }),
  logout: () => request<void>("/api/auth/logout", { method: "POST" }),

  // profile
  me: () => request<Me>("/api/users/me"),
  updateMe: (patch: Partial<Pick<Me, "display_name" | "about" | "username" | "avatar_color" | "read_receipts_enabled" | "typing_indicators_enabled" | "keep_muted_archived">> & { remove_avatar?: boolean }) =>
    request<Me>("/api/users/me", { method: "PATCH", json: patch }),
  uploadAvatar: (file: File) => request<Me>("/api/users/me/avatar", { method: "POST", form: formWith(file) }),
  lookup: (by: { phone?: string; username?: string }) =>
    request<User>(`/api/users/lookup?${new URLSearchParams(by as Record<string, string>)}`),

  blockUser: (userId: number) => request<void>(`/api/users/${userId}/block`, { method: "PUT" }),
  unblockUser: (userId: number) => request<void>(`/api/users/${userId}/block`, { method: "DELETE" }),

  // contacts
  contacts: () => request<User[]>("/api/contacts"),
  addContact: (by: { phone?: string; username?: string; nickname?: string; note?: string }) =>
    request<User>("/api/contacts", { method: "POST", json: by }),
  removeContact: (userId: number) => request<void>(`/api/contacts/${userId}`, { method: "DELETE" }),

  // conversations
  conversations: () => request<Conversation[]>("/api/conversations"),
  conversation: (id: number) => request<Conversation>(`/api/conversations/${id}`),
  openDirect: (userId: number) =>
    request<Conversation>("/api/conversations/direct", { method: "POST", json: { user_id: userId } }),
  createGroup: (data: { title: string; member_ids: number[]; description?: string; avatar_color?: string }) =>
    request<Conversation>("/api/conversations/group", { method: "POST", json: data }),
  updateConversation: (
    id: number,
    patch: { title?: string; description?: string; avatar_color?: string; disappearing_seconds?: number },
  ) => request<Conversation>(`/api/conversations/${id}`, { method: "PATCH", json: patch }),
  updateMembership: (
    id: number,
    patch: {
      is_muted?: boolean;
      muted_until?: string | null;
      is_pinned?: boolean;
      is_archived?: boolean;
      marked_unread?: boolean;
      while_muted?: WhileMuted;
      unread_reminders?: boolean;
      chat_color?: string;
    },
  ) => request<Conversation>(`/api/conversations/${id}/me`, { method: "PATCH", json: patch }),
  /** "Delete" chat: clears the history for me only. */
  deleteChat: (id: number) => request<void>(`/api/conversations/${id}/messages`, { method: "DELETE" }),
  addMembers: (id: number, userIds: number[]) =>
    request<Conversation>(`/api/conversations/${id}/members`, { method: "POST", json: { user_ids: userIds } }),
  removeMember: (id: number, userId: number) =>
    request<void>(`/api/conversations/${id}/members/${userId}`, { method: "DELETE" }),
  setRole: (id: number, userId: number, role: "admin" | "member") =>
    request<Conversation>(`/api/conversations/${id}/members/${userId}`, { method: "PATCH", json: { role } }),

  // messages
  messages: (conversationId: number, before?: number) =>
    request<{ messages: Message[]; has_more: boolean }>(
      `/api/conversations/${conversationId}/messages?limit=50${before ? `&before=${before}` : ""}`,
    ),
  send: (
    conversationId: number,
    data: { body: string; client_id: string; reply_to_id?: number | null; attachment_ids?: number[] },
  ) => request<Message>(`/api/conversations/${conversationId}/messages`, { method: "POST", json: data }),
  markRead: (conversationId: number, messageId: number) =>
    request<void>(`/api/conversations/${conversationId}/read`, { method: "POST", json: { message_id: messageId } }),
  react: (messageId: number, emoji: string) =>
    request<void>(`/api/messages/${messageId}/reaction`, { method: "PUT", json: { emoji } }),
  unreact: (messageId: number) => request<void>(`/api/messages/${messageId}/reaction`, { method: "DELETE" }),
  deleteMessage: (messageId: number, scope: "everyone" | "me" = "everyone") =>
    request<void>(`/api/messages/${messageId}?scope=${scope}`, { method: "DELETE" }),
  pinMessage: (messageId: number) => request<void>(`/api/messages/${messageId}/pin`, { method: "PUT" }),
  unpinMessage: (messageId: number) => request<void>(`/api/messages/${messageId}/pin`, { method: "DELETE" }),
  editMessage: (messageId: number, body: string) =>
    request<Message>(`/api/messages/${messageId}`, { method: "PATCH", json: { body } }),
  forwardMessage: (messageId: number, conversationIds: number[]) =>
    request<Message[]>(`/api/messages/${messageId}/forward`, { method: "POST", json: { conversation_ids: conversationIds } }),
  exportHistory: async (): Promise<Blob> => {
    const token = tokenStore.get();
    const res = await fetch(`${API_URL}/api/users/me/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => null);
    if (!res || !res.ok) throw new ApiError(res?.status ?? 0, "Couldn't export your chats");
    return res.blob();
  },
  uploadAttachment: (file: File) => request<Attachment>("/api/attachments", { method: "POST", form: formWith(file) }),

  search: (q: string) => request<SearchResult>(`/api/search?q=${encodeURIComponent(q)}`),
};
