/** Line icon set (24×24, stroke = currentColor). Hand-drawn for this project. */
import type { CSSProperties, ReactNode } from "react";

/** Closed outline from a polar function r(θ), sampled finely so it renders
 * as a smooth curve. Used for the cog and the "appearance" badge. */
function polarPath(r: (t: number) => number, steps = 144): string {
  const pts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2 - Math.PI / 2;
    const rr = r(t);
    pts.push(`${(12 + rr * Math.cos(t)).toFixed(2)} ${(12 + rr * Math.sin(t)).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
}
/** Six rounded teeth: a squashed cosine gives flat-topped lobes. */
const GEAR = polarPath((t) => 7.2 + 1.8 * Math.max(0, Math.min(1, (Math.cos(6 * t) + 0.15) * 2.4)), 288);
/** Eight soft points, like a sun badge. */
const BADGE = polarPath((t) => 8.1 + 1.1 * Math.cos(8 * t));

const P = (d: string) => <path d={d} />;

const ICONS: Record<string, ReactNode> = {
  menu: P("M4.5 6.5h15 M4.5 12h15 M4.5 17.5h15"),
  chat: P("M12 3.8a8.2 8.2 0 1 1-3.9 15.4l-3.3 1a.6.6 0 0 1-.75-.75l1-3.3A8.2 8.2 0 0 1 12 3.8Z"),
  chatFill: <path d="M12 3.8a8.2 8.2 0 1 1-3.9 15.4l-3.3 1a.6.6 0 0 1-.75-.75l1-3.3A8.2 8.2 0 0 1 12 3.8Z" fill="currentColor" />,
  phone: P("M7.4 3.9 9.6 3.6l1.6 3.9-1.8 1.4a10.5 10.5 0 0 0 5.7 5.7l1.4-1.8 3.9 1.6-.3 2.2a2.2 2.2 0 0 1-2.4 1.9A15.8 15.8 0 0 1 5.5 6.3a2.2 2.2 0 0 1 1.9-2.4Z"),
  stories: (
    <>
      <rect x="9" y="3.6" width="10" height="16.8" rx="2.6" />
      {P("M6.3 5.6 4.6 6.4a1 1 0 0 0-.5 1.2l3.1 11.3")}
    </>
  ),
  storiesFill: (
    <>
      <rect x="9" y="3.6" width="10" height="16.8" rx="2.6" fill="currentColor" />
      {P("M6.3 5.6 4.6 6.4a1 1 0 0 0-.5 1.2l3.1 11.3")}
    </>
  ),
  settings: (
    <>
      <path d={GEAR} strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  settingsFill: (
    <>
      <path d={GEAR} fill="currentColor" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.9" fill="var(--icon-hole, #313131)" stroke="none" />
    </>
  ),
  account: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <circle cx="12" cy="10" r="3" />
      {P("M6.4 18.4c1.2-2.1 3.3-3.3 5.6-3.3s4.4 1.2 5.6 3.3")}
    </>
  ),
  heart: P("M12 19.6s-7.8-4.6-7.8-10a4.4 4.4 0 0 1 7.8-2.8 4.4 4.4 0 0 1 7.8 2.8c0 5.4-7.8 10-7.8 10Z"),
  appearance: (
    <>
      <path d={BADGE} strokeLinejoin="round" />
      {P("M12 8.4a3.6 3.6 0 0 1 0 7.2Z")}
      <path d="M12 8.4a3.6 3.6 0 0 1 0 7.2Z" fill="currentColor" />
      {P("M12 8.4a3.6 3.6 0 0 0 0 7.2")}
    </>
  ),
  dataUsage: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      {P("M12 3.6V12l6.2-5.6")}
    </>
  ),
  backup: (
    <>
      {P("M4.2 10.6A8 8 0 1 1 5 15.4 M3.9 6.8l.3 3.8 3.7-.6")}
      {P("M12 8v4.2l2.6 1.6")}
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      {P("M3.6 12h16.8 M12 3.6c2.3 2.4 3.4 5.2 3.4 8.4s-1.1 6-3.4 8.4c-2.3-2.4-3.4-5.2-3.4-8.4s1.1-6 3.4-8.4Z")}
    </>
  ),
  theme: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 3.6a8.4 8.4 0 0 1 0 16.8Z" fill="currentColor" />
    </>
  ),
  zoomIn: (
    <>
      <circle cx="10.6" cy="10.6" r="6.4" />
      {P("M15.3 15.3 19.8 19.8 M10.6 7.8v5.6 M7.8 10.6h5.6")}
    </>
  ),
  laptop: P("M5.5 6.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5V15h-13Z M3.5 15h17v1.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5Z M10.5 7.5h3"),
  verified: (
    <>
      <path
        d="M12 2.6l2.1 1.6 2.6-.3 1 2.4 2.4 1-.3 2.6 1.6 2.1-1.6 2.1.3 2.6-2.4 1-1 2.4-2.6-.3L12 21.4l-2.1-1.6-2.6.3-1-2.4-2.4-1 .3-2.6L2.6 12l1.6-2.1-.3-2.6 2.4-1 1-2.4 2.6.3Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M8.4 12.2l2.4 2.4 4.8-4.9" stroke="#fff" strokeWidth="1.9" />
    </>
  ),
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      {P("M8.4 12.2l2.4 2.4 4.8-4.9")}
    </>
  ),
  external: P("M13.5 4.5h6v6 M19.5 4.5l-8 8 M10 5.5H6.5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V14"),
  video: P("M3.5 7.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-9Z M15.5 10.2l5-3v9.6l-5-3"),
  compose: P("M11.2 4.6H7.4a2.8 2.8 0 0 0-2.8 2.8v9.2a2.8 2.8 0 0 0 2.8 2.8h9.2a2.8 2.8 0 0 0 2.8-2.8v-3.8 M17.3 4.3a1.6 1.6 0 0 1 2.4 2.4l-7 7-3.2.8.8-3.2Z"),
  more: (
    <>
      <circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      {P("M15.5 15.5 20 20")}
    </>
  ),
  filter: P("M4.5 7.5h15 M7.5 12h9 M10.2 16.5h3.6"),
  close: P("M6 6l12 12M18 6 6 18"),
  back: P("M15 5l-7 7 7 7"),
  plus: P("M12 5v14M5 12h14"),
  attach: P("M19.5 11.2l-7.6 7.6a4.8 4.8 0 0 1-6.8-6.8l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8.2 8.2a1.9 1.9 0 0 1-2.7-2.7l7.5-7.5"),
  mic: P("M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3Z M6 11a6 6 0 0 0 12 0 M12 17v3.5"),
  send: P("M12 18.5V6 M6.5 11.5 12 6l5.5 5.5"),
  smile: (
    <>
      <circle cx="12" cy="12" r="8.8" />
      {P("M8.5 14.2a4.5 4.5 0 0 0 7 0")}
      <circle cx="9.2" cy="9.8" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="9.8" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  reply: P("M9.5 6 4 11.5 9.5 17 M4.5 11.5H14a6 6 0 0 1 6 6v1"),
  lock: (
    <>
      <rect x="5.2" y="10.2" width="13.6" height="10.2" rx="2.4" />
      {P("M8.3 10.2V7.6a3.7 3.7 0 0 1 7.4 0v2.6")}
      <circle cx="12" cy="14.4" r="1.25" fill="currentColor" stroke="none" />
      {P("M12 15.2v1.8")}
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13" r="7.5" />
      {P("M12 9.5V13l2.3 1.6 M10 3h4")}
    </>
  ),
  // Timer with a slash (Disappearing messages, off).
  timerOff: (
    <>
      {P("M7.1 7.6A7.5 7.5 0 0 0 17.4 18.2 M9.3 6A7.5 7.5 0 0 1 19 15.6 M12 9.5v2 M10 3h4 M4 4l16 16")}
    </>
  ),
  // Bell with a small sound mark ("While muted").
  bellRing: P("M5.2 16.8h13.6c-1.3-1.3-1.9-2.6-1.9-4.4v-2.2a4.9 4.9 0 0 0-9.8 0v2.2c0 1.8-.6 3.1-1.9 4.4Z M10 19.6a2.2 2.2 0 0 0 4 0 M18.6 4.6a6 6 0 0 1 1.8 3.4"),
  // Circular arrow ("Unread reminders").
  refresh: P("M19 12a7 7 0 1 1-2.05-4.95 M17.2 3.8v3.6h-3.6"),
  alert: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      {P("M12 7.6v5.4")}
      <circle cx="12" cy="16.2" r=".5" fill="currentColor" />
    </>
  ),
  bell: P("M5.2 16.8h13.6c-1.3-1.3-1.9-2.6-1.9-4.4v-2.2a4.9 4.9 0 0 0-9.8 0v2.2c0 1.8-.6 3.1-1.9 4.4Z M10 19.6a2.2 2.2 0 0 0 4 0"),
  bellOff: P("M6 16.5h10.5 M17.5 13.6V10a5.5 5.5 0 0 0-8.4-4.6 M7.5 10v4.5L6 16.5 M10 19.5a2 2 0 0 0 4 0 M4 4l16 16"),
  pin: P("M14.5 3.8 20.2 9.5l-2.6.6-3.4 3.4-.4 3.9-2.6-2.6L5.6 20.4l-.8-.8 5.6-5.6-2.6-2.6 3.9-.4 3.4-3.4.6-2.6Z"),
  archive: P("M3.5 5h17v4.5h-17z M5 9.5V19h14V9.5 M10 13h4"),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      {P("M3.3 19a5.7 5.7 0 0 1 11.4 0 M16.8 6.2a3 3 0 0 1 0 5.6 M17.5 14.2a5 5 0 0 1 3.2 4.8")}
    </>
  ),
  /** Signal's default group avatar, drawn on the whole tile (use size = avatar
   * size). Measured from Signal Desktop: oval heads, flat-bottomed domes, the
   * left person standing behind the right one. */
  group: (
    <>
      <ellipse cx="9" cy="8.7" rx="1.75" ry="2.05" />
      <ellipse cx="14.85" cy="8.7" rx="1.75" ry="2.05" />
      {P("M9.6 12.65A3.5 3.5 0 0 0 5.5 16.1h3.9 M10.9 16.1a3.8 3.5 0 0 1 7.6 0Z")}
    </>
  ),
  userPlus: (
    <>
      <circle cx="10" cy="8.5" r="3.5" />
      {P("M3.5 19.5a6.5 6.5 0 0 1 13 0 M19 8v6M16 11h6")}
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.8" />
      {P("M5 20a7 7 0 0 1 14 0")}
    </>
  ),
  trash: P("M4.5 6.5h15 M9.5 6.5V4.5h5v2 M6.5 6.5l1 13h9l1-13 M10 10.5v6M14 10.5v6"),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      {P("M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2")}
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.8" />
      {P("M12 11v5.5")}
      <circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  camera: (
    <>
      {P("M4 8.5a2 2 0 0 1 2-2h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z")}
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  image: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.5" />
      {P("M4.5 17l4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5")}
    </>
  ),
  file: P("M7 3.5h6.5l4.5 4.5v12.5H7z M13.5 3.5V8H18"),
  download: P("M12 4v11 M7 10.5l5 5 5-5 M5 19.5h14"),
  chevronRight: P("M9 5.5l6.5 6.5L9 18.5"),
  chevronDown: P("M6 9.5l6 6 6-6"),
  logout: P("M14 4.5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h7 M11 12h9.5 M17 8.5l3.5 3.5-3.5 3.5"),
  link: P("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"),
  block: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      {P("M6 6l12 12")}
    </>
  ),
  check: P("M5 12.5l4.5 4.5L19 7.5"),
  shield: P("M12 3.5l7 3v5.5c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6.5l7-3Z M9 12l2 2 4-4"),
  palette: (
    <>
      {P("M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.9 1.4-2l-.3-.8c-.5-1.2.4-2.4 1.7-2.4H17a3.5 3.5 0 0 0 3.5-3.5C20.5 7 16.7 3.5 12 3.5Z")}
      <circle cx="7.8" cy="11" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="7.5" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="7.8" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  devices: (
    <>
      <rect x="3" y="5" width="13" height="10" rx="1.5" />
      {P("M2 18h11")}
      <rect x="16" y="9" width="6" height="11" rx="1.5" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8.8" />
      {P("M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6")}
      <circle cx="12" cy="16.8" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  keyboard: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      {P("M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8 14.2h8")}
    </>
  ),
  edit: P("M15.5 4.5l4 4L9 19H5v-4L15.5 4.5Z"),
  media: (
    <>
      <rect x="7" y="4.5" width="13" height="11" rx="2.5" />
      {P("M4 8.5v8a3 3 0 0 0 3 3h9 M7 13l3-3 2.5 2.5L15 10l5 4.5")}
      <circle cx="11" cy="8" r="1" />
    </>
  ),
  tag: (
    <>
      {P("M12.6 3.8h5.8a1.8 1.8 0 0 1 1.8 1.8v5.8a1.8 1.8 0 0 1-.53 1.27l-7.3 7.3a1.8 1.8 0 0 1-2.54 0l-5.8-5.8a1.8 1.8 0 0 1 0-2.54l7.3-7.3a1.8 1.8 0 0 1 1.27-.53Z")}
      <circle cx="16" cy="8" r="1.3" />
    </>
  ),
  plusCircle: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      {P("M12 8v8 M8 12h8")}
    </>
  ),
  note: (
    <>
      <rect x="5.2" y="3.4" width="13.6" height="17.2" rx="3.2" />
      {P("M8.6 8.2h6.8 M8.6 11.4h6.8 M8.6 14.6h6.8 M8.6 17.6h4.2")}
    </>
  ),
  at: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      {P("M15.5 8.5v5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8")}
    </>
  ),
  phoneFill: <path d="M7.4 3.9 9.6 3.6l1.6 3.9-1.8 1.4a10.5 10.5 0 0 0 5.7 5.7l1.4-1.8 3.9 1.6-.3 2.2a2.2 2.2 0 0 1-2.4 1.9A15.8 15.8 0 0 1 5.5 6.3a2.2 2.2 0 0 1 1.9-2.4Z" fill="currentColor" />,
  phonePlus: (
    <>
      {P("M6.4 4.9 8.6 4.6l1.6 3.9-1.8 1.4a10.5 10.5 0 0 0 5.7 5.7l1.4-1.8 3.9 1.6-.3 2.2a2.2 2.2 0 0 1-2.4 1.9A15.8 15.8 0 0 1 4.5 7.3a2.2 2.2 0 0 1 1.9-2.4Z")}
      {P("M17.5 2.8v6 M14.5 5.8h6")}
    </>
  ),
  phoneMissed: (
    <>
      {P("M7.4 3.9 9.6 3.6l1.6 3.9-1.8 1.4a10.5 10.5 0 0 0 5.7 5.7l1.4-1.8 3.9 1.6-.3 2.2a2.2 2.2 0 0 1-2.4 1.9A15.8 15.8 0 0 1 5.5 6.3a2.2 2.2 0 0 1 1.9-2.4Z")}
      {P("M14.6 3.6l5 5 M19.6 3.6l-5 5")}
    </>
  ),
  heartPlus: (
    <>
      {P("M11.2 18.6C8.4 16.8 4.2 13.4 4.2 9.6a4.4 4.4 0 0 1 7.8-2.8 4.4 4.4 0 0 1 7.6 2.2")}
      {P("M17.5 13.2v6.6 M14.2 16.5h6.6")}
    </>
  ),
  forward: P("M13.5 5.5 19.5 11.5 13.5 17.5 M19 11.5H10a6 6 0 0 0-6 6v1"),
  // Person with a question mark ("Name not verified").
  userQuestion: (
    <>
      <circle cx="9.5" cy="8" r="3.5" />
      {P("M3.5 19.5a6 6 0 0 1 9.6-4.8")}
      {P("M16.2 13.2a2.2 2.2 0 1 1 3 2c-.6.3-.9.7-.9 1.3v.4")}
      <circle cx="18.3" cy="19.6" r=".35" fill="currentColor" />
    </>
  ),
  // Four linked dots around a centre ("Signal Connection").
  connection: (
    <>
      <circle cx="12" cy="12" r="2.2" />
      <circle cx="7" cy="6.5" r="2.2" />
      <circle cx="17" cy="6.5" r="2.2" />
      <circle cx="7" cy="17.5" r="2.2" />
      <circle cx="17" cy="17.5" r="2.2" />
      <circle cx="12" cy="3.4" r="1.2" />
      <circle cx="12" cy="20.6" r="1.2" />
      <circle cx="3.4" cy="12" r="1.2" />
      <circle cx="20.6" cy="12" r="1.2" />
    </>
  ),
  // Emoji panel category tabs.
  catAnimals: (
    <>
      <circle cx="12" cy="13" r="6.5" />
      <circle cx="6.3" cy="6.6" r="2.3" />
      <circle cx="17.7" cy="6.6" r="2.3" />
      <circle cx="9.6" cy="12" r=".6" fill="currentColor" />
      <circle cx="14.4" cy="12" r=".6" fill="currentColor" />
      {P("M10.6 15.4c.8.7 2 .7 2.8 0")}
    </>
  ),
  catFood: P("M3.8 11.5h16.4a8.2 8.2 0 0 1-16.4 0Z M9 19.3h6 M9 8.5c-.9-1-.9-2 0-3 M12 8.5c-.9-1-.9-2 0-3 M15 8.5c-.9-1-.9-2 0-3"),
  catActivity: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      {P("M12 8.3l3.4 2.5-1.3 4h-4.2l-1.3-4Z M12 3.8v4.5 M15.4 10.8l4.3-1.4 M14.1 14.8l2.6 3.6 M9.9 14.8l-2.6 3.6 M8.6 10.8 4.3 9.4")}
    </>
  ),
  catTravel: (
    <>
      {P("M5 15.5V12l1.8-4.6A2 2 0 0 1 8.7 6h6.6a2 2 0 0 1 1.9 1.4L19 12v3.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1Z M5 12h14 M6.5 16.5v1.8 M17.5 16.5v1.8")}
      <circle cx="8" cy="14.2" r=".8" fill="currentColor" />
      <circle cx="16" cy="14.2" r=".8" fill="currentColor" />
    </>
  ),
  catObjects: P("M9 17.5h6 M9.8 20h4.4 M12 3.8a5.8 5.8 0 0 0-3.4 10.5c.3.3.5.7.5 1.1v1.1h5.8v-1.1c0-.4.2-.8.5-1.1A5.8 5.8 0 0 0 12 3.8Z"),
  catSymbols: P("M5.5 4.5h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z M12 4.5v15 M4.5 12h15 M6.8 8.2h3 M8.3 6.7v3 M14.4 8.2h3 M6.9 14.4l2.8 2.8 M9.7 14.4l-2.8 2.8 M14.4 15.1h3 M14.4 16.7h3"),
  catFlags: P("M5.5 20.5V4.5 M5.5 5.2c3.5-2 6.5 2 10 0l2.5-.7v8.8l-2.5.7c-3.5 2-6.5-2-10 0"),
  // Chat bubble with a notch for the unread dot (Mark as unread).
  chatUnread: (
    <>
      {P("M13.6 4a8.2 8.2 0 1 0 6.3 6.6 M8.1 19.2l-3.3 1a.6.6 0 0 1-.75-.75l1-3.3A8.2 8.2 0 0 1 4 12")}
      <circle cx="18.2" cy="5.8" r="2.2" />
    </>
  ),
  selectCircle: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      {P("M8.3 12.2l2.6 2.6 5-5.2")}
    </>
  ),
  qr: (
    <>
      <rect x="4" y="4" width="6.4" height="6.4" rx="1.2" />
      <rect x="13.6" y="4" width="6.4" height="6.4" rx="1.2" />
      <rect x="4" y="13.6" width="6.4" height="6.4" rx="1.2" />
      {P("M13.6 13.6h2.6v2.6h-2.6Z M17.4 17.4H20V20h-2.6Z M17.4 13.6H20 M13.6 20h2.6")}
    </>
  ),
  emojiMore: (
    <>
      <circle cx="7" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="17" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  folder: P("M3.8 7.2a2 2 0 0 1 2-2h3.6l2 2.2h6.8a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2H5.8a2 2 0 0 1-2-2Z M12 10.6v5.2 M9.4 13.2h5.2"),
  moon: P("M19.4 14.6A7.8 7.8 0 1 1 9.4 4.6a6.2 6.2 0 0 0 10 10Z"),
  upload: P("M12 15.5V4.5 M7.5 9 12 4.5 16.5 9 M5 15v2.6A1.9 1.9 0 0 0 6.9 19.5h10.2a1.9 1.9 0 0 0 1.9-1.9V15"),
  hash: P("M9 4 7.5 20 M16.5 4 15 20 M4.5 9h16 M3.5 15h16"),
  data: P("M4 19.5V13 M9.3 19.5V8 M14.7 19.5V11 M20 19.5V4.5"),
};

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 20,
  className,
  style,
  strokeWidth = 1.6,
}: {
  name: IconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}
