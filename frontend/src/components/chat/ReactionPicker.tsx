"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EmojiPanel } from "@/components/common/EmojiPanel";
import { Icon } from "@/components/common/Icon";
import { withSkinTone } from "@/lib/emoji";
import { usePrefs } from "@/store/prefs";
import s from "./chat.module.css";

/** Signal's default reaction set. */
export const DEFAULT_REACTIONS = ["❤️", "👍", "👎", "😂", "😮", "😢"];

/** The reaction bar shown above a message; "⋯" opens the full emoji panel. */
export function ReactionPicker({
  anchor,
  align = "start",
  selected,
  onPick,
  onClose,
}: {
  /** The message bubble the bar belongs to, or the heart+ button. */
  anchor: DOMRect;
  /** "start"/"end": over the bubble, sticking out a little past its leading
   * edge (left for incoming, right for your own). "center": centred on the
   * heart+ button just above it, as Signal does when you click that button. */
  align?: "start" | "end" | "center";
  selected?: string;
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  const tone = usePrefs((st) => st.skinTone);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: anchor.top - 60, left: anchor.left });
  const [full, setFull] = useState<{
    top: number;
    left: number;
    w: number;
    h: number;
  } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const OVERHANG = 36;
    const wanted =
      align === "center"
        ? anchor.left + anchor.width / 2 - width / 2
        : align === "end"
          ? anchor.right + OVERHANG - width
          : anchor.left - OVERHANG;
    const left = Math.min(Math.max(8, wanted), window.innerWidth - width - 8);
    // Bubble: overlap its top slightly. Button: bottom edge 15px above its
    // centre. Either way flip below near the top edge.
    const above =
      align === "center"
        ? anchor.top + anchor.height / 2 - 15 - height
        : anchor.top - height + 6;
    const top = above < 8 ? anchor.bottom - 6 : above;
    setPos({ top, left });
  }, [anchor, align]);

  useEffect(() => {
    if (full) return; // the emoji panel handles its own outside clicks
    const close = (e: MouseEvent) =>
      !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [onClose, full]);

  // Signal hangs the full panel from the bar's bottom edge, centred on the
  // "⋯" button, so it opens to the right of the message.
  const openFull = (e: React.MouseEvent<HTMLButtonElement>) => {
    const bar = ref.current!.getBoundingClientRect();
    const more = e.currentTarget.getBoundingClientRect();
    const w = Math.min(352, window.innerWidth - 16);
    const left = Math.min(
      Math.max(8, more.left + more.width / 2 - w / 2),
      window.innerWidth - w - 8,
    );
    // Never cover the bar: open below it, or above it when there's more room
    // there, shrinking to the space available on that side.
    const below = window.innerHeight - bar.bottom - 8;
    const above = bar.top - 8;
    const h = Math.min(458, Math.max(below, above));
    const top = below >= 458 || below >= above ? bar.bottom : bar.top - h;
    setFull({ top, left, w, h });
  };

  // With the full panel open the bar stays on screen above it, as in Signal.
  return (
    <>
      {full && (
        <EmojiPanel
          style={{
            position: "fixed",
            top: full.top,
            left: full.left,
            width: full.w,
            height: full.h,
            maxHeight: full.h,
            zIndex: 159,
          }}
          onPick={(e) => onPick(e)}
          onClose={onClose}
        />
      )}
      <div
        ref={ref}
        className={s.picker}
        style={full ? { ...pos, pointerEvents: "none" } : pos}
        role="menu"
        aria-label="Reactions"
      >
        {DEFAULT_REACTIONS.map((base) => {
          const e = withSkinTone(base, tone);
          return (
            <button
              key={base}
              className={`${s.pickerEmoji} ${selected === e ? s.pickerEmojiOn : ""}`}
              onClick={() => onPick(e)}
              aria-label={`React with ${e}`}
            >
              {e}
            </button>
          );
        })}
        <button
          className={s.pickerMore}
          onClick={openFull}
          aria-label="More reactions"
          data-tip="More reactions"
        >
          <Icon name="emojiMore" size={20} />
        </button>
      </div>
    </>
  );
}
