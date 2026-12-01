"use client";
/** Chat settings → Notifications: mute state (with the same choices as the
 * header menu), what still notifies while muted, and unread reminders. */
import { Menu, Toggle, useMenu, type MenuItem } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { muteUntilLabel, useChatActions } from "@/components/chat/useChatActions";
import type { Conversation, WhileMuted } from "@/lib/types";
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
  const whileMenu = useMenu();
  const whileMuted = conv.while_muted ?? "none";

  // Mentions only exist in groups; calls apply to both.
  const choices: WhileMuted[] = conv.type === "group" ? ["none", "mentions", "calls", "mentions_calls"] : ["none", "calls"];
  const whileItems: MenuItem[] = choices.map((w) => ({
    label: WHILE_MUTED_LABEL[w],
    icon: w === whileMuted ? ("check" as const) : undefined,
    onSelect: () => void actions.patchMe({ while_muted: w }),
  }));

  const status = !conv.is_muted ? "Not muted" : conv.muted_until ? `Muted until ${muteUntilLabel(conv.muted_until)}` : "Muted always";

  return (
    <div className={s.panel}>
      <div className={s.inner}>
        <div className={s.card} style={{ marginTop: 0 }}>
          <div className={s.row}>
            <Icon name="bellOff" size={20} className={s.itemIcon} />
            <span className={s.itemText}>
              <span className={s.itemLabel}>Mute notifications</span>
              <span className={s.itemDesc}>{status}</span>
            </span>
            {conv.is_muted ? (
              <button className={s.pill} onClick={actions.unmute}>
                Unmute
              </button>
            ) : (
              <button className={s.pill} onClick={muteMenu.open} aria-haspopup="menu">
                Mute
              </button>
            )}
          </div>
          <button className={s.item} onClick={whileMenu.open} aria-haspopup="menu">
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
      {whileMenu.anchor && <Menu anchor={whileMenu.anchor} onClose={whileMenu.close} items={whileItems} />}
    </div>
  );
}
