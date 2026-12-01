/** Human-readable text for messages: previews and system events,
 * phrased from the viewer's point of view ("You added Meera"). */
import { firstName, timerLabel } from "./format";
import type { Message, User } from "./types";

type Users = Record<number, User>;

export function nameOf(userId: number | null | undefined, meId: number, users: Users, opts: { you?: string } = {}) {
  if (userId == null) return "Someone";
  if (userId === meId) return opts.you ?? "You";
  const u = users[userId];
  return u ? u.nickname || u.display_name || u.phone : "Unknown";
}

const list = (ids: number[], meId: number, users: Users) => {
  const names = ids.map((id) => nameOf(id, meId, users, { you: "you" }));
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

export function systemText(m: Message, meId: number, users: Users): string {
  const meta = m.meta;
  if (!meta) return "";
  const actor = nameOf(meta.actor_id, meId, users);
  switch (meta.event) {
    case "group_created":
      return `${actor} created the group.`;
    case "member_added":
      return `${actor} added ${list(meta.target_ids, meId, users)}.`;
    case "member_removed":
      return `${actor} removed ${list(meta.target_ids, meId, users)}.`;
    case "member_left":
      return `${actor} left the group.`;
    case "role_changed":
      return meta.role === "admin"
        ? `${actor} made ${list(meta.target_ids, meId, users)} an admin.`
        : `${actor} revoked admin privileges from ${list(meta.target_ids, meId, users)}.`;
    case "title_changed":
      return `${actor} changed the group name to "${meta.title}".`;
    case "message_pinned":
      return `${actor} pinned a message.`;
    case "timer_changed":
      return meta.seconds
        ? `${actor} set the disappearing message timer to ${timerLabel(meta.seconds)}.`
        : `${actor} disabled disappearing messages.`;
  }
}

/** One-line preview used in the chat list, notifications and quotes. */
export function describeMessage(m: Message, meId: number, users: Users): string {
  if (m.kind === "system") return systemText(m, meId, users);
  if (m.deleted) return "This message was deleted.";
  if (m.body) return m.body;
  const att = m.attachments[0];
  if (!att) return "";
  return att.is_image ? "📷 Photo" : `📎 ${att.file_name}`;
}

export const senderLabel = (m: Message, meId: number, users: Users) =>
  m.sender_id === meId ? "You" : firstName(nameOf(m.sender_id, meId, users));
