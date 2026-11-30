/** Signal-style receipt glyphs: dashed circle (sending), one check-circle
 * (sent), two outlined (delivered), two filled (read). */
import type { MessageStatus } from "@/lib/types";

const CHECK = "M-2.2 0.1 -0.6 1.7 2.3 -1.3";

function Circle({ cx, filled }: { cx: number; filled: boolean }) {
  return (
    <g transform={`translate(${cx} 6)`}>
      <circle r="4.9" fill={filled ? "currentColor" : "var(--status-bg, transparent)"} stroke="currentColor" strokeWidth="1.1" />
      <path d={CHECK} fill="none" stroke={filled ? "var(--status-check, #fff)" : "currentColor"} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

export function StatusIcon({ status, size = 12 }: { status: MessageStatus; size?: number }) {
  const label = { sending: "Sending", failed: "Not sent", sent: "Sent", delivered: "Delivered", read: "Read" }[status];
  if (status === "failed") {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" role="img" aria-label={label} style={{ color: "var(--danger)" }}>
        <circle cx="6" cy="6" r="5.5" fill="currentColor" />
        <path d="M6 3v3.4" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="6" cy="8.6" r=".8" fill="#fff" />
      </svg>
    );
  }
  if (status === "sending") {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" role="img" aria-label={label} style={{ animation: "spin 1.6s linear infinite" }}>
        <circle cx="6" cy="6" r="4.9" fill="none" stroke="currentColor" strokeWidth="1.1" strokeDasharray="2.2 1.6" />
      </svg>
    );
  }
  if (status === "sent") {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" role="img" aria-label={label}>
        <Circle cx={6} filled={false} />
      </svg>
    );
  }
  const filled = status === "read";
  return (
    <svg width={size * 1.5} height={size} viewBox="0 0 18 12" role="img" aria-label={label}>
      <Circle cx={6} filled={filled} />
      <Circle cx={12} filled={filled} />
    </svg>
  );
}
