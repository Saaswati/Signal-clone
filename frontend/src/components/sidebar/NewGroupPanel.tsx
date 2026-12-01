"use client";
/** Two-step group creation: choose members, then name the group. */
import { useEffect, useMemo, useState } from "react";
import { Avatar, UserAvatar } from "@/components/common/Avatar";
import { Button, IconButton, RoundCheck, Spinner, fieldStyles } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { openConversation } from "@/lib/actions";
import { api, ApiError } from "@/lib/api";
import { AVATAR_COLOR_KEYS, avatarColor } from "@/lib/colors";
import { DISAPPEARING_OPTIONS, firstName } from "@/lib/format";
import type { User } from "@/lib/types";
import { useChat } from "@/store/chat";
import { usePrefs } from "@/store/prefs";
import { useUI } from "@/store/ui";
import s from "./sidebar.module.css";

export function NewGroupPanel() {
  const setSidebar = useUI((st) => st.setSidebar);
  const toast = useUI((st) => st.toast);
  const [step, setStep] = useState<"members" | "details">("members");
  const [contacts, setContacts] = useState<User[] | null>(null);
  const [selected, setSelected] = useState<User[]>([]);
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [color, setColor] = useState("A110");
  const [timer, setTimer] = useState(() => usePrefs.getState().defaultTimer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.contacts().then(setContacts).catch(() => setContacts([]));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (contacts ?? []).filter((u) => !q || (u.nickname || u.display_name).toLowerCase().includes(q));
  }, [contacts, query]);

  const toggle = (u: User) =>
    setSelected((cur) => (cur.some((x) => x.id === u.id) ? cur.filter((x) => x.id !== u.id) : [...cur, u]));

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let conv = await api.createGroup({ title: title.trim(), member_ids: selected.map((u) => u.id), avatar_color: color });
      if (timer) conv = await api.updateConversation(conv.id, { disappearing_seconds: timer });
      useChat.getState().upsertConversation(conv);
      openConversation(conv.id);
      toast(`Group "${conv.title}" created`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the group");
      setBusy(false);
    }
  };

  if (step === "details") {
    return (
      <form className={s.panel} onSubmit={create}>
        <header className={s.header}>
          <IconButton icon="back" label="Back" type="button" onClick={() => setStep("members")} />
          <h1 className={s.subHeaderTitle}>Name this group</h1>
        </header>
        <div className={s.groupForm}>
          <div className={s.groupAvatar}>
            <Avatar name={title} color={color} kind="group" size={80} />
          </div>
          <div className={s.swatches} role="radiogroup" aria-label="Group colour">
            {AVATAR_COLOR_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={k === color}
                aria-label={k}
                className={`${s.swatch} ${k === color ? s.swatchOn : ""}`}
                style={{ background: avatarColor(k).bg, borderColor: avatarColor(k).fg }}
                onClick={() => setColor(k)}
              />
            ))}
          </div>
          <label className={fieldStyles.field}>
            <span className={fieldStyles.label}>Group name (required)</span>
            <input className={fieldStyles.input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={64} autoFocus />
          </label>
          <label className={fieldStyles.field}>
            <span className={fieldStyles.label}>Disappearing messages</span>
            <select className={fieldStyles.input} value={timer} onChange={(e) => setTimer(Number(e.target.value))}>
              {DISAPPEARING_OPTIONS.map((o) => (
                <option key={o.seconds} value={o.seconds}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <div className={fieldStyles.label}>Members · {selected.length + 1}</div>
          <div>
            {selected.map((u) => (
              <div key={u.id} className={`${s.row} ${s.rowCompact}`}>
                <UserAvatar user={u} size={36} />
                <span className={s.rowName}>
                  <span>{u.nickname || u.display_name}</span>
                </span>
              </div>
            ))}
          </div>
          {error && <div className={fieldStyles.error}>{error}</div>}
        </div>
        <div className={s.footerBar}>
          <Button type="submit" disabled={!title.trim() || busy}>
            {busy ? "Creating…" : "Create"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className={s.panel}>
      <header className={s.header}>
        <IconButton icon="back" label="Back" onClick={() => setSidebar("list")} />
        <h1 className={s.subHeaderTitle}>Add group members</h1>
      </header>
      <div className={s.searchWrap}>
        <label className={s.search}>
          <Icon name="search" size={16} />
          <input autoFocus placeholder="Search contacts" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {selected.length > 0 && (
        <div className={s.chips}>
          {selected.map((u) => (
            <button key={u.id} className={s.chip} onClick={() => toggle(u)} aria-label={`Remove ${u.display_name}`}>
              <UserAvatar user={u} size={22} />
              {firstName(u.nickname || u.display_name)}
              <Icon name="close" size={12} />
            </button>
          ))}
        </div>
      )}
      <div className={s.list}>
        {contacts === null && (
          <div className={s.emptyList}>
            <Spinner />
          </div>
        )}
        {contacts?.length === 0 && <div className={s.emptyList}>Add some contacts first to create a group.</div>}
        {filtered.map((u) => {
          const on = selected.some((x) => x.id === u.id);
          return (
            <button key={u.id} className={`${s.row} ${s.rowCompact}`} onClick={() => toggle(u)} aria-pressed={on}>
              <UserAvatar user={u} size={36} />
              <span className={s.rowName}>
                <span>{u.nickname || u.display_name}</span>
              </span>
              <RoundCheck checked={on} />
            </button>
          );
        })}
      </div>
      <div className={s.footerBar}>
        <Button variant="secondary" onClick={() => setStep("details")}>
          {selected.length ? "Next" : "Skip"}
        </Button>
      </div>
    </div>
  );
}
