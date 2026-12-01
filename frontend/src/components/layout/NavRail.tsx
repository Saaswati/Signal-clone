"use client";
/**
 * Left navigation rail, matching Signal Desktop: hamburger (expand/collapse
 * labels), Chats / Calls / Stories, and Settings pinned to the bottom.
 * The active tab shows the filled variant of its icon.
 */
import { Icon, type IconName } from "@/components/common/Icon";
import { usePrefs } from "@/store/prefs";
import { useUI, type NavTab } from "@/store/ui";
import s from "./layout.module.css";

const TABS: { id: NavTab; icon: IconName; activeIcon: IconName; label: string }[] = [
  { id: "chats", icon: "chat", activeIcon: "chatFill", label: "Chats" },
  { id: "calls", icon: "phone", activeIcon: "phoneFill", label: "Calls" },
  { id: "stories", icon: "stories", activeIcon: "storiesFill", label: "Stories" },
];

export function NavRail({ unread }: { unread: number }) {
  const nav = useUI((st) => st.nav);
  const setNav = useUI((st) => st.setNav);
  const expanded = usePrefs((st) => st.navExpanded);
  const storiesEnabled = usePrefs((st) => st.storiesEnabled);
  const setPrefs = usePrefs((st) => st.set);

  const tab = (id: NavTab, icon: IconName, activeIcon: IconName, label: string, badge?: number) => {
    const active = nav === id;
    return (
      <button
        key={id}
        className={`${s.railBtn} ${active ? s.railBtnActive : ""}`}
        onClick={() => setNav(id)}
        aria-label={label}
        data-tip={expanded ? undefined : label}
        data-tip-pos="right"
        aria-current={active ? "page" : undefined}
      >
        <span className={s.railIcon}>
          <Icon name={active ? activeIcon : icon} size={id === "settings" ? 23 : 24} strokeWidth={1.6} />
          {!!badge && <span className={s.railBadge}>{badge > 99 ? "99+" : badge}</span>}
        </span>
        <span className={s.railLabel}>{label}</span>
      </button>
    );
  };

  return (
    <nav className={`${s.rail} ${expanded ? s.railExpanded : ""}`} aria-label="Main">
      <button
        className={`${s.railBtn} ${s.railMenu}`}
        onClick={() => setPrefs({ navExpanded: !expanded })}
        aria-label={expanded ? "Collapse navigation" : "Expand navigation"}
        aria-expanded={expanded}
      >
        <span className={s.railIcon}>
          <Icon name="menu" size={24} strokeWidth={1.6} />
        </span>
      </button>
      {TABS.filter((t) => t.id !== "stories" || storiesEnabled).map((t) =>
        tab(t.id, t.icon, t.activeIcon, t.label, t.id === "chats" ? unread : 0),
      )}
      <div className={s.railSpacer} />
      {tab("settings", "settings", "settingsFill", "Settings")}
    </nav>
  );
}
