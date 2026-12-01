"use client";
/** Renders whichever modal is active in the UI store. */
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Avatar, ConversationAvatar, UserAvatar } from "@/components/common/Avatar";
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
            <li>Edit, forward and delete-for-me from the message menu.</li>
            <li>Calls and Stories tabs rebuilt to match Signal Desktop.</li>
            <li>Settings → Chats: emoticon conversion, emoji skin tone and chat history export.</li>
            <li>Read receipts and typing indicators are enforced by the server.</li>
          </ul>
        </Modal>
      );
    case "chatColor":
      return <ChatColor onClose={close} />;
    case "forward":
      return <Forward message={modal.message} onClose={close} />;
    case "deleteMessage":
      return <DeleteMessage message={modal.message} canEveryone={modal.canEveryone} onClose={close} />;
    case "storyPrivacy":
      return <StoryPrivacy onClose={close} />;
    case "qrCode":
      return <QrCodeModal onClose={close} />;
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

/** Forward: pick one or more chats, a copy of the message is sent to each. */
function Forward({ message, onClose }: { message: Message; onClose: () => void }) {
  const conversations = useChat((st) => st.conversations);
  const upsert = useChat((st) => st.ingestMessage);
  const me = useAuth((st) => st.me!);
  const toast = useUI((st) => st.toast);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(conversations)
      .filter((c) => !c.is_archived || picked.includes(c.id))
      .filter((c) => !q || c.title.toLowerCase().includes(q))
      .sort((a, b) => Number(b.is_note_to_self) - Number(a.is_note_to_self) || b.last_activity_at.localeCompare(a.last_activity_at));
  }, [conversations, query, picked]);

  const send = async () => {
    setBusy(true);
    try {
      const copies = await api.forwardMessage(message.id, picked);
      copies.forEach((m) => upsert(m, me.id));
      toast(picked.length === 1 ? "Message forwarded" : `Forwarded to ${picked.length} chats`);
      onClose();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't forward the message");
      setBusy(false);
    }
  };

  const preview = message.body || (message.attachments[0]?.is_image ? "📷 Photo" : message.attachments[0]?.file_name) || "";

  return (
    <Modal
      title="Forward message"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={send} disabled={!picked.length || busy}>
            {busy ? "Sending…" : `Send${picked.length > 1 ? ` (${picked.length})` : ""}`}
          </Button>
        </>
      }
    >
      <div className={s.stack}>
        <div className={s.forwardPreview}>{preview}</div>
        <input className={fieldStyles.input} placeholder="Search chats" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className={s.list}>
          {list.length === 0 && <div className={s.muted} style={{ padding: 12 }}>No results for &ldquo;{query}&rdquo;</div>}
          {list.map((c) => {
            const on = picked.includes(c.id);
            return (
              <button
                key={c.id}
                className={s.row}
                onClick={() => setPicked((p) => (on ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                aria-pressed={on}
              >
                <ConversationAvatar conv={c} size={36} />
                <span className={s.rowName}>{c.title}</span>
                <RoundCheck checked={on} />
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

/** Signal's delete dialog: "Delete for me" always, "Delete for everyone" for your own messages. */
function DeleteMessage({ message, canEveryone, onClose }: { message: Message; canEveryone: boolean; onClose: () => void }) {
  const applyExpired = useChat((st) => st.applyExpired);
  const applyDeleted = useChat((st) => st.applyDeleted);
  const toast = useUI((st) => st.toast);

  const forMe = () => {
    onClose();
    applyExpired(message.conversation_id, [message.id]);
    api.deleteMessage(message.id, "me").catch(() => toast("Couldn't delete the message"));
  };
  const forEveryone = () => {
    onClose();
    applyDeleted(message.conversation_id, message.id);
    api.deleteMessage(message.id, "everyone").catch(() => toast("Couldn't delete the message"));
  };

  return (
    <Modal title="Delete message?" onClose={onClose} width={400}>
      <p style={{ margin: "0 0 16px", color: "var(--text-2)" }}>
        {canEveryone
          ? "You can delete this message just for yourself, or for everyone in this chat."
          : "This message will be deleted from this device only."}
      </p>
      <div className={s.deleteActions}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={forMe} data-autofocus={!canEveryone || undefined}>
          Delete for me
        </Button>
        {canEveryone && (
          <Button variant="danger" onClick={forEveryone}>
            Delete for everyone
          </Button>
        )}
      </div>
    </Modal>
  );
}

/** Stories → ⋯ → Story privacy. */
function StoryPrivacy({ onClose }: { onClose: () => void }) {
  const me = useAuth((st) => st.me!);
  const viewReceipts = usePrefs((st) => st.storyViewReceipts);
  const setPrefs = usePrefs((st) => st.set);
  const openModal = useUI((st) => st.openModal);
  const setNav = useUI((st) => st.setNav);
  const toast = useUI((st) => st.toast);
  const [viewers, setViewers] = useState<number | null>(null);

  useEffect(() => {
    api.contacts().then((c) => setViewers(c.length)).catch(() => setViewers(0));
  }, []);

  const soon = () => openModal({ kind: "comingSoon", title: "Custom stories", description: "Choosing specific viewers for a story is coming soon." });

  return (
    <Modal title="Story privacy" onClose={onClose} width={420}>
      <p className={s.storyText}>
        Stories automatically disappear after 24 hours. Choose who can view your story or create new stories with specific
        viewers or groups.
      </p>
      <h3 className={s.storyHeading}>My Stories</h3>
      <button className={s.storyRow} onClick={soon}>
        <span className={s.storyPlus}>
          <Icon name="plus" size={20} />
        </span>
        <span className={s.storyRowTitle}>New Story</span>
      </button>
      <button className={s.storyRow} onClick={soon}>
        <Avatar name={me.display_name} color={me.avatar_color} url={me.avatar_url} size={32} />
        <span>
          <span className={s.storyRowTitle}>My Story</span>
          <span className={s.storyRowSub}>
            All Signal connections{viewers === null ? "" : ` · ${viewers} viewer${viewers === 1 ? "" : "s"}`}
          </span>
        </span>
      </button>
      <div className={s.storyDivider} />
      <label className={s.storyCheck}>
        <input type="checkbox" checked={viewReceipts} onChange={(e) => setPrefs({ storyViewReceipts: e.target.checked })} />
        <span>
          <span className={s.storyRowTitle}>View Receipts</span>
          <span className={s.storyRowSub}>
            See and share when stories are viewed. If disabled, you won&apos;t see when others view your story.
          </span>
        </span>
      </label>
      <div className={s.storyFooter}>
        <span>If you opt out of stories you will no longer be able to share or view stories.</span>
        <button
          className={s.storyOff}
          onClick={() => {
            setPrefs({ storiesEnabled: false });
            onClose();
            setNav("chats");
            toast("Stories turned off. Turn them back on in Settings → Privacy.");
          }}
        >
          Turn off stories
        </button>
      </div>
    </Modal>
  );
}

/** Settings → profile → QR code: a scannable link to your username. */
function QrCodeModal({ onClose }: { onClose: () => void }) {
  const me = useAuth((st) => st.me!);
  const setSection = useUI((st) => st.setSettingsSection);
  const toast = useUI((st) => st.toast);
  const [svg, setSvg] = useState("");
  const link = me.username ? `${window.location.origin}/?u=${encodeURIComponent(me.username)}` : "";

  useEffect(() => {
    if (!link) return;
    QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#1b1b1b", light: "#ffffff" } })
      .then(setSvg)
      .catch(() => setSvg(""));
  }, [link]);

  return (
    <Modal title="QR code or link" onClose={onClose} width={360}>
      {me.username ? (
        <div className={s.qrWrap}>
          <div className={s.qrCard}>
            <div className={s.qrCode} dangerouslySetInnerHTML={{ __html: svg }} />
            <div className={s.qrUsername}>{me.username}</div>
          </div>
          <p className={s.muted} style={{ textAlign: "center", margin: 0 }}>
            Only share your QR code and link with people you trust. When shared, others will be able to view your username
            and start a chat with you.
          </p>
          <Button
            variant="secondary"
            onClick={() => navigator.clipboard?.writeText(link).then(() => toast("Link copied"))}
            data-autofocus
          >
            Copy link
          </Button>
        </div>
      ) : (
        <div className={s.stack}>
          <p style={{ margin: 0 }}>Set a username to get a QR code and link that others can use to start a chat with you.</p>
          <Button
            onClick={() => {
              onClose();
              setSection("profile");
            }}
          >
            Set username
          </Button>
        </div>
      )}
    </Modal>
  );
}
