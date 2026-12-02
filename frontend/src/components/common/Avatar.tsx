import { mediaUrl } from "@/lib/api";
import { avatarColor } from "@/lib/colors";
import { initials } from "@/lib/format";
import type { Conversation, User } from "@/lib/types";
import s from "./common.module.css";
import { Icon } from "./Icon";

const GROUP_COLORS = { bg: "#D4D4D4", fg: "#5F5F5F" };

interface Props {
  name: string;
  color: string;
  url?: string | null;
  size?: number;
  kind?: "user" | "group" | "note";
  online?: boolean;
}

export function Avatar({ name, color, url, size = 48, kind = "user", online }: Props) {
  // Signal draws groups without a photo as a grey tile, whatever their colour.
  const { bg, fg } = kind === "group" ? GROUP_COLORS : avatarColor(color);
  const src = mediaUrl(url);
  const text = initials(name);
  return (
    <span
      className={s.avatar}
      style={{ width: size, height: size, background: src ? undefined : bg, color: fg, fontSize: Math.round(size * (size <= 36 ? 0.5 : 0.4)) }}
      aria-hidden="true"
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={s.avatarImg} src={src} alt="" />
      ) : kind === "group" ? (
        <Icon name="group" size={size} strokeWidth={Math.max(0.75, 48 / size)} />
      ) : kind === "note" ? (
        <Icon name="note" size={Math.round(size * 0.66)} strokeWidth={1.7} />
      ) : text ? (
        text
      ) : (
        <Icon name="user" size={Math.round(size * 0.55)} />
      )}
      {online && <span className={s.onlineDot} />}
    </span>
  );
}

export function UserAvatar({ user, size, showPresence }: { user: User; size?: number; showPresence?: boolean }) {
  return (
    <Avatar
      name={user.nickname || user.display_name}
      color={user.avatar_color}
      url={user.avatar_url}
      size={size}
      online={showPresence && user.is_online}
    />
  );
}

export function ConversationAvatar({ conv, size, online }: { conv: Conversation; size?: number; online?: boolean }) {
  return (
    <Avatar
      name={conv.title}
      color={conv.avatar_color}
      url={conv.is_note_to_self ? null : conv.avatar_url}
      size={size}
      kind={conv.type === "group" ? "group" : conv.is_note_to_self ? "note" : "user"}
      online={online}
    />
  );
}
