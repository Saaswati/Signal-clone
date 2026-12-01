"use client";
/** Full emoji picker, laid out like Signal's: a search field with a skin-tone
 * button, every category in one scrolling grid under its own heading, and
 * category tabs along the bottom that jump to (and follow) the section in
 * view. Used by the composer's emoji button and the reaction bar's "⋯". */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { EMOJI_CATEGORIES, loadEmojiIndex, searchEmoji, withSkinTone } from "@/lib/emoji";
import { usePrefs } from "@/store/prefs";
import s from "./common.module.css";
import { Icon, type IconName } from "./Icon";

const TAB_ICONS: Record<string, IconName> = {
  smileys: "smile",
  animals: "catAnimals",
  food: "catFood",
  activity: "catActivity",
  travel: "catTravel",
  objects: "catObjects",
  symbols: "catSymbols",
  flags: "catFlags",
};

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
  const setPrefs = usePrefs((st) => st.set);
  const [cat, setCat] = useState(EMOJI_CATEGORIES[0].id);
  const [query, setQuery] = useState("");
  const [toneOpen, setToneOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sections = useRef<Record<string, HTMLElement | null>>({});
  // Bumped when the full emoji index finishes loading, to re-run the search.
  const [indexReady, setIndexReady] = useState(0);
  const results = query.trim() ? searchEmoji(query) : null;
  void indexReady;

  useEffect(() => {
    if (!query.trim()) return;
    let live = true;
    loadEmojiIndex()
      .then(() => live && setIndexReady((n) => n + 1))
      .catch(() => {}); // offline: the built-in keywords still work
    return () => {
      live = false;
    };
  }, [query]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!ref.current?.contains(t) && !t.closest?.("[data-emoji-toggle]")) onClose();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (toneOpen) setToneOpen(false);
      else onClose();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [onClose, toneOpen]);

  // Highlight the tab of whichever section sits at the top of the scroller.
  const onScroll = () => {
    const box = scroller.current;
    if (!box || results) return;
    const top = box.scrollTop + 8;
    let current = EMOJI_CATEGORIES[0].id;
    for (const c of EMOJI_CATEGORIES) {
      const el = sections.current[c.id];
      if (el && el.offsetTop <= top) current = c.id;
    }
    setCat(current);
  };

  const jumpTo = (id: string) => {
    setQuery("");
    setCat(id);
    requestAnimationFrame(() => {
      const el = sections.current[id];
      if (el && scroller.current) scroller.current.scrollTop = el.offsetTop;
    });
  };

  const grid = (list: string[]) => (
    <div className={s.emojiGrid}>
      {list.map((e) => {
        const shown = withSkinTone(e, tone);
        return (
          <button key={e} onClick={() => onPick(shown)} aria-label={shown}>
            {shown}
          </button>
        );
      })}
    </div>
  );

  return (
    <div ref={ref} className={`${s.emojiPanel} ${className ?? ""}`} style={style} role="dialog" aria-label="Emoji">
      <div className={s.emojiTop}>
        <label className={s.emojiSearch}>
          <Icon name="search" size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search emoji"
            aria-label="Search emoji"
            autoFocus
          />
        </label>
        <button
          className={s.emojiGear}
          onClick={() => setToneOpen((v) => !v)}
          aria-label="Skin tone"
          aria-expanded={toneOpen}
          data-tip="Skin tone"
        >
          <Icon name="settings" size={20} />
        </button>
        {toneOpen && (
          <div className={s.emojiTones} role="menu" aria-label="Skin tone">
            {[0, 1, 2, 3, 4, 5].map((t) => (
              <button
                key={t}
                role="menuitemradio"
                aria-checked={tone === t}
                className={tone === t ? s.emojiToneOn : undefined}
                onClick={() => {
                  setPrefs({ skinTone: t });
                  setToneOpen(false);
                }}
              >
                {withSkinTone("👋", t)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div ref={scroller} className={s.emojiScroll} onScroll={onScroll}>
        {results ? (
          results.length ? (
            <section>
              <div className={s.emojiTitle}>Search results</div>
              {grid(results)}
            </section>
          ) : (
            <div className={s.emojiEmpty}>No emoji found</div>
          )
        ) : (
          EMOJI_CATEGORIES.map((c) => (
            <section key={c.id} ref={(el) => void (sections.current[c.id] = el)}>
              <div className={s.emojiTitle}>{c.label}</div>
              {grid(c.emoji)}
            </section>
          ))
        )}
      </div>

      <div className={s.emojiTabs} role="tablist">
        {EMOJI_CATEGORIES.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={!results && c.id === cat}
            aria-label={c.label}
            data-tip={c.label}
            className={!results && c.id === cat ? s.emojiTabOn : undefined}
            onClick={() => jumpTo(c.id)}
          >
            <Icon name={TAB_ICONS[c.id] ?? "smile"} size={22} />
          </button>
        ))}
      </div>
    </div>
  );
}
