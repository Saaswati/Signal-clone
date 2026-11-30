/** Cross-store navigation helpers used by many components. */
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import { api } from "./api";

export function openConversation(id: number, focusMessageId?: number) {
  const ui = useUI.getState();
  ui.setNav("chats");
  ui.setSidebar("list");
  ui.setDetailsOpen(false);
  ui.setFocusMessage(focusMessageId ?? null);
  useChat.getState().select(id);
}

/** Get-or-create the 1:1 chat with a user and open it. */
export async function openChatWithUser(userId: number) {
  const conv = await api.openDirect(userId);
  useChat.getState().upsertConversation(conv);
  openConversation(conv.id);
}
