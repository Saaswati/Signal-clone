"use client";
/** Renders whichever modal is active in the UI store. */
import { useEffect, useMemo, useState } from "react";
import { UserAvatar } from "@/components/common/Avatar";
import { Button, RoundCheck, fieldStyles } from "@/components/common/Controls";
import { Icon } from "@/components/common/Icon";
import { Modal } from "@/components/common/Modal";
import { StatusIcon } from "@/components/chat/MessageStatus";
import { SHORTCUTS } from "@/hooks/useKeyboardShortcuts";
import { openChatWithUser } from "@/lib/actions";
import { api, ApiError } from "@/lib/api";
import { prettyPhone } from "@/lib/format";
import type { Message, User } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { CHAT_COLORS, usePrefs } from "@/store/prefs";
import { useUI, type Modal as ModalState } from "@/store/ui";
import s from "./modals.module.css";

export function ModalHost() {
  const modal = useUI((st) => st.modal);
  const close = useUI((st) => st.closeModal);
  if (!modal) return null;
  switch (modal.kind) {
    case "findUser":
      return <FindUser by={modal.by} onClose={close} />;
    case "userCard":
      return <UserCard user={modal.user} onClose={close} />;
    case "addMembers":
      return <AddMembers conversationId={modal.conversationId} onClose={close} />;
    case "editGroup":
      return <EditGroup conversationId={modal.conversationId} onClose={close} />;
    case "safetyNumber":
      return <SafetyNumber user={modal.user} onClose={close} />;
    case "messageInfo":
      return <MessageInfo message={modal.message} onClose={close} />;
    case "shortcuts":
      return <Shortcuts onClose={close} />;
    case "lightbox":
      return <Lightbox url={modal.url} name={modal.name} onClose={close} />;
    case "confirm":
      return <Confirm modal={modal} onClose={close} />;
    case "whatsNew":
      return (
        <Modal title="What's new" onClose={close} footer={<Button onClick={close} data-autofocus>OK</Button>}>
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, color: "var(--text-1)" }}>
            <li>Settings redesigned to match Signal Desktop, with working theme, chat colour and zoom.</li>
            <li>Notification controls: content shown, reaction alerts, sounds and badge count.</li>
            <li>Privacy: read receipts and typing indicators are enforced by the server.</li>
            <li>Disappearing messages, reactions, replies and attachments.</li>
          </ul>
        </Modal>
      );
    case "chatColor":
      return <ChatColor onClose={close} />;
    case "comingSoon":
      return (
        <Modal title={modal.title} onClose={close} footer={<Button onClick={close} data-autofocus>OK</Button>}>
          {modal.description ?? "This feature is coming soon."}
        </Modal>
      );
  }
}

function Confirm({ modal, onClose }: { modal: Extract<ModalState, { kind: "confirm" }>; onClose: () => void }) {
  return (
    <Modal
      title={modal.title}
      onClose={onClose}
      width={380}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={modal.danger ? "danger" : "primary"}
            data-autofocus
            onClick={() => {
              onClose();
              modal.onConfirm();
            }}
          >
            {modal.confirmLabel}
          </Button>
        </>
      }
    >
      {modal.body}
    </Modal>
  );
}

/** "Find by phone number / username" → shows the profile, then Message / Add. */
function FindUser({ by, onClose }: { by: "phone" | "username"; onClose: () => void }) {
  const [value, setValue] = useState(by === "phone" ? "+91" : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const openModal = useUI((st) => st.openModal);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await api.lookup(by === "phone" ? { phone: value } : { username: value });
      openModal({ kind: "userCard", user });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  return (
    <Modal title={by === "phone" ? "Find by phone number" : "Find by username"} onClose={onClose}>
      <form className={s.stack} onSubmit={submit}>
        <label className={fieldStyles.field}>
          <span className={fieldStyles.label}>{by === "phone" ? "Phone number (with country code)" : "Username"}</span>
          <input
            className={fieldStyles.input}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={by === "phone" ? "+91 98000 00004" : "username.01"}
            inputMode={by === "phone" ? "tel" : "text"}
          />
          <span className={fieldStyles.hint}>
            {by === "phone" ? "Try +919800000004 (Ananya) from the demo data." : "Try kabir.10 or sara.88 from the demo data."}
          </span>
        </label>
        {error && <div className={fieldStyles.error}>{error}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!value.trim() || busy}>
            {busy ? "Searching…" : "Next"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function UserCard({ user, onClose }: { user: User; onClose: () => void }) {
  const meId = useAuth((st) => st.me!.id);
  const toast = useUI((st) => st.toast);
  const [isContact, setIsContact] = useState(user.is_contact);
  const isMe = user.id === meId;

  return (
    <Modal
      onClose={onClose}
      width={360}
      footer={
        <>
          {!isMe && !isContact && (
            <Button
              variant="secondary"
              onClick={() =>
                api
                  .addContact({ phone: user.phone })
                  .then(() => {
                    setIsContact(true);
                    toast(`${user.display_name} added to contacts`);
                  })
                  .catch((e) => toast(e instanceof ApiError ? e.message : "Couldn't add contact"))
              }
            >
              <Icon name="userPlus" size={16} /> Add to contacts
            </Button>
          )}
          <Button
            data-autofocus
            onClick={() => {
              onClose();
              void openChatWithUser(user.id);
            }}
          >
            Message
          </Button>
        </>
      }
    >
      <div className={s.userCard}>
        <UserAvatar user={user} size={80} />
        <div className={s.userName}>{user.display_name}</div>
        <div className={s.muted}>
          {prettyPhone(user.phone)}
          {user.username ? ` · @${user.username}` : ""}
        </div>
        {user.about && <div style={{ color: "var(--text-1)", marginTop: 4 }}>{user.about}</div>}
        {isContact && !isMe && <div className={s.muted} style={{ marginTop: 6 }}>In your contacts</div>}
      </div>
    </Modal>
  );
}

function AddMembers({ conversationId, onClose }: { conversationId: number; onClose: () => void }) {
  const conv = useChat((st) => st.conversations[conversationId]);
  const upsert = useChat((st) => st.upsertConversation);
  const toast = useUI((st) => st.toast);
  const [contacts, setContacts] = useState<User[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.contacts().then(setContacts).catch(() => {});
  }, []);

  const memberIds = useMemo(() => new Set(conv?.members.map((m) => m.user.id)), [conv]);
  const candidates = contacts.filter(
    (u) => !memberIds.has(u.id) && (u.nickname || u.display_name).toLowerCase().includes(query.toLowerCase()),
  );

  const add = async () => {
    setBusy(true);
    try {
      upsert(await api.addMembers(conversationId, picked));
      toast(`Added ${picked.length} member${picked.length === 1 ? "" : "s"}`);
      onClose();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't add members");
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Add members"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={add} disabled={!picked.length || busy}>
            {busy ? "Adding…" : `Add${picked.length ? ` (${picked.length})` : ""}`}
          </Button>
        </>
      }
    >
      <div className={s.stack}>
        <input className={fieldStyles.input} placeholder="Search contacts" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className={s.list}>
          {candidates.length === 0 && <div className={s.muted} style={{ padding: 12 }}>Everyone in your contacts is already in this group.</div>}
          {candidates.map((u) => {
            const on = picked.includes(u.id);
            return (
              <button
                key={u.id}
                className={s.row}
                onClick={() => setPicked((p) => (on ? p.filter((x) => x !== u.id) : [...p, u.id]))}
                aria-pressed={on}
              >
                <UserAvatar user={u} size={36} />
                <span className={s.rowName}>{u.nickname || u.display_name}</span>
                <RoundCheck checked={on} />
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

function EditGroup({ conversationId, onClose }: { conversationId: number; onClose: () => void }) {
  const conv = useChat((st) => st.conversations[conversationId]);
  const upsert = useChat((st) => st.upsertConversation);
  const toast = useUI((st) => st.toast);
  const [title, setTitle] = useState(conv?.title ?? "");
  const [description, setDescription] = useState(conv?.description ?? "");
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      upsert(await api.updateConversation(conversationId, { title: title.trim(), description: description.trim() }));
      toast("Group updated");
      onClose();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn't update the group");
      setBusy(false);
    }
  };

  return (
    <Modal title="Edit group" onClose={onClose}>
      <form className={s.stack} onSubmit={save}>
        <label className={fieldStyles.field}>
          <span className={fieldStyles.label}>Group name</span>
          <input className={fieldStyles.input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={64} />
        </label>
        <label className={fieldStyles.field}>
          <span className={fieldStyles.label}>Description</span>
          <textarea className={fieldStyles.input} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={480} />
        </label>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!title.trim() || busy}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Deterministic fake safety number (60 digits) derived from both user ids.
 * Real Signal derives it from both identity keys; key exchange is mocked here. */
function SafetyNumber({ user, onClose }: { user: User; onClose: () => void }) {
  const meId = useAuth((st) => st.me!.id);
  const groups = useMemo(() => {
    const [a, b] = [meId, user.id].sort((x, y) => x - y);
    let seed = a * 7919 + b * 104729;
    const out: string[] = [];
    for (let i = 0; i < 12; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      out.push(String(seed % 100000).padStart(5, "0"));
    }
    return out;
  }, [meId, user.id]);

  return (
    <Modal title="Safety number" onClose={onClose} footer={<Button onClick={onClose} data-autofocus>Done</Button>}>
      <div className={s.stack}>
        <div className={s.safety}>
          {groups.map((g, i) => (
            <span key={i}>{g}</span>
          ))}
        </div>
        <div style={{ color: "var(--text-2)", fontSize: 13 }}>
          To verify end-to-end encryption with {user.display_name}, compare the numbers above with their device. In this demo the
          keys are simulated, so this number is illustrative only.
        </div>
      </div>
    </Modal>
  );
}

function MessageInfo({ message, onClose }: { message: Message; onClose: () => void }) {
  const users = useChat((st) => st.users);
  const meId = useAuth((st) => st.me!.id);
  const live = useChat((st) => st.messages[message.conversation_id]?.items.find((m) => m.id === message.id)) ?? message;
  const sender = live.sender_id === meId ? "You" : users[live.sender_id ?? 0]?.display_name ?? "Unknown";
  return (
    <Modal title="Message details" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <div className={s.stack} style={{ gap: 0 }}>
        <div className={s.infoRow}>
          <span>From</span>
          <span>{sender}</span>
        </div>
        <div className={s.infoRow}>
          <span>Sent</span>
          <span>{new Date(live.created_at).toLocaleString()}</span>
        </div>
        {live.status && (
          <div className={s.infoRow}>
            <span>Status</span>
            <span style={{ display: "flex", alignItems: "center", gap: 6, textTransform: "capitalize" }}>
              <StatusIcon status={live.status} /> {live.status}
            </span>
          </div>
        )}
        {live.expires_at && (
          <div className={s.infoRow}>
            <span>Disappears</span>
            <span>{new Date(live.expires_at).toLocaleString()}</span>
          </div>
        )}
        {live.reactions.length > 0 && (
          <div className={s.infoRow}>
            <span>Reactions</span>
            <span>{live.reactions.map((r) => `${r.emoji} ${users[r.user_id]?.display_name ?? (r.user_id === meId ? "You" : "")}`).join(", ")}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Shortcuts({ onClose }: { onClose: () => void }) {
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const label = (k: string) => (k === "Mod" ? (isMac ? "⌘" : "Ctrl") : k === "Alt" && isMac ? "⌥" : k);
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
      <div>
        {SHORTCUTS.map((sc) => (
          <div key={sc.label} className={s.shortcutRow}>
            <span>{sc.label}</span>
            <span className={s.keys}>
              {sc.keys.map((k) => (
                <kbd key={k} className={s.key}>
                  {label(k)}
                </kbd>
              ))}
            </span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function Lightbox({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  return (
    <div className={s.lightbox} onClick={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-label={name}>
      <div className={s.lightboxBar}>
        <span>{name}</span>
        <a href={url} download={name} target="_blank" rel="noopener noreferrer" aria-label="Download">
          <Icon name="download" size={20} />
        </a>
        <button onClick={onClose} aria-label="Close">
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className={s.lightboxImg} onClick={(e) => e.target === e.currentTarget && onClose()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={name} />
      </div>
    </div>
  );
}

function ChatColor({ onClose }: { onClose: () => void }) {
  const current = usePrefs((st) => st.chatColor);
  const set = usePrefs((st) => st.set);
  return (
    <Modal title="Chat color" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, justifyItems: "center", padding: "8px 0" }}>
        {CHAT_COLORS.map((c) => (
          <button
            key={c.id}
            onClick={() => set({ chatColor: c.id })}
            aria-label={c.name}
            title={c.name}
            aria-pressed={c.id === current}
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: c.value,
              outline: c.id === current ? "2px solid var(--text-1)" : "none",
              outlineOffset: 3,
            }}
          />
        ))}
      </div>
    </Modal>
  );
}
