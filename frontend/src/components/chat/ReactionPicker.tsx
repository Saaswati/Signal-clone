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
  /** The message bubble the bar belongs to. */
  anchor: DOMRect;
  /** Signal sits the bar over the message, sticking out a little past its
   * leading edge: left for incoming messages, right for your own. */
  align?: "start" | "end";
  selected?: string;
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  const tone = usePrefs((st) => st.skinTone);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: anchor.top - 60, left: anchor.left });
  const [full, setFull] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const OVERHANG = 36;
    const wanted = align === "end" ? anchor.right + OVERHANG - width : anchor.left - OVERHANG;
    const left = Math.min(Math.max(8, wanted), window.innerWidth - width - 8);
    // Overlap the top of the bubble slightly; flip below it near the top edge.
    const above = anchor.top - height + 6;
    const top = above < 8 ? anchor.bottom - 6 : above;
    setPos({ top, left });
  }, [anchor, align]);

  useEffect(() => {
    if (full) return; // the emoji panel handles its own outside clicks
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [onClose, full]);

  const openFull = () => {
    const r = ref.current!.getBoundingClientRect();
    const w = Math.min(352, window.innerWidth - 16);
    const h = Math.min(380, window.innerHeight - 120);
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    const top = r.bottom + h + 8 < window.innerHeight ? r.top : Math.max(8, r.bottom - h);
    setFull({ top, left });
  };

  if (full) {
    return (
      <EmojiPanel
        style={{ position: "fixed", top: full.top, left: full.left }}
        onPick={(e) => onPick(e)}
        onClose={onClose}
      />
    );
  }

  return (
    <div ref={ref} className={s.picker} style={pos} role="menu" aria-label="Reactions">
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
      <button className={s.pickerMore} onClick={openFull} aria-label="More reactions" data-tip="More reactions">
        <Icon name="emojiMore" size={20} />
      </button>
    </div>
  );
}
