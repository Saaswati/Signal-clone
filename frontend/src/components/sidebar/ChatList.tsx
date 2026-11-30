"use client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { IconButton, Menu, Spinner, useMenu } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { openConversation } from "@/lib/actions";
import { api } from "@/lib/api";
import { sortConversations, useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import { ConversationRow } from "./ConversationRow";
import { SearchResults } from "./SearchResults";
import s from "./sidebar.module.css";

export function ChatList({ archived }: { archived: boolean }) {
  const conversations = useChat((st) => st.conversations);
  const loaded = useChat((st) => st.loaded);
  const selectedId = useChat((st) => st.selectedId);
  const query = useUI((st) => st.searchQuery);
  const setQuery = useUI((st) => st.setSearchQuery);
  const unreadOnly = useUI((st) => st.unreadOnly);
  const toggleUnread = useUI((st) => st.toggleUnreadOnly);
  const setSidebar = useUI((st) => st.setSidebar);
  const connected = useUI((st) => st.connected);
  const toast = useUI((st) => st.toast);
  const searchRef = useRef<HTMLInputElement>(null);
  const menu = useMenu();

  useEffect(() => {
    const focus = () => searchRef.current?.focus();
    window.addEventListener("signal:focus-search", focus);
    return () => window.removeEventListener("signal:focus-search", focus);
  }, []);

  const all = useMemo(() => sortConversations(Object.values(conversations)), [conversations]);
  const archivedCount = all.filter((c) => c.is_archived).length;
  const visible = all.filter((c) => c.is_archived === archived && (!unreadOnly || c.unread_count > 0 || c.id === selectedId));

  const onSelect = useCallback((id: number) => openConversation(id), []);

  const markAllRead = async () => {
    const unread = all.filter((c) => c.unread_count > 0 && c.last_message);
    for (const c of unread) {
      useChat.getState().markReadLocal(c.id, c.last_message!.id);
      await api.markRead(c.id, c.last_message!.id).catch(() => {});
    }
    toast(unread.length ? "Marked all chats as read" : "No unread chats");
  };

  return (
    <div className={s.panel}>
      <header className={s.header}>
        {archived ? (
          <>
            <IconButton icon="back" label="Back" onClick={() => setSidebar("list")} />
            <h1 className={s.subHeaderTitle}>Archived chats</h1>
          </>
        ) : (
          <>
            <h1 className={s.headerTitle}>
              Chats
              {!connected && <span className={s.headerSub}>Connecting…</span>}
            </h1>
            <IconButton icon="compose" label="New chat" onClick={() => setSidebar("newChat")} />
            <IconButton icon="more" label="More options" onClick={menu.open} />
          </>
        )}
      </header>

      {!archived && (
        <div className={s.searchWrap}>
          <label className={s.search}>
            <Icon name="search" size={16} />
            <input
              ref={searchRef}
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search chats, contacts and messages"
            />
            {query && (
              <button className={s.clearBtn} onClick={() => setQuery("")} aria-label="Clear search">
                <Icon name="close" size={14} />
              </button>
            )}
          </label>
          <button
            className={`${s.filterBtn} ${unreadOnly ? s.filterBtnOn : ""}`}
            onClick={toggleUnread}
            aria-pressed={unreadOnly}
            aria-label="Filter by unread"
            title="Filter by unread"
          >
            <Icon name="filter" size={18} />
          </button>
        </div>
      )}

      {unreadOnly && !query && !archived && (
        <div className={s.filterNote}>
          Filtered by unread
          <button className={s.clearBtn} onClick={toggleUnread} aria-label="Clear filter">
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

      {query.trim() && !archived ? (
        <SearchResults query={query.trim()} />
      ) : (
        <div className={s.list} role="list">
          {!loaded && (
            <div className={s.emptyList}>
              <Spinner />
            </div>
          )}
          {loaded && visible.length === 0 && (
            <div className={s.emptyList}>
              {unreadOnly ? "No unread chats" : archived ? "No archived chats" : "No chats yet. Start one with the compose button."}
            </div>
          )}
          {visible.map((c) => (
            <ConversationRow key={c.id} conv={c} selected={c.id === selectedId} onSelect={onSelect} />
          ))}
          {!archived && archivedCount > 0 && !unreadOnly && (
            <button className={`${s.row} ${s.archivedRow}`} onClick={() => setSidebar("archived")}>
              Archived chats ({archivedCount})
            </button>
          )}
        </div>
      )}

      {menu.anchor && (
        <Menu
          anchor={menu.anchor}
          onClose={menu.close}
          items={[
            { label: "New group", icon: "users", onSelect: () => setSidebar("newGroup") },
            { label: "Mark all as read", icon: "check", onSelect: () => void markAllRead() },
            { label: "Archived chats", icon: "archive", onSelect: () => setSidebar("archived") },
          ]}
        />
      )}
    </div>
  );
}
