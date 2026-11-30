"use client";
/** "New chat": pick a contact, find someone by number/username, start a group. */
import { useEffect, useMemo, useState } from "react";
import { Avatar, UserAvatar } from "@/components/common/Avatar";
import { IconButton, Spinner } from "@/components/common/Controls";
import { Icon, type IconName } from "@/components/common/Icon";
import { openChatWithUser } from "@/lib/actions";
import { api, ApiError } from "@/lib/api";
import { prettyPhone } from "@/lib/format";
import type { User } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useUI } from "@/store/ui";
import s from "./sidebar.module.css";

export function NewChatPanel() {
  const me = useAuth((st) => st.me!);
  const setSidebar = useUI((st) => st.setSidebar);
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);
  const [contacts, setContacts] = useState<User[] | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api.contacts().then(setContacts).catch(() => setContacts([]));
  }, []);

  const q = query.trim().toLowerCase();
  const digits = q.replace(/[^\d]/g, "");
  const looksLikePhone = /^\+?[\d\s()-]+$/.test(q) && digits.length >= 8;

  const filtered = useMemo(
    () =>
      (contacts ?? []).filter(
        (u) =>
          !q ||
          (u.nickname || u.display_name).toLowerCase().includes(q) ||
          u.phone.includes(digits || "\u0000") ||
          (u.username ?? "").includes(q.replace(/^@/, "")),
      ),
    [contacts, q, digits],
  );

  const messageNumber = async () => {
    const phone = q.startsWith("+") ? q : `+91${digits}`;
    try {
      const user = await api.lookup({ phone });
      await openChatWithUser(user.id);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't find that number");
    }
  };

  const action = (icon: IconName, label: string, onClick: () => void) => (
    <button className={`${s.row} ${s.rowCompact}`} onClick={onClick}>
      <span className={s.actionIcon}>
        <Icon name={icon} size={20} />
      </span>
      <span className={s.rowName}>
        <span>{label}</span>
      </span>
    </button>
  );

  return (
    <div className={s.panel}>
      <header className={s.header}>
        <IconButton icon="back" label="Back" onClick={() => setSidebar("list")} />
        <h1 className={s.subHeaderTitle}>New chat</h1>
      </header>
      <div className={s.searchWrap}>
        <label className={s.search}>
          <Icon name="search" size={16} />
          <input
            autoFocus
            placeholder="Name, username or number"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search contacts"
          />
        </label>
      </div>
      <div className={s.list}>
        {looksLikePhone && action("phone", `Message ${q.startsWith("+") ? q : `+91 ${digits}`}`, () => void messageNumber())}
        {!q && (
          <>
            {action("users", "New group", () => setSidebar("newGroup"))}
            {action("at", "Find by username", () => openModal({ kind: "findUser", by: "username" }))}
            {action("hash", "Find by phone number", () => openModal({ kind: "findUser", by: "phone" }))}
            <button className={`${s.row} ${s.rowCompact}`} onClick={() => void openChatWithUser(me.id)}>
              <Avatar name="Note to Self" color={me.avatar_color} kind="note" size={36} />
              <span className={s.rowName}>
                <span>Note to Self</span>
              </span>
            </button>
          </>
        )}
        <div className={s.sectionLabel}>Contacts</div>
        {contacts === null && (
          <div className={s.emptyList}>
            <Spinner />
          </div>
        )}
        {contacts !== null && filtered.length === 0 && (
          <div className={s.emptyList}>{q ? "No contacts found" : "You have no contacts yet. Find people by phone number or username."}</div>
        )}
        {filtered.map((u) => (
          <button key={u.id} className={`${s.row} ${s.rowCompact}`} onClick={() => void openChatWithUser(u.id)}>
            <UserAvatar user={u} size={36} />
            <div className={s.rowBody}>
              <span className={s.rowName}>
                <span>{u.nickname || u.display_name}</span>
              </span>
              <span className={s.rowSubtitle}>{u.about || (u.username ? `@${u.username}` : prettyPhone(u.phone))}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
