"use client";
/** Search grouped like Signal: Chats, Contacts, Messages. Debounced. */
import { useEffect, useState } from "react";
import { ConversationAvatar, UserAvatar } from "@/components/common/Avatar";
import { Spinner } from "@/components/common/Controls";
import { useNow } from "@/hooks/useNow";
import { openChatWithUser, openConversation } from "@/lib/actions";
import { api } from "@/lib/api";
import { listTime, prettyPhone } from "@/lib/format";
import type { SearchResult } from "@/lib/types";
import { useChat } from "@/store/chat";
import { ConversationRow } from "./ConversationRow";
import s from "./sidebar.module.css";

function Highlight({ text, query }: { text: string; query: string }) {
  const i = text.toLowerCase().indexOf(query.toLowerCase());
  if (i < 0) return <>{text}</>;
  // Show a window around the match so long messages still reveal it.
  const start = Math.max(0, i - 30);
  return (
    <>
      {start > 0 && "…"}
      {text.slice(start, i)}
      <mark className={s.highlight}>{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  );
}

export function SearchResults({ query }: { query: string }) {
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const selectedId = useChat((st) => st.selectedId);
  const conversations = useChat((st) => st.conversations);
  const now = useNow();

  useEffect(() => {
    setLoading(true);
    let cancelled = false;
    const t = setTimeout(() => {
      api
        .search(query)
        .then((r) => !cancelled && setResult(r))
        .catch(() => !cancelled && setResult({ conversations: [], contacts: [], messages: [] }))
        .finally(() => !cancelled && setLoading(false));
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  if (!result) {
    return (
      <div className={s.emptyList}>
        <Spinner />
      </div>
    );
  }

  const empty = !result.conversations.length && !result.contacts.length && !result.messages.length;
  return (
    <div className={s.list} aria-busy={loading}>
      {empty && !loading && <div className={s.emptyList}>No results for &ldquo;{query}&rdquo;</div>}

      {result.conversations.length > 0 && <div className={s.sectionLabel}>Chats</div>}
      {result.conversations.map((c) => (
        <ConversationRow
          key={c.id}
          conv={conversations[c.id] ?? c}
          selected={c.id === selectedId}
          onSelect={(id) => openConversation(id)}
        />
      ))}

      {result.contacts.length > 0 && <div className={s.sectionLabel}>Contacts</div>}
      {result.contacts.map((u) => (
        <button key={u.id} className={s.row} onClick={() => void openChatWithUser(u.id)}>
          <UserAvatar user={u} size={48} />
          <div className={s.rowBody}>
            <span className={s.rowName}>
              <span>{u.nickname || u.display_name}</span>
            </span>
            <span className={s.rowSubtitle}>{u.username ? `@${u.username}` : prettyPhone(u.phone)}</span>
          </div>
        </button>
      ))}

      {result.messages.length > 0 && <div className={s.sectionLabel}>Messages</div>}
      {result.messages.map(({ message: m, conversation_title }) => {
        const conv = conversations[m.conversation_id];
        return (
          <button key={m.id} className={s.row} onClick={() => openConversation(m.conversation_id, m.id)}>
            {conv && <ConversationAvatar conv={conv} size={48} />}
            <div className={s.rowBody}>
              <div className={s.rowTop}>
                <span className={s.rowName}>
                  <span>{conversation_title}</span>
                </span>
                <span className={s.rowTime}>{listTime(m.created_at, now)}</span>
              </div>
              <span className={s.rowPreview}>
                <Highlight text={m.body} query={query} />
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
