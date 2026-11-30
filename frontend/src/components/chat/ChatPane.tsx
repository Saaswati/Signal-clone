"use client";
import { useEffect, useState } from "react";
import { ConversationDetails } from "@/components/details/ConversationDetails";
import { markConversationRead } from "@/hooks/useRealtime";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./chat.module.css";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";

/** One open conversation: header + (timeline & composer | details panel). */
export function ChatPane({ conversationId }: { conversationId: number }) {
  const conv = useChat((st) => st.conversations[conversationId]);
  const bucket = useChat((st) => st.messages[conversationId]);
  const loadMessages = useChat((st) => st.loadMessages);
  const detailsOpen = useUI((st) => st.detailsOpen);

  // Snapshot of the read pointer when the chat was opened, for the
  // "Unread messages" divider (it shouldn't jump as we mark things read).
  const [readPointerAtOpen] = useState(() => (conv.unread_count > 0 ? conv.last_read_message_id : null));

  useEffect(() => {
    void loadMessages(conversationId);
  }, [conversationId, loadMessages]);

  // Mark as read whenever new messages land while the window is visible.
  const lastServerId = bucket?.items.reduce((max, m) => (m.id > max ? m.id : max), 0) ?? 0;
  useEffect(() => {
    if (!lastServerId) return;
    const tryMark = () => {
      const c = useChat.getState().conversations[conversationId];
      if (document.visibilityState === "visible" && c && (c.unread_count > 0 || c.last_read_message_id < lastServerId)) {
        markConversationRead(conversationId, lastServerId);
      }
    };
    tryMark();
    document.addEventListener("visibilitychange", tryMark);
    window.addEventListener("focus", tryMark);
    return () => {
      document.removeEventListener("visibilitychange", tryMark);
      window.removeEventListener("focus", tryMark);
    };
  }, [conversationId, lastServerId]);

  if (!conv) return null;

  return (
    <div className={s.pane}>
      <ChatHeader conv={conv} />
      {detailsOpen ? (
        <ConversationDetails conv={conv} />
      ) : (
        <>
          <MessageList conv={conv} readPointerAtOpen={readPointerAtOpen} />
          <Composer conv={conv} />
        </>
      )}
    </div>
  );
}
