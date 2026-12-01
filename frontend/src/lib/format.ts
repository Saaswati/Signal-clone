/** Date/size/name formatting, following Signal's conventions. */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const timeOfDay = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** Conversation list timestamp: "Now", "5m", "10:42 AM", "Mon", "Nov 3". */
export function listTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const diff = now.getTime() - d.getTime();
  if (diff < MINUTE) return "Now";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m`;
  if (isSameDay(d, now)) return timeOfDay(d);
  if (diff < 6 * DAY) return d.toLocaleDateString([], { weekday: "short" });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString([], { month: "short", day: "numeric" });
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

/** Inside a bubble: relative for the first hour, then clock time. */
export function bubbleTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const diff = now.getTime() - d.getTime();
  if (diff < MINUTE) return "Now";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m`;
  return timeOfDay(d);
}

/** Date separator: "Today", "Yesterday", "Monday", "Mon, Nov 3". */
export function daySeparator(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (isSameDay(d, now)) return "Today";
  const yesterday = new Date(now.getTime() - DAY);
  if (isSameDay(d, yesterday)) return "Yesterday";
  if (now.getTime() - d.getTime() < 6 * DAY) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export const dayKey = (iso: string) => new Date(iso).toDateString();

export function lastSeen(iso: string, now = new Date()): string {
  const diff = now.getTime() - new Date(iso).getTime();
  if (diff < MINUTE) return "Last seen just now";
  if (diff < HOUR) return `Last seen ${Math.floor(diff / MINUTE)}m ago`;
  if (diff < DAY) return `Last seen ${Math.floor(diff / HOUR)}h ago`;
  return `Last seen ${listTime(iso, now)}`;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter((p) => /\p{L}|\p{N}/u.test(p[0] ?? ""));
  if (!parts.length) return "";
  const first = [...parts[0]][0] ?? "";
  const last = parts.length > 1 ? [...parts[parts.length - 1]][0] ?? "" : "";
  return (first + last).toUpperCase();
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** "+919800000001" -> "+91 98000 00001" (light formatting for display). */
export function prettyPhone(phone: string): string {
  if (phone.startsWith("+91") && phone.length === 13) return `+91 ${phone.slice(3, 8)} ${phone.slice(8)}`;
  if (phone.startsWith("+1") && phone.length === 12)
    return `+1 (${phone.slice(2, 5)}) ${phone.slice(5, 8)}-${phone.slice(8)}`;
  return phone;
}

/** Local "national" format, as Signal shows under your name:
 * "+917009059384" -> "070090 59384", "+15550100007" -> "(555) 010-0007". */
export function nationalPhone(phone: string): string {
  if (phone.startsWith("+91") && phone.length === 13) return `0${phone.slice(3, 8)} ${phone.slice(8)}`;
  if (phone.startsWith("+1") && phone.length === 12) return `(${phone.slice(2, 5)}) ${phone.slice(5, 8)}-${phone.slice(8)}`;
  return phone;
}

export const DISAPPEARING_OPTIONS: { label: string; seconds: number }[] = [
  { label: "Off", seconds: 0 },
  { label: "30 seconds", seconds: 30 },
  { label: "5 minutes", seconds: 300 },
  { label: "1 hour", seconds: 3600 },
  { label: "8 hours", seconds: 8 * 3600 },
  { label: "1 day", seconds: 86400 },
  { label: "1 week", seconds: 7 * 86400 },
  { label: "4 weeks", seconds: 28 * 86400 },
];

export function timerLabel(seconds: number): string {
  return DISAPPEARING_OPTIONS.find((o) => o.seconds === seconds)?.label ?? `${seconds}s`;
}

/** Short form for the header badge: "30s", "5m", "1h", "1d", "1w". */
export function timerShort(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
  if (seconds < 7 * 86400) return `${Math.round(seconds / 86400)}d`;
  return `${Math.round(seconds / (7 * 86400))}w`;
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
