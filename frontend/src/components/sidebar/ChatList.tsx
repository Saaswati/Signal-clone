"use client";
import { useCallback, useMemo } from "react";
import { Menu, Spinner, useMenu } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { openConversation } from "@/lib/actions";
import { sortConversations, useChat } from "@/store/chat";
import { usePrefs } from "@/store/prefs";
import { useUI } from "@/store/ui";
import { ConversationRow } from "./ConversationRow";
import { SearchBox } from "./SearchBox";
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
  const openModal = useUI((st) => st.openModal);
  const promoDismissed = usePrefs((st) => st.promoDismissed);
  const setPrefs = usePrefs((st) => st.set);
  const menu = useMenu();

  const all = useMemo(() => sortConversations(Object.values(conversations)), [conversations]);
  const archivedCount = all.filter((c) => c.is_archived).length;
  const visible = all.filter((c) => c.is_archived === archived && (!unreadOnly || c.unread_count > 0 || c.id === selectedId));

  const onSelect = useCallback((id: number) => openConversation(id), []);

  return (
    <div className={s.panel}>
      <header className={`${s.header} ${archived ? s.headerCentered : ""}`}>
        {archived ? (
          <>
            <button className={s.backBtn} onClick={() => setSidebar("list")} aria-label="Back" data-tip="Back">
              <Icon name="back" size={22} strokeWidth={1.8} />
            </button>
            <h1 className={s.centerTitle}>Archived Chats</h1>
          </>
        ) : (
          <>
            <h1 className={s.headerTitle}>
              Chats
              {!connected && <span className={s.headerSub}>Connecting…</span>}
            </h1>
            <button className={s.headerBtn} onClick={() => setSidebar("newChat")} aria-label="New chat" data-tip="New chat">
              <Icon name="compose" size={24} strokeWidth={1.6} />
            </button>
            <button
              className={`${s.headerBtn} ${menu.anchor ? s.headerBtnActive : ""}`}
              onClick={menu.open}
              aria-label="More actions"
              data-tip="More actions"
            >
              <Icon name="more" size={20} />
            </button>
          </>
        )}
      </header>

      {!archived && (
        <div className={s.searchWrap}>
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder={unreadOnly ? "Search unread chats" : "Search"}
            label="Search chats, contacts and messages"
          />
          <button
            className={`${s.filterBtn} ${unreadOnly ? s.filterBtnOn : ""}`}
            onClick={toggleUnread}
            aria-pressed={unreadOnly}
            aria-label="Filter by unread"
            data-tip="Filter by unread"
          >
            <Icon name="filter" size={24} strokeWidth={1.7} />
          </button>
        </div>
      )}

      {unreadOnly && !query && !archived && <div className={s.filterLabel}>Filtered by unread</div>}

      {query.trim() && !archived ? (
        <SearchResults query={query.trim()} />
      ) : loaded && all.length === 0 && !archived ? (
        <div className={s.noChats}>
          <strong>No chats</strong>
          <span>Recent chats will appear here.</span>
        </div>
      ) : (
        <div className={s.list} role="list">
          {!loaded && (
            <div className={s.emptyList}>
              <Spinner />
            </div>
          )}
          {loaded && visible.length === 0 && archived && <div className={s.emptyList}>No archived chats</div>}
          {loaded && visible.length === 0 && unreadOnly && <div className={s.emptyList}>No unread chats</div>}
          {visible.map((c) => (
            <ConversationRow key={c.id} conv={c} selected={c.id === selectedId} onSelect={onSelect} />
          ))}
          {unreadOnly && (
            <div className={s.clearFilterWrap}>
              <button className={s.clearFilter} onClick={toggleUnread}>
                Clear filter
              </button>
            </div>
          )}
          {!archived && archivedCount > 0 && !unreadOnly && (
            <button className={`${s.row} ${s.archivedRow}`} onClick={() => setSidebar("archived")}>
              Archived chats ({archivedCount})
            </button>
          )}
        </div>
      )}

      {!archived && !promoDismissed && (
        <div className={`${s.promo} ${loaded && all.length === 0 ? s.promoFloating : ""}`} role="note">
          <span className={s.promoIcon}>
            <Icon name="at" size={22} strokeWidth={1.8} />
          </span>
          <div>
            <div className={s.promoTitle}>New ways to connect</div>
            <div className={s.promoText}>Introducing phone number privacy, optional usernames and links.</div>
          </div>
          <div className={s.promoActions}>
            <button onClick={() => setPrefs({ promoDismissed: true })}>Dismiss</button>
            <button
              onClick={() => {
                setPrefs({ promoDismissed: true });
                useUI.getState().openModal({ kind: "findUser", by: "username" });
              }}
            >
              Learn more
            </button>
          </div>
        </div>
      )}

      {menu.anchor && (
        <Menu
          anchor={menu.anchor}
          onClose={menu.close}
          // Same three entries as Signal Desktop's chat list "⋯" menu.
          items={[
            { label: "View Archive", icon: "archive", onSelect: () => setSidebar("archived") },
            {
              label: "Add chat folder",
              icon: "folder",
              onSelect: () =>
                openModal({ kind: "comingSoon", title: "Chat folders", description: "Organizing chats into folders is coming soon." }),
            },
            {
              label: "Notification profile",
              icon: "moon",
              submenu: [
                { label: "Notification Profile", header: true },
                {
                  label: "Settings",
                  icon: "settings",
                  onSelect: () => {
                    useUI.getState().setNav("settings");
                    useUI.getState().setSettingsSection("notifications");
                  },
                },
              ],
            },
          ]}
        />
      )}
    </div>
  );
}
