"use client";
import { useUI } from "@/store/ui";
import { ChatList } from "./ChatList";
import { NewChatPanel } from "./NewChatPanel";
import { NewGroupPanel } from "./NewGroupPanel";

/** The left column for the Chats tab swaps between these views. */
export function Sidebar() {
  const view = useUI((s) => s.sidebar);
  if (view === "newChat") return <NewChatPanel />;
  if (view === "newGroup") return <NewGroupPanel />;
  return <ChatList archived={view === "archived"} />;
}
