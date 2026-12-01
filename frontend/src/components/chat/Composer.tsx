"use client";
/**
 * Message composer: auto-growing input, Enter-to-send, reply preview,
 * attachments (picker, paste, drag & drop), emoji panel and typing events.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/common/Icon";
import { api, ApiError } from "@/lib/api";
import { nameOf } from "@/lib/messageText";
import { inChatSound } from "@/lib/notify";
import { socketRef } from "@/lib/socket";
import type { Attachment, Conversation } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { usePrefs } from "@/store/prefs";
import { useUI } from "@/store/ui";
import s from "./chat.module.css";

const EMOJI = [
  "😀", "😂", "🥹", "😊", "😍", "🥰", "😘", "😎",
  "🤔", "🙃", "😅", "😭", "😤", "😴", "🤯", "🥳",
  "👍", "👎", "👏", "🙏", "💪", "👋", "🤝", "✌️",
  "❤️", "🧡", "💛", "💚", "💙", "💜", "🔥", "✨",
  "🎉", "🎂", "☕", "🍕", "🏔️", "⚽", "📚", "💻",
  "✅", "❌", "⭐", "💯", "👀", "🤞", "🙌", "😢",
];

const TYPING_REFRESH_MS = 3000;
const TYPING_IDLE_MS = 3500;

interface Staged {
  key: string;
  name: string;
  preview: string | null;
  attachment: Attachment | null;
  failed: boolean;
}

export function Composer({ conv }: { conv: Conversation }) {
  const me = useAuth((st) => st.me!);
  const users = useChat((st) => st.users);
  const draft = useChat((st) => st.drafts[conv.id] ?? "");
  const setDraft = useChat((st) => st.setDraft);
  const replyTo = useChat((st) => st.replyTo[conv.id]);
  const setReplyTo = useChat((st) => st.setReplyTo);
  const sendMessage = useChat((st) => st.sendMessage);
  const enterToSend = usePrefs((st) => st.enterToSend);
  const spellCheck = usePrefs((st) => st.spellCheck);
  const toast = useUI((st) => st.toast);

  const [staged, setStaged] = useState<Staged[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typing = useRef<{ active: boolean; lastSent: number; idle?: ReturnType<typeof setTimeout> }>({ active: false, lastSent: 0 });

  // ---- typing indicator (respects the privacy toggle)
  const stopTyping = useCallback(() => {
    const t = typing.current;
    if (t.idle) clearTimeout(t.idle);
    if (t.active) socketRef.send({ type: "typing", conversation_id: conv.id, is_typing: false });
    t.active = false;
  }, [conv.id]);

  const noteTyping = () => {
    if (!me.typing_indicators_enabled || conv.is_note_to_self) return;
    const t = typing.current;
    const now = Date.now();
    if (!t.active || now - t.lastSent > TYPING_REFRESH_MS) {
      socketRef.send({ type: "typing", conversation_id: conv.id, is_typing: true });
      t.active = true;
      t.lastSent = now;
    }
    if (t.idle) clearTimeout(t.idle);
    t.idle = setTimeout(stopTyping, TYPING_IDLE_MS);
  };

  useEffect(() => stopTyping, [stopTyping]);

  // ---- auto-grow
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  // ---- attachments
  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files).slice(0, 10);
      for (const file of list) {
        if (file.size > 10 * 1024 * 1024) {
          toast(`"${file.name}" is larger than 10 MB`);
          continue;
        }
        const key = `${file.name}-${file.size}-${Math.random()}`;
        const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
        setStaged((cur) => [...cur, { key, name: file.name, preview, attachment: null, failed: false }]);
        api
          .uploadAttachment(file)
          .then((att) => setStaged((cur) => cur.map((x) => (x.key === key ? { ...x, attachment: att } : x))))
          .catch((e) => {
            toast(e instanceof ApiError ? e.message : "Upload failed");
            setStaged((cur) => cur.filter((x) => x.key !== key));
          });
      }
      textRef.current?.focus();
    },
    [toast],
  );

  useEffect(() => {
    const attach = () => fileRef.current?.click();
    const focus = () => textRef.current?.focus();
    window.addEventListener("signal:attach", attach);
    window.addEventListener("signal:focus-composer", focus);
    return () => {
      window.removeEventListener("signal:attach", attach);
      window.removeEventListener("signal:focus-composer", focus);
    };
  }, []);

  // Drag & drop anywhere over the window.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      if (e.dataTransfer?.files.length) addFiles(e.dataTransfer.files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [addFiles]);

  // Focus the input when switching chats or starting a reply.
  useEffect(() => {
    if (window.matchMedia("(min-width: 769px)").matches) textRef.current?.focus();
  }, [conv.id, replyTo]);

  const uploading = staged.some((x) => !x.attachment);
  const canSend = (draft.trim().length > 0 || staged.length > 0) && !uploading;

  const send = () => {
    if (!canSend) return;
    const attachments = staged.map((x) => x.attachment!).filter(Boolean);
    void sendMessage(conv.id, draft.trim(), attachments);
    inChatSound();
    setDraft(conv.id, "");
    staged.forEach((x) => x.preview && URL.revokeObjectURL(x.preview));
    setStaged([]);
    setEmojiOpen(false);
    stopTyping();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      const sendCombo = enterToSend ? !e.shiftKey : e.ctrlKey || e.metaKey;
      if (sendCombo) {
        e.preventDefault();
        send();
      }
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = textRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    setDraft(conv.id, draft.slice(0, start) + emoji + draft.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  return (
    <div className={s.composer}>
      {dragging && <div className={s.dropHint}>Drop files to attach</div>}
      {emojiOpen && (
        <div className={s.emojiPanel} role="dialog" aria-label="Emoji">
          {EMOJI.map((e) => (
            <button key={e} onClick={() => insertEmoji(e)} aria-label={e}>
              {e}
            </button>
          ))}
        </div>
      )}
      <div className={s.composerInner}>
        <div className={s.composerRow}>
          <div className={s.inputBox}>
            {replyTo && (
              <div className={s.replyBox}>
                <div className={s.replyBody}>
                  <strong>{nameOf(replyTo.sender_id, me.id, users)}</strong>
                  <span>{replyTo.body || (replyTo.attachments[0]?.is_image ? "📷 Photo" : replyTo.attachments[0]?.file_name)}</span>
                </div>
                <button className={s.composerBtn} style={{ width: 24, height: 24 }} onClick={() => setReplyTo(conv.id, null)} aria-label="Cancel reply">
                  <Icon name="close" size={14} />
                </button>
              </div>
            )}
            {staged.length > 0 && (
              <div className={s.staged}>
                {staged.map((x) => (
                  <div key={x.key} className={s.stagedItem} title={x.name}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {x.preview ? <img src={x.preview} alt="" /> : <span>{x.name}</span>}
                    {!x.attachment && <span style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.35)" }} />}
                    <button
                      className={s.stagedRemove}
                      onClick={() => setStaged((cur) => cur.filter((y) => y.key !== x.key))}
                      aria-label={`Remove ${x.name}`}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className={s.inputLine}>
              <button className={s.composerBtn} onClick={() => setEmojiOpen((v) => !v)} aria-label="Emoji" title="Emoji">
                <Icon name="smile" size={20} />
              </button>
              <textarea
                ref={textRef}
                className={s.textarea}
                rows={1}
                spellCheck={spellCheck}
                placeholder={conv.is_note_to_self ? "Note to self" : "Message"}
                value={draft}
                maxLength={4000}
                onChange={(e) => {
                  setDraft(conv.id, e.target.value);
                  if (e.target.value) noteTyping();
                  else stopTyping();
                }}
                onKeyDown={onKeyDown}
                onPaste={(e) => {
                  const files = Array.from(e.clipboardData.files);
                  if (files.length) {
                    e.preventDefault();
                    addFiles(files);
                  }
                }}
                aria-label="Message"
              />
              <button className={s.composerBtn} onClick={() => fileRef.current?.click()} aria-label="Attach file" title="Attach file">
                <Icon name="attach" size={20} />
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
          {canSend ? (
            <button className={s.sendBtn} onClick={send} aria-label="Send message" title="Send">
              <Icon name="send" size={20} strokeWidth={2.2} />
            </button>
          ) : (
            <button
              className={s.composerBtn}
              style={{ width: 40, height: 40 }}
              onClick={() => toast("Voice messages are coming soon")}
              aria-label="Record voice message"
              title="Voice message"
            >
              <Icon name="mic" size={22} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
