"use client";
/** Chat settings → Chat Color: a live preview, the palette (solid and
 * gradient colours plus a custom one), and reset actions. The choice is
 * stored per chat on the server and only affects your own view. */
import { useRef } from "react";
import { StatusIcon } from "@/components/chat/MessageStatus";
import { useChatActions } from "@/components/chat/useChatActions";
import { Icon } from "@/components/common/Icon";
import { api } from "@/lib/api";
import type { Conversation } from "@/lib/types";
import { useChat } from "@/store/chat";
import { CHAT_COLORS, resolveChatColor, usePrefs } from "@/store/prefs";
import { useUI } from "@/store/ui";
import s from "./details.module.css";

export function ChatColorPage({ conv }: { conv: Conversation }) {
  const actions = useChatActions(conv);
  const globalColor = usePrefs((st) => st.chatColor);
  const setPrefs = usePrefs((st) => st.set);
  const conversations = useChat((st) => st.conversations);
  const upsert = useChat((st) => st.upsertConversation);
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);
  const picker = useRef<HTMLInputElement>(null);

  const current = conv.chat_color ?? globalColor;
  const preview = resolveChatColor(current);
  const isCustom = !!current && current.startsWith("#");
  const time = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const now = new Date();

  const choose = (id: string) => void actions.patchMe({ chat_color: id });

  const resetAll = () =>
    openModal({
      kind: "confirm",
      title: "Reset all chat colors?",
      body: "Every chat will go back to the default chat color.",
      confirmLabel: "Reset",
      onConfirm: async () => {
        setPrefs({ chatColor: CHAT_COLORS[0].id });
        const custom = Object.values(conversations).filter((c) => c.chat_color);
        await Promise.all(custom.map((c) => api.updateMembership(c.id, { chat_color: "" }).then(upsert).catch(() => {})));
        toast("Chat colors reset");
      },
    });

  return (
    <div className={s.panel}>
      <div className={s.inner}>
        {/* Preview */}
        <div
          className={`${s.card} ${s.colorPreview}`}
          style={{ marginTop: 0, ["--preview-bg" as string]: preview.background, ["--preview-solid" as string]: preview.solid }}
        >
          <div className={`${s.pBubble} ${s.pOut}`}>
            This is how your chat color looks.
            <span className={s.pMeta}>
              {time(new Date(now.getTime() - 2 * 3600_000))}
              <StatusIcon status="read" size={14} />
            </span>
          </div>
          <div className={`${s.pBubble} ${s.pIn}`}>
            Another bubble.
            <span className={s.pMeta}>{time(new Date(now.getTime() - 3600_000))}</span>
          </div>
          <div className={`${s.pBubble} ${s.pOut}`}>
            Only you can see this color.
            <span className={s.pMeta}>
              Now
              <StatusIcon status="delivered" size={14} />
            </span>
          </div>
        </div>

        {/* Palette */}
        <div className={`${s.card} ${s.swatches}`} role="radiogroup" aria-label="Chat color">
          {CHAT_COLORS.map((c) => (
            <button
              key={c.id}
              role="radio"
              aria-checked={current === c.id}
              aria-label={c.name}
              data-tip={c.name}
              className={`${s.swatch} ${current === c.id ? s.swatchOn : ""}`}
              style={{ background: c.gradient ?? c.value }}
              onClick={() => choose(c.id)}
            />
          ))}
          {isCustom && (
            <button
              role="radio"
              aria-checked
              aria-label="Custom color"
              className={`${s.swatch} ${s.swatchOn}`}
              style={{ background: current }}
              onClick={() => picker.current?.click()}
            />
          )}
          <button className={`${s.swatch} ${s.swatchAdd}`} aria-label="Custom color" data-tip="Custom color" onClick={() => picker.current?.click()}>
            <Icon name="plus" size={22} strokeWidth={2} />
          </button>
          <input
            ref={picker}
            type="color"
            className={s.hiddenInput}
            defaultValue={preview.solid}
            onChange={(e) => choose(e.target.value)}
            tabIndex={-1}
            aria-hidden
          />
        </div>

        {/* Resets */}
        <div className={s.card}>
          <button className={s.item} onClick={() => void actions.patchMe({ chat_color: "" }, "Chat color reset")} disabled={!conv.chat_color}>
            <span className={s.itemLabel}>Reset chat color</span>
          </button>
          <button className={s.item} onClick={resetAll}>
            <span className={s.itemLabel}>Reset all chat colors</span>
          </button>
        </div>
      </div>
    </div>
  );
}
