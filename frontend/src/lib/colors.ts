/**
 * Avatar colour palette. Keys match `avatar_color` in the DB (A100…A190).
 * Each entry is [background, foreground] — Signal-style pastel tile with a
 * saturated initial.
 */
export const AVATAR_COLORS: Record<string, { bg: string; fg: string }> = {
  A100: { bg: "#E3E3FE", fg: "#3838F5" },
  A110: { bg: "#DDE7FC", fg: "#1251D3" },
  A120: { bg: "#D8E8F0", fg: "#086DA0" },
  A130: { bg: "#CDE4CD", fg: "#067906" },
  A140: { bg: "#EAE0FD", fg: "#661AFF" },
  A150: { bg: "#F5E3FE", fg: "#9F00F0" },
  A160: { bg: "#F6D8EC", fg: "#B8057C" },
  A170: { bg: "#F5D7D7", fg: "#BE0404" },
  A180: { bg: "#FEF5D0", fg: "#836B01" },
  A190: { bg: "#EAE6D5", fg: "#7D6F40" },
};

export const AVATAR_COLOR_KEYS = Object.keys(AVATAR_COLORS);

export const avatarColor = (key: string | null | undefined) => AVATAR_COLORS[key ?? ""] ?? AVATAR_COLORS.A100;

/** Sender-name colours inside group bubbles (readable on light & dark). */
const NAME_COLORS = ["#d00b4d", "#c20ab8", "#7f3fe5", "#3e5ee6", "#0f7ea6", "#09806b", "#4e8a08", "#b05800", "#c73800", "#cf1c63"];
export const contactNameColor = (userId: number) => NAME_COLORS[userId % NAME_COLORS.length];
