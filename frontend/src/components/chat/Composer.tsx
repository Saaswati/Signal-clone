"use client";
/**
 * Message composer: auto-growing input, Enter to send (Shift+Enter for a new
 * line), reply bar, edit mode, attachments (picker, paste, drag & drop),
 * emoji panel, typed-emoticon conversion and typing events.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { EmojiPanel } from "@/components/common/EmojiPanel";
import { Icon } from "@/components/common/Icon";
import { api, ApiError } from "@/lib/api";
import { convertEmoticons } from "@/lib/emoji";
import { nameOf } from "@/lib/messageText";
import { inChatSound } from "@/lib/notify";
import { socketRef } from "@/lib/socket";
import type { Attachment, Conversation, Message } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { usePrefs } from "@/store/prefs";
import { useUI } from "@/store/ui";
import s from "./chat.module.css";

const TYPING_REFRESH_MS = 3000;
const TYPING_IDLE_MS = 3500;

interface Staged {
  key: string;
  name: string;
  preview: string | null;
  attachment: Attachment | null;
  failed: boolean;
}

function previewText(m: Message): string {
  if (m.body) return m.body;
  const a = m.attachments[0];
  return a ? (a.is_image ? "📷 Photo" : a.file_name) : "";
}

export function Composer({ conv }: { conv: Conversation }) {
  const me = useAuth((st) => st.me!);
  const users = useChat((st) => st.users);
  const draft = useChat((st) => st.drafts[conv.id] ?? "");
  const setDraft = useChat((st) => st.setDraft);
  const replyTo = useChat((st) => st.replyTo[conv.id]);
  const setReplyTo = useChat((st) => st.setReplyTo);
  const sendMessage = useChat((st) => st.sendMessage);
  const editing = useChat((st) => st.editing[conv.id] ?? null);
  const setEditing = useChat((st) => st.setEditing);
  const applyEdited = useChat((st) => st.applyEdited);
  const spellCheck = usePrefs((st) => st.spellCheck);
  const autoEmoji = usePrefs((st) => st.convertEmoticons);
  const toast = useUI((st) => st.toast);

  const [staged, setStaged] = useState<Staged[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typing = useRef<{ active: boolean; lastSent: number; idle?: ReturnType<typeof setTimeout> }>({ active: false, lastSent: 0 });
  /** The draft that was in the box before an edit started; restored after. */
  const savedDraft = useRef<string | null>(null);
  const editingId = useRef<number | null>(null);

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

  // Entering edit mode loads the message text; leaving restores the draft.
  useEffect(() => {
    const st = useChat.getState();
    if (editing && editingId.current !== editing.id) {
      if (editingId.current === null) savedDraft.current = st.drafts[conv.id] ?? "";
      editingId.current = editing.id;
      st.setDraft(conv.id, editing.body);
    } else if (!editing && editingId.current !== null) {
      editingId.current = null;
      st.setDraft(conv.id, savedDraft.current ?? "");
      savedDraft.current = null;
    }
  }, [editing, conv.id]);

  // Focus the input when switching chats or starting a reply / edit.
  useEffect(() => {
    if (window.matchMedia("(min-width: 769px)").matches || replyTo || editing) {
      const el = textRef.current;
      el?.focus();
      if (editing) requestAnimationFrame(() => el?.setSelectionRange(el.value.length, el.value.length));
    }
  }, [conv.id, replyTo, editing]);

  const uploading = staged.some((x) => !x.attachment);
  const canSend = editing
    ? draft.trim().length > 0 || editing.attachments.length > 0
    : (draft.trim().length > 0 || staged.length > 0) && !uploading;

  const finishEdit = async (m: Message) => {
    const body = (autoEmoji ? convertEmoticons(draft) : draft).trim();
    setEditing(conv.id, null);
    if (body === m.body) return;
    const before = m.body;
    applyEdited(conv.id, m.id, body, new Date().toISOString());
    try {
      const saved = await api.editMessage(m.id, body);
      applyEdited(conv.id, m.id, saved.body, saved.edited_at ?? new Date().toISOString());
    } catch (e) {
      applyEdited(conv.id, m.id, before, m.edited_at); // roll back
      toast(e instanceof ApiError ? e.message : "Couldn't edit the message");
    }
  };

  const send = () => {
    if (!canSend) return;
    if (editing) {
      void finishEdit(editing);
      stopTyping();
      return;
    }
    const attachments = staged.map((x) => x.attachment!).filter(Boolean);
    const body = (autoEmoji ? convertEmoticons(draft) : draft).trim();
    void sendMessage(conv.id, body, attachments);
    inChatSound();
    setDraft(conv.id, "");
    staged.forEach((x) => x.preview && URL.revokeObjectURL(x.preview));
    setStaged([]);
    setEmojiOpen(false);
    stopTyping();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    } else if (e.key === "Escape" && (editing || replyTo)) {
      e.preventDefault();
      e.stopPropagation();
      if (editing) setEditing(conv.id, null);
      else setReplyTo(conv.id, null);
    } else if (e.key === "ArrowUp" && !draft && !editing && !replyTo) {
      // Signal: ↑ in an empty composer edits your last message.
      const items = useChat.getState().messages[conv.id]?.items ?? [];
      const mine = [...items].reverse().find((m) => m.id > 0 && m.sender_id === me.id && m.kind === "text" && !m.deleted);
      if (mine && Date.now() - new Date(mine.created_at).getTime() < 24 * 3600 * 1000) {
        e.preventDefault();
        setEditing(conv.id, mine);
      }
    }
  };

  /** Live conversion: when a space or newline follows an emoticon. */
  const onChangeText = (value: string, caret: number) => {
    let next = value;
    let pos = caret;
    if (autoEmoji && caret > 0 && /\s/.test(value[caret - 1] ?? "")) {
      const head = value.slice(0, caret);
      const converted = convertEmoticons(head);
      if (converted !== head) {
        next = converted + value.slice(caret);
        pos = converted.length;
        requestAnimationFrame(() => textRef.current?.setSelectionRange(pos, pos));
      }
    }
    setDraft(conv.id, next);
    if (next && !editing) noteTyping();
    else stopTyping();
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
      {emojiOpen && <EmojiPanel className={s.emojiAnchor} onPick={insertEmoji} onClose={() => setEmojiOpen(false)} />}
      <div className={s.composerInner}>
        {(replyTo || editing) && (
          <div className={s.replyBar}>
            <div className={s.replyBody}>
              <strong>{editing ? "Edit message" : nameOf(replyTo!.sender_id, me.id, users)}</strong>
              <span>{previewText(editing ?? replyTo!)}</span>
            </div>
            <button
              className={s.replyClose}
              onClick={() => (editing ? setEditing(conv.id, null) : setReplyTo(conv.id, null))}
              aria-label={editing ? "Cancel edit" : "Cancel reply"}
              data-tip={editing ? "Cancel edit" : "Cancel reply"}
            >
              <Icon name="close" size={12} strokeWidth={2.4} />
            </button>
          </div>
        )}
        <div className={s.composerRow}>
          <button
            className={s.composerBtn}
            onClick={() => setEmojiOpen((v) => !v)}
            aria-label="Emoji"
            data-tip="Emoji"
            data-emoji-toggle
          >
            <Icon name="smile" size={22} strokeWidth={1.6} />
          </button>
          <div className={s.inputBox}>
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
              <textarea
                ref={textRef}
                className={s.textarea}
                rows={1}
                spellCheck={spellCheck}
                placeholder={editing ? "Edit message" : "Message"}
                value={draft}
                maxLength={4000}
                onChange={(e) => onChangeText(e.target.value, e.target.selectionStart)}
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
            </div>
          </div>
          {canSend ? (
            <button
              className={s.sendBtn}
              onClick={send}
              aria-label={editing ? "Save edit" : "Send message"}
              data-tip={editing ? "Save" : "Send"}
            >
              <Icon name={editing ? "check" : "send"} size={18} strokeWidth={2.2} />
            </button>
          ) : (
            <button
              className={s.composerBtn}
              onClick={() => toast("Voice messages are coming soon")}
              aria-label="Record voice message"
              data-tip="Voice message"
            >
              <Icon name="mic" size={22} strokeWidth={1.6} />
            </button>
          )}
          <button
            className={s.composerBtn}
            onClick={() => fileRef.current?.click()}
            aria-label="Attach file"
            data-tip="Attach file"
            disabled={!!editing}
          >
            <Icon name="plus" size={22} strokeWidth={1.6} />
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
    </div>
  );
}
