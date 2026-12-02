"use client";
/** Chat settings → Notifications: mute state (with the same choices as the
 * header menu), what still notifies while muted, and unread reminders. */
import { Menu, Toggle, useMenu } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { muteUntilLabel, useChatActions } from "@/components/chat/useChatActions";
import type { Conversation, WhileMuted } from "@/lib/types";
import { useUI } from "@/store/ui";
import s from "./details.module.css";

const WHILE_MUTED_LABEL: Record<WhileMuted, string> = {
  none: "None",
  mentions: "Mentions",
  calls: "Calls",
  mentions_calls: "Mentions and calls",
};

export function NotificationsPage({ conv }: { conv: Conversation }) {
  const actions = useChatActions(conv);
  const muteMenu = useMenu();
  const whileMuted = conv.while_muted ?? "none";

  const status = !conv.is_muted ? "Not muted" : conv.muted_until ? `Muted until ${muteUntilLabel(conv.muted_until)}` : "Muted always";

  return (
    <div className={s.panel}>
      <div className={`${s.inner} ${s.innerSub}`}>
        <div className={s.card} style={{ marginTop: 0 }}>
          <div className={s.row}>
            <Icon name="bellOff" size={20} className={s.itemIcon} />
            <span className={s.itemText}>
              <span className={s.itemLabel}>Mute notifications</span>
              <span className={s.itemDesc}>{status}</span>
            </span>
            {conv.is_muted ? (
              <button className={`${s.pill} ${s.pillStrong}`} onClick={actions.unmute}>
                Unmute
              </button>
            ) : (
              <button className={`${s.pill} ${s.pillStrong}`} onClick={muteMenu.open} aria-haspopup="menu">
                Mute
              </button>
            )}
          </div>
          <button className={`${s.item} ${s.itemRow}`} onClick={() => useUI.getState().setDetailsPage("whileMuted")}>
            <Icon name="bellRing" size={20} className={s.itemIcon} />
            <span className={s.itemText}>
              <span className={s.itemLabel}>While muted</span>
              <span className={s.itemDesc}>Choose notifications to show while this chat is muted.</span>
            </span>
            <span className={s.itemValue}>
              {WHILE_MUTED_LABEL[whileMuted]}
              <Icon name="chevronRight" size={16} />
            </span>
          </button>
        </div>

        <div className={s.card}>
          <div className={s.row}>
            <Icon name="refresh" size={20} className={s.itemIcon} />
            <span className={s.itemText}>
              <span className={s.itemLabel}>Unread reminders</span>
              <span className={s.itemDesc}>Occasionally notify when there are unread messages while this chat is muted.</span>
            </span>
            <Toggle
              label="Unread reminders"
              checked={!!conv.unread_reminders}
              onChange={(v) => void actions.patchMe({ unread_reminders: v })}
            />
          </div>
        </div>
      </div>
      {muteMenu.anchor && <Menu anchor={muteMenu.anchor} onClose={muteMenu.close} items={actions.muteItems} />}
    </div>
  );
}

/** Chat settings → Notifications → While muted: what still notifies while
 * the chat is muted. Mentions only exist in groups; calls apply to both. */
export function WhileMutedPage({ conv }: { conv: Conversation }) {
  const actions = useChatActions(conv);
  const w = conv.while_muted ?? "none";
  const mentions = w === "mentions" || w === "mentions_calls";
  const calls = w === "calls" || w === "mentions_calls";
  const set = (m: boolean, c: boolean) => {
    const next: WhileMuted = m && c ? "mentions_calls" : m ? "mentions" : c ? "calls" : "none";
    void actions.patchMe({ while_muted: next });
  };

  return (
    <div className={s.panel}>
      <div className={`${s.inner} ${s.innerSub}`}>
        <div className={s.card} style={{ marginTop: 0 }}>
          {conv.type === "group" && (
            <div className={s.row}>
              <Icon name="at" size={20} className={s.itemIcon} />
              <span className={s.itemText}>
                <span className={s.itemLabel}>Mentions</span>
                <span className={s.itemDesc}>Notify when you&apos;re mentioned while this chat is muted.</span>
              </span>
              <Toggle label="Mentions" checked={mentions} onChange={(v) => set(v, calls)} />
            </div>
          )}
          <div className={s.row}>
            <Icon name="phone" size={20} className={s.itemIcon} />
            <span className={s.itemText}>
              <span className={s.itemLabel}>Calls</span>
              <span className={s.itemDesc}>Ring or notify when a call is started while this chat is muted.</span>
            </span>
            <Toggle label="Calls" checked={calls} onChange={(v) => set(mentions, v)} />
          </div>
        </div>
      </div>
    </div>
  );
}
