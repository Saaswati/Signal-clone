"use client";
import { IconButton } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { useUI } from "@/store/ui";
import s from "./sidebar.module.css";

/** Left column for the Calls and Stories tabs (features are placeholders). */
export function PlaceholderSidebar({ kind }: { kind: "calls" | "stories" }) {
  const openModal = useUI((st) => st.openModal);
  const isCalls = kind === "calls";
  const soon = () =>
    openModal({
      kind: "comingSoon",
      title: isCalls ? "Calls" : "Stories",
      description: isCalls ? "Voice and video calling isn't available in this clone yet." : "Stories aren't available in this clone yet.",
    });

  return (
    <div className={s.panel}>
      <header className={s.header}>
        <h1 className={s.headerTitle}>{isCalls ? "Calls" : "Stories"}</h1>
        <IconButton icon={isCalls ? "phone" : "plus"} label={isCalls ? "Start a call" : "Add a story"} onClick={soon} />
      </header>
      <div className={s.searchWrap}>
        <label className={s.search}>
          <Icon name="search" size={16} />
          <input placeholder="Search" disabled />
        </label>
      </div>
      <div className={s.list}>
        <button className={`${s.row} ${s.rowCompact}`} onClick={soon}>
          <span className={s.actionIcon}>
            <Icon name={isCalls ? "link" : "camera"} size={20} />
          </span>
          <div className={s.rowBody}>
            <span className={s.rowName}>
              <span>{isCalls ? "Create a call link" : "My stories"}</span>
            </span>
            <span className={s.rowSubtitle}>{isCalls ? "Share a link for a call on Signal" : "Tap to add a story"}</span>
          </div>
        </button>
        <div className={s.emptyList}>{isCalls ? "No recent calls" : "No recent stories"}</div>
      </div>
    </div>
  );
}
