"use client";
import { Avatar } from "@/components/common/Avatar";
import { Menu, useMenu } from "@/components/common/Controls";
import { Icon, type IconName } from "@/components/common/Icon";
import { useAuth } from "@/store/auth";
import { useUI, type NavTab } from "@/store/ui";
import s from "./layout.module.css";

const TABS: { id: NavTab; icon: IconName; label: string }[] = [
  { id: "chats", icon: "chat", label: "Chats" },
  { id: "calls", icon: "phone", label: "Calls" },
  { id: "stories", icon: "stories", label: "Stories" },
];

export function NavRail({ unread }: { unread: number }) {
  const nav = useUI((st) => st.nav);
  const setNav = useUI((st) => st.setNav);
  const setSection = useUI((st) => st.setSettingsSection);
  const openModal = useUI((st) => st.openModal);
  const me = useAuth((st) => st.me);
  const logout = useAuth((st) => st.logout);
  const menu = useMenu();

  const tab = (id: NavTab, icon: IconName, label: string, badge?: number) => (
    <button
      key={id}
      className={`${s.railBtn} ${nav === id ? s.railBtnActive : ""}`}
      onClick={() => setNav(id)}
      aria-label={label}
      title={label}
      aria-current={nav === id ? "page" : undefined}
    >
      <Icon name={icon} size={24} strokeWidth={1.5} />
      <span className={s.railLabel}>{label}</span>
      {!!badge && <span className={s.railBadge}>{badge > 99 ? "99+" : badge}</span>}
    </button>
  );

  return (
    <nav className={s.rail} aria-label="Main">
      {TABS.map((t) => tab(t.id, t.icon, t.label, t.id === "chats" ? unread : 0))}
      <div className={s.railSpacer} />
      {tab("settings", "settings", "Settings")}
      {me && (
        <button className={`${s.railBtn} ${s.railAvatar}`} onClick={menu.open} aria-label="Profile menu" title={me.display_name}>
          <Avatar name={me.display_name} color={me.avatar_color} url={me.avatar_url} size={32} />
        </button>
      )}
      {menu.anchor && (
        <Menu
          anchor={menu.anchor}
          onClose={menu.close}
          items={[
            {
              label: "Edit profile",
              icon: "user",
              onSelect: () => {
                setNav("settings");
                setSection("profile");
              },
            },
            { label: "Keyboard shortcuts", icon: "keyboard", onSelect: () => openModal({ kind: "shortcuts" }) },
            { label: "", divider: true, onSelect: () => {} },
            { label: "Log out", icon: "logout", danger: true, onSelect: () => void logout() },
          ]}
        />
      )}
    </nav>
  );
}
