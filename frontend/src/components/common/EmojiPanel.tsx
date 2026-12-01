"use client";
/** Full emoji picker (category tabs + grid). Used by the composer's emoji
 * button and by the "⋯" at the end of the reaction bar. Hand emoji follow
 * the skin tone chosen in Settings → Chats. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { EMOJI_CATEGORIES, withSkinTone } from "@/lib/emoji";
import { usePrefs } from "@/store/prefs";
import s from "./common.module.css";

export function EmojiPanel({
  onPick,
  onClose,
  style,
  className,
}: {
  onPick: (emoji: string) => void;
  onClose: () => void;
  style?: CSSProperties;
  className?: string;
}) {
  const tone = usePrefs((st) => st.skinTone);
  const [cat, setCat] = useState(EMOJI_CATEGORIES[0].id);
  const ref = useRef<HTMLDivElement>(null);
  const current = EMOJI_CATEGORIES.find((c) => c.id === cat)!;

  useEffect(() => {
    const close = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!ref.current?.contains(t) && !t.closest?.("[data-emoji-toggle]")) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [onClose]);

  return (
    <div ref={ref} className={`${s.emojiPanel} ${className ?? ""}`} style={style} role="dialog" aria-label="Emoji">
      <div className={s.emojiTitle}>{current.label}</div>
      <div className={s.emojiGrid}>
        {current.emoji.map((e) => {
          const shown = withSkinTone(e, tone);
          return (
            <button key={e} onClick={() => onPick(shown)} aria-label={shown}>
              {shown}
            </button>
          );
        })}
      </div>
      <div className={s.emojiTabs} role="tablist">
        {EMOJI_CATEGORIES.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={c.id === cat}
            aria-label={c.label}
            data-tip={c.label}
            className={c.id === cat ? s.emojiTabOn : undefined}
            onClick={() => setCat(c.id)}
          >
            {c.icon}
          </button>
        ))}
      </div>
    </div>
  );
}
