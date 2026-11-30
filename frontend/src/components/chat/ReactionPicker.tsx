"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import s from "./chat.module.css";

/** Signal's default reaction set. */
export const DEFAULT_REACTIONS = ["❤️", "👍", "👎", "😂", "😮", "😢"];

export function ReactionPicker({
  anchor,
  selected,
  onPick,
  onClose,
}: {
  anchor: DOMRect;
  selected?: string;
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: anchor.top - 60, left: anchor.left });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = Math.min(Math.max(8, anchor.left + anchor.width / 2 - width / 2), window.innerWidth - width - 8);
    const top = anchor.top - height - 8 < 8 ? anchor.bottom + 8 : anchor.top - height - 8;
    setPos({ top, left });
  }, [anchor]);

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [onClose]);

  return (
    <div ref={ref} className={s.picker} style={pos} role="menu" aria-label="Reactions">
      {DEFAULT_REACTIONS.map((e) => (
        <button
          key={e}
          className={`${s.pickerEmoji} ${selected === e ? s.pickerEmojiOn : ""}`}
          onClick={() => onPick(e)}
          aria-label={`React with ${e}`}
        >
          {e}
        </button>
      ))}
    </div>
  );
}
