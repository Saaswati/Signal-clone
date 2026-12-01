"use client";
/** "New chat", laid out like Signal Desktop: search, New group / Find by
 * username / Find by phone number, then Contacts (Note to Self included). */
import { useEffect, useMemo, useState } from "react";
import { Avatar, UserAvatar } from "@/components/common/Avatar";
import { Spinner } from "@/components/common/Controls";
import { Icon, type IconName } from "@/components/common/Icon";
import { openChatWithUser } from "@/lib/actions";
import { api, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useUI } from "@/store/ui";
import { SearchBox } from "./SearchBox";
import s from "./sidebar.module.css";

type Entry = { kind: "me"; name: string } | { kind: "user"; name: string; user: User };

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

  // Signal lists Note to Self among the contacts, alphabetically.
  const entries = useMemo<Entry[]>(() => {
    const list: Entry[] = [
      { kind: "me", name: "Note to Self" },
      ...(contacts ?? []).map((u) => ({ kind: "user" as const, name: u.nickname || u.display_name, user: u })),
    ];
    return list
      .filter((e) => {
        if (!q) return true;
        if (e.name.toLowerCase().includes(q)) return true;
        if (e.kind === "me") return false;
        return e.user.phone.includes(digits || "\u0000") || (e.user.username ?? "").includes(q.replace(/^@/, ""));
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
  }, [contacts, q, digits]);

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
    <button className={`${s.row} ${s.rowContact}`} onClick={onClick}>
      <span className={s.actionCircle}>
        <Icon name={icon} size={22} strokeWidth={1.6} />
      </span>
      <span className={s.rowName}>
        <span>{label}</span>
      </span>
    </button>
  );

  return (
    <div className={s.panel}>
      <header className={`${s.header} ${s.headerCentered}`}>
        <button className={s.backBtn} onClick={() => setSidebar("list")} aria-label="Back" data-tip="Back">
          <Icon name="back" size={22} strokeWidth={1.8} />
        </button>
        <h1 className={s.centerTitle}>New chat</h1>
      </header>
      <div className={s.searchWrap}>
        <SearchBox value={query} onChange={setQuery} placeholder="Name, username, or number" label="Search contacts" autoFocus />
      </div>
      <div className={s.list}>
        {looksLikePhone && action("phone", `Message ${q.startsWith("+") ? q : `+91 ${digits}`}`, () => void messageNumber())}
        {!q && (
          <>
            {action("users", "New group", () => setSidebar("newGroup"))}
            {action("at", "Find by username", () => openModal({ kind: "findUser", by: "username" }))}
            {action("hash", "Find by phone number", () => openModal({ kind: "findUser", by: "phone" }))}
          </>
        )}
        {contacts === null ? (
          <div className={s.emptyList}>
            <Spinner />
          </div>
        ) : entries.length === 0 ? (
          !looksLikePhone && <div className={s.noResults}>No results for &ldquo;{query.trim()}&rdquo;</div>
        ) : (
          <>
            <div className={s.sectionLabel}>Contacts</div>
            {entries.map((e) =>
              e.kind === "me" ? (
                <button key="me" className={`${s.row} ${s.rowContact}`} onClick={() => void openChatWithUser(me.id)}>
                  <Avatar name="Note to Self" color={me.avatar_color} kind="note" size={32} />
                  <span className={s.rowName}>
                    <span>Note to Self</span>
                    <Icon name="verified" size={16} style={{ color: "var(--accent)", flexShrink: 0 }} />
                    <Icon name="account" size={15} strokeWidth={1.6} className={s.meBadge} />
                  </span>
                </button>
              ) : (
                <button key={e.user.id} className={`${s.row} ${s.rowContact}`} onClick={() => void openChatWithUser(e.user.id)}>
                  <UserAvatar user={e.user} size={32} />
                  <span className={s.rowName}>
                    <span>{e.name}</span>
                  </span>
                </button>
              ),
            )}
          </>
        )}
      </div>
    </div>
  );
}
