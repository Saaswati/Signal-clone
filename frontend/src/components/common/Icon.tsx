/** Line icon set (24×24, stroke = currentColor). Hand-drawn for this project. */
import type { CSSProperties, ReactNode } from "react";

/** Gear outline generated from trig so we don't ship an icon font. */
function gearPath(): string {
  const teeth = 8;
  const rOut = 9.2;
  const rIn = 7.1;
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const spread = (Math.PI / teeth) * 0.38;
    const a = (i * Math.PI) / teeth;
    for (const da of [-spread, spread]) {
      pts.push(`${(12 + r * Math.cos(a + da)).toFixed(2)} ${(12 + r * Math.sin(a + da)).toFixed(2)}`);
    }
  }
  return `M${pts.join(" L")} Z`;
}
const GEAR = gearPath();

const P = (d: string) => <path d={d} />;

const ICONS: Record<string, ReactNode> = {
  chat: P("M12 4a8 8 0 1 1-3.6 15.1L4 20l.9-4.2A8 8 0 0 1 12 4Z"),
  phone: P("M6.6 3.5h2.2l1.4 4-2 1.3a11 11 0 0 0 7 7l1.3-2 4 1.4v2.2a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"),
  video: P("M3.5 7.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-9Z M15.5 10.2l5-3v9.6l-5-3"),
  stories: (
    <>
      <circle cx="12" cy="12" r="9" strokeDasharray="3.2 2.2" />
      <circle cx="12" cy="12" r="5.2" />
    </>
  ),
  settings: (
    <>
      <path d={GEAR} strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  compose: P("M11 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V13 M17.5 3.5l3 3L12 15l-3.8.8L9 12l8.5-8.5Z"),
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
  filter: P("M4 7h16 M7 12h10 M10 17h4"),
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
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      {P("M8 10.5V8a4 4 0 0 1 8 0v2.5")}
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13" r="7.5" />
      {P("M12 9.5V13l2.3 1.6 M10 3h4")}
    </>
  ),
  bell: P("M6 16.5h12l-1.5-2V10a4.5 4.5 0 0 0-9 0v4.5L6 16.5Z M10 19.5a2 2 0 0 0 4 0"),
  bellOff: P("M6 16.5h10.5 M17.5 13.6V10a5.5 5.5 0 0 0-8.4-4.6 M7.5 10v4.5L6 16.5 M10 19.5a2 2 0 0 0 4 0 M4 4l16 16"),
  pin: P("M14.5 3.8 20.2 9.5l-2.6.6-3.4 3.4-.4 3.9-2.6-2.6L5.6 20.4l-.8-.8 5.6-5.6-2.6-2.6 3.9-.4 3.4-3.4.6-2.6Z"),
  archive: P("M3.5 5h17v4.5h-17z M5 9.5V19h14V9.5 M10 13h4"),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      {P("M3.3 19a5.7 5.7 0 0 1 11.4 0 M16.8 6.2a3 3 0 0 1 0 5.6 M17.5 14.2a5 5 0 0 1 3.2 4.8")}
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
  note: P("M6 3.5h9l3 3v14H6z M9 9.5h6 M9 13h6 M9 16.5h3.5"),
  at: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      {P("M15.5 8.5v5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8")}
    </>
  ),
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
