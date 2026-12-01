"use client";
/**
 * Calls tab, laid out like Signal Desktop: header (New Call, More actions),
 * search + "Filter by missed", and the New Call contact picker. Calling
 * itself is a placeholder (the assignment allows calls to be mocked), but
 * everything around it — search, filter, picker — works.
 */
import { useEffect, useMemo, useState } from "react";
import { UserAvatar } from "@/components/common/Avatar";
import { Menu, Spinner, useMenu } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { useUI } from "@/store/ui";
import { SearchBox } from "./SearchBox";
import s from "./sidebar.module.css";

const callsSoon = () =>
  useUI.getState().openModal({
    kind: "comingSoon",
    title: "Calls",
    description: "Voice and video calls aren't available in this clone yet. Messaging is fully real-time.",
  });

export function CallsSidebar() {
  const [view, setView] = useState<"list" | "newCall">("list");
  return view === "newCall" ? <NewCallPanel onBack={() => setView("list")} /> : <CallsList onNewCall={() => setView("newCall")} />;
}

function CallsList({ onNewCall }: { onNewCall: () => void }) {
  const [query, setQuery] = useState("");
  const [missedOnly, setMissedOnly] = useState(false);
  const menu = useMenu();
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);
  const q = query.trim();
  // There is no call history in this clone, so the list is always empty;
  // search and the filter still behave exactly like Signal's.
  return (
    <div className={s.panel}>
      <header className={s.header}>
        <h1 className={s.headerTitle}>Calls</h1>
        <button className={s.headerBtn} onClick={onNewCall} aria-label="New Call" data-tip="New Call">
          <Icon name="phonePlus" size={22} strokeWidth={1.6} />
        </button>
        <button className={s.headerBtn} onClick={menu.open} aria-label="More actions" data-tip="More actions">
          <Icon name="more" size={20} />
        </button>
      </header>
      <div className={s.searchWrap}>
        <SearchBox
          value={query}
          onChange={setQuery}
          placeholder={missedOnly ? "Search missed calls" : "Search"}
          label="Search calls"
        />
        <button
          className={`${s.filterBtn} ${missedOnly ? s.filterBtnOn : ""}`}
          onClick={() => setMissedOnly((v) => !v)}
          aria-pressed={missedOnly}
          aria-label="Filter by missed"
          data-tip="Filter by missed"
        >
          <Icon name="filter" size={24} strokeWidth={1.7} />
        </button>
      </div>
      {missedOnly && !q && <div className={s.filterLabel}>Filtered by missed</div>}
      <div className={s.list}>
        {q ? (
          <div className={s.noResults}>No results for &ldquo;{q}&rdquo;</div>
        ) : missedOnly ? (
          <div className={s.filterEmpty}>
            <span>No missed calls</span>
            <button className={s.clearFilter} onClick={() => setMissedOnly(false)}>
              Clear filter
            </button>
          </div>
        ) : (
          <div className={s.noChats}>
            <strong>No recent calls</strong>
            <span>Start a call with the button above.</span>
          </div>
        )}
      </div>
      {menu.anchor && (
        <Menu
          anchor={menu.anchor}
          onClose={menu.close}
          items={[
            {
              label: "Clear call history",
              icon: "trash",
              onSelect: () =>
                openModal({
                  kind: "confirm",
                  title: "Clear call history?",
                  body: "This will permanently delete all call history.",
                  confirmLabel: "Clear",
                  danger: true,
                  onConfirm: () => toast("Call history cleared"),
                }),
            },
          ]}
        />
      )}
    </div>
  );
}

function NewCallPanel({ onBack }: { onBack: () => void }) {
  const [contacts, setContacts] = useState<User[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    api.contacts().then(setContacts).catch(() => setContacts([]));
  }, []);
  const q = query.trim().toLowerCase();
  const list = useMemo(
    () =>
      (contacts ?? [])
        .filter((u) => !q || (u.nickname || u.display_name).toLowerCase().includes(q) || (u.username ?? "").includes(q) || u.phone.includes(q.replace(/\D/g, "") || "\0"))
        .sort((a, b) => (a.nickname || a.display_name).localeCompare(b.nickname || b.display_name)),
    [contacts, q],
  );

  return (
    <div className={s.panel}>
      <header className={`${s.header} ${s.headerCentered}`}>
        <button className={s.backBtn} onClick={onBack} aria-label="Back" data-tip="Back">
          <Icon name="back" size={22} strokeWidth={1.8} />
        </button>
        <h1 className={s.centerTitle}>New Call</h1>
      </header>
      <div className={s.searchWrap}>
        <SearchBox value={query} onChange={setQuery} placeholder="Search" label="Search contacts" autoFocus />
      </div>
      <div className={s.list}>
        {contacts === null ? (
          <div className={s.emptyList}>
            <Spinner />
          </div>
        ) : list.length === 0 ? (
          <div className={s.noResults}>{q ? <>No results for &ldquo;{query.trim()}&rdquo;</> : "No contacts yet"}</div>
        ) : (
          <>
            <div className={s.sectionLabel}>Contacts</div>
            {list.map((u) => (
              <div key={u.id} className={`${s.row} ${s.rowContact}`}>
                <UserAvatar user={u} size={32} />
                <span className={s.rowName}>
                  <span>{u.nickname || u.display_name}</span>
                </span>
                <button className={s.callBtn} onClick={callsSoon} aria-label={`Voice call ${u.display_name}`} data-tip="Start a voice call">
                  <Icon name="phone" size={20} strokeWidth={1.6} />
                </button>
                <button className={s.callBtn} onClick={callsSoon} aria-label={`Video call ${u.display_name}`} data-tip="Start a video call">
                  <Icon name="video" size={22} strokeWidth={1.6} />
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

/** Right pane of the Calls tab. */
export function CallsPane() {
  return (
    <div className={s.tabEmpty}>
      <Icon name="phone" size={34} strokeWidth={1.5} />
      <p>
        Click <Icon name="phonePlus" size={16} strokeWidth={1.6} className={s.inlineIcon} /> to start a new voice or video call.
      </p>
    </div>
  );
}
