"use client";
/** Bars that sit around the message list: the pinned-messages banner under
 * the header, and the "Select messages" action bar that replaces the
 * composer while picking messages. */
import { useState } from "react";
import { Icon } from "@/components/common/Icon";
import { api, ApiError } from "@/lib/api";
import { describeMessage, nameOf } from "@/lib/messageText";
import type { Conversation } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { useUI } from "@/store/ui";
import s from "./chat.module.css";

/** Shows one pinned message at a time; clicking jumps to it and moves on
 * to the next pin (Signal cycles through up to three). */
export function PinnedBar({ conv }: { conv: Conversation }) {
  const meId = useAuth((st) => st.me!.id);
  const users = useChat((st) => st.users);
  const refresh = useChat((st) => st.refreshConversation);
  const toast = useUI((st) => st.toast);
  const pins = conv.pinned_messages ?? [];
  const [index, setIndex] = useState(0);
  const i = index % pins.length;
  const pin = pins[i];
  if (!pin) return null;

  const jump = () => {
    useUI.getState().setFocusMessage(pin.id);
    setIndex((n) => n + 1);
  };
  const unpin = () =>
    api
      .unpinMessage(pin.id)
      .then(() => refresh(conv.id))
      .then(() => toast("Message unpinned"))
      .catch((e) => toast(e instanceof ApiError ? e.message : "Couldn't unpin the message"));

  return (
    <div className={s.pinnedBar}>
      {pins.length > 1 && (
        <span className={s.pinnedTicks} aria-hidden>
          {pins.map((p, n) => (
            <i key={p.id} className={n === i ? s.pinnedTickOn : undefined} />
          ))}
        </span>
      )}
      <button className={s.pinnedBody} onClick={jump} aria-label="Go to pinned message">
        <Icon name="pin" size={16} />
        <span className={s.pinnedText}>
          <b>{nameOf(pin.sender_id ?? 0, meId, users)}</b>
          <span>{describeMessage(pin, meId, users)}</span>
        </span>
      </button>
      <button className={s.pinnedClose} onClick={unpin} aria-label="Unpin message" data-tip="Unpin">
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

/** "N selected" with Forward / Delete, shown in place of the composer. */
export function SelectionBar({ conv }: { conv: Conversation }) {
  const meId = useAuth((st) => st.me!.id);
  const ids = useUI((st) => st.selection?.ids ?? []);
  const clear = useUI((st) => st.clearSelect);
  const openModal = useUI((st) => st.openModal);
  const items = useChat((st) => st.messages[conv.id]?.items ?? []);
  const picked = items.filter((m) => ids.includes(m.id));
  const forwardable = picked.filter((m) => m.kind === "text" && !m.deleted);
  const canEveryone = picked.length > 0 && picked.every((m) => m.sender_id === meId && !m.deleted);

  return (
    <div className={s.selectBar}>
      <button className={s.selectCancel} onClick={clear} aria-label="Cancel selection" data-tip="Cancel">
        <Icon name="close" size={20} />
      </button>
      <span className={s.selectCount}>{picked.length} selected</span>
      <button
        className={s.selectAction}
        disabled={!forwardable.length}
        onClick={() => openModal({ kind: "forward", messages: forwardable })}
      >
        <Icon name="forward" size={18} />
        Forward
      </button>
      <button
        className={`${s.selectAction} ${s.selectDanger}`}
        disabled={!picked.length}
        onClick={() => openModal({ kind: "deleteMessage", messages: picked, canEveryone })}
      >
        <Icon name="trash" size={18} />
        Delete
      </button>
    </div>
  );
}
