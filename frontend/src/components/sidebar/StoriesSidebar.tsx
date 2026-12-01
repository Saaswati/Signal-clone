"use client";
/**
 * Stories tab, laid out like Signal Desktop. Posting stories is a
 * placeholder (allowed by the assignment); the + menu, My Story row,
 * search, the "Story privacy" dialog and "Turn off stories" all work.
 */
import { useState } from "react";
import { Avatar } from "@/components/common/Avatar";
import { Menu, useMenu } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { useAuth } from "@/store/auth";
import { useUI } from "@/store/ui";
import { SearchBox } from "./SearchBox";
import s from "./sidebar.module.css";

const storySoon = (title: string) => () =>
  useUI.getState().openModal({ kind: "comingSoon", title, description: "Posting stories isn't available in this clone yet." });

export function StoriesSidebar() {
  const me = useAuth((st) => st.me!);
  const openModal = useUI((st) => st.openModal);
  const [query, setQuery] = useState("");
  const addMenu = useMenu();
  const [addAlign, setAddAlign] = useState<"start" | "center">("center");
  const q = query.trim().toLowerCase();
  const showMine = !q || "my story".includes(q) || me.display_name.toLowerCase().includes(q);

  return (
    <div className={s.panel}>
      <header className={s.header}>
        <h1 className={s.headerTitle}>Stories</h1>
        <button
          className={`${s.headerBtn} ${addMenu.anchor && addAlign === "center" ? s.headerBtnActive : ""}`}
          onClick={(e) => {
            setAddAlign("center");
            addMenu.open(e);
          }}
          aria-label="Add a story"
          data-tip="Add a story"
        >
          <Icon name="plus" size={22} strokeWidth={1.7} />
        </button>
        <button className={s.headerBtn} onClick={() => openModal({ kind: "storyPrivacy" })} aria-label="More actions" data-tip="More actions">
          <Icon name="more" size={20} />
        </button>
      </header>
      <div className={s.searchWrap}>
        <SearchBox value={query} onChange={setQuery} placeholder="Search" label="Search stories" />
      </div>
      <div className={s.list}>
        {showMine && (
          <button
            className={`${s.row} ${s.storyRow}`}
            onClick={(e) => {
              setAddAlign("start");
              const r = e.currentTarget.getBoundingClientRect();
              addMenu.openAt(Math.max(r.left + 70, e.clientX - 20), r.bottom + 4);
            }}
          >
            <span className={s.storyAvatar}>
              <Avatar name={me.display_name} color={me.avatar_color} url={me.avatar_url} size={48} />
              <span className={s.storyBadge}>
                <Icon name="plus" size={12} strokeWidth={2.4} />
              </span>
            </span>
            <span className={s.rowBody}>
              <span className={s.storyName}>My Story</span>
              <span className={s.rowSubtitle}>Add a story</span>
            </span>
          </button>
        )}
        {q && !showMine ? (
          <div className={s.noResults}>No results for &ldquo;{query.trim()}&rdquo;</div>
        ) : (
          !q && (
            <div className={s.storiesEmpty}>
              <strong>No stories</strong>
              <span>New updates will appear here.</span>
            </div>
          )
        )}
      </div>
      {addMenu.anchor && (
        <Menu
          anchor={addMenu.anchor}
          onClose={addMenu.close}
          align={addAlign}
          items={[
            { label: "Photo or video", onSelect: storySoon("Photo or video story") },
            { label: "Text story", onSelect: storySoon("Text story") },
          ]}
        />
      )}
    </div>
  );
}

/** Right pane of the Stories tab. */
export function StoriesPane() {
  return (
    <div className={s.tabEmpty}>
      <Icon name="stories" size={36} strokeWidth={1.5} />
      <p>
        Click <Icon name="plus" size={16} strokeWidth={1.7} className={s.inlineIcon} /> to add an update.
      </p>
    </div>
  );
}
