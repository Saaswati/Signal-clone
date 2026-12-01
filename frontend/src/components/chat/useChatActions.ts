"use client";
/** Chat actions shared by the header's "⋯" menu and the chat settings panel,
 * so both offer the same mute / timer / block / leave behaviour. */
import type { MenuItem } from "@/components/common/Controls";
import { api, ApiError } from "@/lib/api";
import { DISAPPEARING_OPTIONS } from "@/lib/format";
import type { Conversation } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";

const HOUR = 3600_000;

export type MembershipPatch = Parameters<typeof api.updateMembership>[1];

export function useChatActions(conv: Conversation) {
  const meId = useAuth((st) => st.me!.id);
  const upsert = useChat((st) => st.upsertConversation);
  const refresh = useChat((st) => st.refreshConversation);
  const removeConversation = useChat((st) => st.removeConversation);
  const setDetailsOpen = useUI((st) => st.setDetailsOpen);
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);

  const fail = (e: unknown, fallback: string) => toast(e instanceof ApiError ? e.message : fallback);

  const patchMe = async (patch: MembershipPatch, msg?: string) => {
    try {
      upsert(await api.updateMembership(conv.id, patch));
      if (msg) toast(msg);
    } catch (e) {
      fail(e, "Couldn't update this chat");
    }
  };

  const setTimer = async (seconds: number) => {
    if (seconds === conv.disappearing_seconds) return; // no system message for a no-op
    try {
      upsert(await api.updateConversation(conv.id, { disappearing_seconds: seconds }));
    } catch (e) {
      fail(e, "Couldn't change the timer");
    }
  };

  const muteFor = (ms: number | null) =>
    void patchMe(
      { is_muted: true, muted_until: ms === null ? null : new Date(Date.now() + ms).toISOString() },
      "Notifications muted",
    );
  const unmute = () => void patchMe({ is_muted: false }, "Notifications unmuted");

  const muteItems: MenuItem[] = [
    ...(conv.is_muted
      ? [
          { label: conv.muted_until ? `Muted until ${muteUntilLabel(conv.muted_until)}` : "Muted always", header: true },
          { label: "Unmute", onSelect: unmute },
        ]
      : [{ label: "Mute this chat for...", header: true }]),
    { label: "1 hour", onSelect: () => muteFor(HOUR) },
    { label: "8 hours", onSelect: () => muteFor(8 * HOUR) },
    { label: "1 day", onSelect: () => muteFor(24 * HOUR) },
    { label: "1 week", onSelect: () => muteFor(7 * 24 * HOUR) },
    { label: "Until...", onSelect: () => openModal({ kind: "muteUntil", conversationId: conv.id }) },
    { label: "Always", onSelect: () => muteFor(null) },
  ];

  // Signal lists "Off" first, then the longest timer down to the shortest.
  const timerItems: MenuItem[] = [DISAPPEARING_OPTIONS[0], ...DISAPPEARING_OPTIONS.slice(1).reverse()].map((o) => ({
    label: o.label,
    icon: o.seconds === conv.disappearing_seconds ? ("check" as const) : undefined,
    onSelect: () => void setTimer(o.seconds),
  }));

  const leaveGroup = async (msg: string) => {
    try {
      await api.removeMember(conv.id, meId);
      removeConversation(conv.id);
      setDetailsOpen(false);
      toast(msg);
    } catch (e) {
      fail(e, "Couldn't leave the group");
    }
  };

  const confirmLeave = () =>
    openModal({
      kind: "confirm",
      title: "Leave group?",
      body: "You will no longer be able to send or receive messages in this group.",
      confirmLabel: "Leave",
      danger: true,
      onConfirm: () => void leaveGroup(`You left "${conv.title}"`),
    });

  const peerName = conv.peer ? conv.peer.nickname || conv.peer.display_name : conv.title;

  /** 1:1: block the person. Group: block = leave and stop getting updates. */
  const confirmBlock = () =>
    conv.type === "group"
      ? openModal({
          kind: "confirm",
          title: `Block and leave "${conv.title}"?`,
          body: "You will leave this group and no longer receive messages or updates from it.",
          confirmLabel: "Block",
          danger: true,
          onConfirm: () => void leaveGroup(`You blocked and left "${conv.title}"`),
        })
      : openModal({
          kind: "confirm",
          title: `Block ${peerName}?`,
          body: "Blocked people won't be able to call you or send you messages.",
          confirmLabel: "Block",
          danger: true,
          onConfirm: async () => {
            try {
              await api.blockUser(conv.peer!.id);
              await refresh(conv.id);
              toast(`${peerName} blocked`);
            } catch (e) {
              fail(e, "Couldn't block");
            }
          },
        });

  const unblock = async () => {
    try {
      await api.unblockUser(conv.peer!.id);
      await refresh(conv.id);
      toast(`${peerName} unblocked`);
    } catch (e) {
      fail(e, "Couldn't unblock");
    }
  };

  /** Mocked: there's no Signal server to report to, so we just confirm it. */
  const confirmReportSpam = () =>
    openModal({
      kind: "confirm",
      title: "Report spam?",
      body: `${peerName} will be flagged as possible spam. Your messages are never shared when you report.`,
      confirmLabel: "Report",
      danger: true,
      onConfirm: () => toast("Reported as spam"),
    });

  const confirmDelete = () =>
    openModal({
      kind: "confirm",
      title: "Delete chat?",
      body: "This chat's message history will be deleted from this device. It will come back if someone sends a new message.",
      confirmLabel: "Delete",
      danger: true,
      onConfirm: async () => {
        try {
          await api.deleteChat(conv.id);
          removeConversation(conv.id);
          setDetailsOpen(false);
          toast("Chat deleted");
        } catch (e) {
          fail(e, "Couldn't delete this chat");
        }
      },
    });

  return {
    patchMe,
    setTimer,
    muteItems,
    timerItems,
    unmute,
    confirmLeave,
    confirmBlock,
    unblock,
    confirmReportSpam,
    confirmDelete,
  };
}

/** "3:45 pm" today, otherwise "Dec 4, 3:45 pm". */
export function muteUntilLabel(iso: string) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString()
    ? time
    : `${d.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`;
}
