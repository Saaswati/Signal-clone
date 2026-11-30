"use client";
/**
 * Settings, laid out like Signal Desktop's in-window settings:
 * a section list in the sidebar and the selected section on the right.
 * Theme, text size, notifications and privacy toggles are functional;
 * calls and linked devices are placeholders.
 */
import { useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/common/Avatar";
import { Button, ComingSoon, IconButton, Toggle, fieldStyles } from "@/components/common/Controls";
import { Icon, type IconName } from "@/components/common/Icon";
import sb from "@/components/sidebar/sidebar.module.css";
import { api, ApiError } from "@/lib/api";
import { AVATAR_COLOR_KEYS, avatarColor } from "@/lib/colors";
import { prettyPhone } from "@/lib/format";
import { useAuth } from "@/store/auth";
import { usePrefs, type FontSize, type ThemePref } from "@/store/prefs";
import { useUI, type SettingsSection } from "@/store/ui";
import s from "./settings.module.css";

const SECTIONS: { id: SettingsSection; label: string; icon: IconName }[] = [
  { id: "general", label: "General", icon: "settings" },
  { id: "appearance", label: "Appearance", icon: "palette" },
  { id: "chats", label: "Chats", icon: "chat" },
  { id: "calls", label: "Calls", icon: "phone" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "privacy", label: "Privacy", icon: "lock" },
  { id: "devices", label: "Linked devices", icon: "devices" },
  { id: "help", label: "Help", icon: "help" },
];

export function SettingsNav() {
  const me = useAuth((st) => st.me!);
  const section = useUI((st) => st.settingsSection);
  const setSection = useUI((st) => st.setSettingsSection);
  return (
    <div className={sb.panel}>
      <header className={sb.header}>
        <h1 className={sb.headerTitle}>Settings</h1>
      </header>
      <nav className={s.nav} aria-label="Settings sections">
        <button
          className={`${s.navProfile} ${section === "profile" ? s.navItemOn : ""}`}
          onClick={() => setSection("profile")}
        >
          <Avatar name={me.display_name} color={me.avatar_color} url={me.avatar_url} size={48} />
          <span>
            <div className={s.navProfileName}>{me.display_name}</div>
            <div className={s.navProfileSub}>{me.username ? `@${me.username}` : prettyPhone(me.phone)}</div>
          </span>
        </button>
        {SECTIONS.map((x) => (
          <button
            key={x.id}
            className={`${s.navItem} ${section === x.id ? s.navItemOn : ""}`}
            onClick={() => setSection(x.id)}
            aria-current={section === x.id ? "page" : undefined}
          >
            <Icon name={x.icon} size={20} />
            {x.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export function SettingsContent() {
  const section = useUI((st) => st.settingsSection);
  const closeDetail = useUI((st) => st.closeSettingsDetail);
  const title = section === "profile" ? "Profile" : SECTIONS.find((x) => x.id === section)?.label;
  return (
    <>
      <header className={s.header}>
        <IconButton icon="back" label="Back" className={s.mobileBack} onClick={closeDetail} />
        <h2 className={s.headerTitle}>{title}</h2>
      </header>
      <div className={s.content}>
        {section === "calls" ? (
          <ComingSoon icon="phone" title="Calling settings" text="Call settings will arrive together with voice and video calls." />
        ) : section === "devices" ? (
          <ComingSoon icon="devices" title="Linked devices" text="Link Signal on your phone to use this account on more devices. Coming soon." />
        ) : (
          <div className={s.page}>
            {section === "profile" && <ProfileSection />}
            {section === "general" && <GeneralSection />}
            {section === "appearance" && <AppearanceSection />}
            {section === "chats" && <ChatsSection />}
            {section === "notifications" && <NotificationsSection />}
            {section === "privacy" && <PrivacySection />}
            {section === "help" && <HelpSection />}
          </div>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- building blocks
function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={s.group}>
      {title && <h3 className={s.groupTitle}>{title}</h3>}
      <div className={s.card}>{children}</div>
    </section>
  );
}

function Row({ label, desc, children, onClick }: { label: string; desc?: string; children?: ReactNode; onClick?: () => void }) {
  const body = (
    <>
      <span className={s.rowText}>
        <span className={s.rowLabel}>{label}</span>
        {desc && <span className={s.rowDesc}>{desc}</span>}
      </span>
      {children}
    </>
  );
  return onClick ? (
    <button className={s.row} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={s.row}>{body}</div>
  );
}

function Radio<T extends string>({ value, current, label, onPick }: { value: T; current: T; label: string; onPick: (v: T) => void }) {
  return (
    <button className={`${s.row} ${s.radioRow}`} onClick={() => onPick(value)} role="radio" aria-checked={value === current}>
      <span className={`${s.radio} ${value === current ? s.radioOn : ""}`} />
      <span className={s.rowLabel}>{label}</span>
    </button>
  );
}

const soon = (title: string) => () => useUI.getState().openModal({ kind: "comingSoon", title });

// ---------------------------------------------------------------- sections
function ProfileSection() {
  const me = useAuth((st) => st.me!);
  const setMe = useAuth((st) => st.setMe);
  const logout = useAuth((st) => st.logout);
  const toast = useUI((st) => st.toast);
  const openModal = useUI((st) => st.openModal);
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(me.display_name);
  const [about, setAbout] = useState(me.about);
  const [username, setUsername] = useState(me.username ?? "");
  const [error, setError] = useState("");
  const dirty = name !== me.display_name || about !== me.about || username !== (me.username ?? "");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      setMe(await api.updateMe({ display_name: name.trim(), about: about.trim(), username: username.trim() || null }));
      toast("Profile updated");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save");
    }
  };

  const patch = async (p: Parameters<typeof api.updateMe>[0]) => {
    try {
      setMe(await api.updateMe(p));
    } catch {
      toast("Couldn't update profile");
    }
  };

  return (
    <>
      <div className={s.profileTop}>
        <button className={s.avatarBtn} onClick={() => fileRef.current?.click()} aria-label="Change photo">
          <Avatar name={me.display_name} color={me.avatar_color} url={me.avatar_url} size={96} />
          <span className={s.avatarEdit}>
            <Icon name="camera" size={16} />
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              setMe(await api.uploadAvatar(f));
              toast("Profile photo updated");
            } catch (err) {
              toast(err instanceof ApiError ? err.message : "Upload failed");
            }
          }}
        />
        {me.avatar_url ? (
          <Button variant="ghost" onClick={() => void patch({ remove_avatar: true })}>
            Remove photo
          </Button>
        ) : (
          <div className={s.swatches} role="radiogroup" aria-label="Avatar colour">
            {AVATAR_COLOR_KEYS.map((k) => (
              <button
                key={k}
                role="radio"
                aria-checked={k === me.avatar_color}
                aria-label={k}
                className={`${s.swatch} ${k === me.avatar_color ? s.swatchOn : ""}`}
                style={{ background: avatarColor(k).bg, borderColor: avatarColor(k).fg }}
                onClick={() => void patch({ avatar_color: k })}
              />
            ))}
          </div>
        )}
      </div>

      <form className={s.form} onSubmit={save}>
        <label className={fieldStyles.field}>
          <span className={fieldStyles.label}>Name</span>
          <input className={fieldStyles.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={64} required />
        </label>
        <label className={fieldStyles.field}>
          <span className={fieldStyles.label}>About</span>
          <input className={fieldStyles.input} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={140} placeholder="Write a few words about yourself" />
        </label>
        <label className={fieldStyles.field}>
          <span className={fieldStyles.label}>Username</span>
          <input className={fieldStyles.input} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={32} placeholder="e.g. alex.42" />
          <span className={fieldStyles.hint}>People can find you by username without seeing your phone number.</span>
        </label>
        {error && <div className={fieldStyles.error}>{error}</div>}
        <div className={s.actions}>
          <Button type="submit" disabled={!dirty || !name.trim()}>
            Save
          </Button>
        </div>
      </form>

      <Group title="Account">
        <Row label="Phone number" desc="Your number is only visible to people who have it in their contacts.">
          <span className={s.value}>{prettyPhone(me.phone)}</span>
        </Row>
        <Row
          label="Log out"
          desc="You can log back in with your phone number."
          onClick={() =>
            openModal({
              kind: "confirm",
              title: "Log out?",
              body: "Your messages stay on the server; you'll need your phone number to log back in.",
              confirmLabel: "Log out",
              danger: true,
              onConfirm: () => void logout(),
            })
          }
        >
          <Icon name="logout" size={18} />
        </Row>
      </Group>
    </>
  );
}

function GeneralSection() {
  return (
    <>
      <Group title="Language">
        <Row label="Language">
          <select className={s.select} disabled>
            <option>System (English)</option>
          </select>
        </Row>
      </Group>
      <Group title="Desktop">
        <Row label="Open at computer login" desc="Not applicable in the browser version." onClick={soon("Open at login")}>
          <span className={s.value}>Off</span>
        </Row>
        <Row label="Spell check text entered in message composition box" desc="Uses your browser's spell checker.">
          <span className={s.value}>Browser</span>
        </Row>
      </Group>
    </>
  );
}

function AppearanceSection() {
  const { theme, fontSize, set } = usePrefs();
  return (
    <>
      <Group title="Theme">
        {(["system", "light", "dark"] as ThemePref[]).map((t) => (
          <Radio key={t} value={t} current={theme} label={t === "system" ? "System" : t === "light" ? "Light" : "Dark"} onPick={(v) => set({ theme: v })} />
        ))}
      </Group>
      <Group title="Message text size">
        {(["small", "normal", "large"] as FontSize[]).map((f) => (
          <Radio key={f} value={f} current={fontSize} label={f[0].toUpperCase() + f.slice(1)} onPick={(v) => set({ fontSize: v })} />
        ))}
      </Group>
      <Group>
        <Row label="Chat color" desc="Change the color of your message bubbles." onClick={soon("Chat colors")}>
          <span className={s.value}>Ultramarine</span>
        </Row>
      </Group>
    </>
  );
}

function ChatsSection() {
  const { enterToSend, set } = usePrefs();
  return (
    <>
      <Group title="Chats">
        <Row label="Send messages with Enter" desc={enterToSend ? "Shift+Enter adds a new line." : "Ctrl/⌘+Enter sends; Enter adds a new line."}>
          <Toggle label="Send with Enter" checked={enterToSend} onChange={(v) => set({ enterToSend: v })} />
        </Row>
        <Row label="Generate link previews" desc="Link previews are coming soon." onClick={soon("Link previews")}>
          <span className={s.value}>Off</span>
        </Row>
      </Group>
      <Group title="Chat history">
        <Row label="Clear chat history" desc="Delete all messages on this device." onClick={soon("Clear chat history")}>
          <Icon name="trash" size={18} />
        </Row>
      </Group>
    </>
  );
}

function NotificationsSection() {
  const p = usePrefs();
  const toast = useUI((st) => st.toast);
  const [permission, setPermission] = useState(() => (typeof Notification !== "undefined" ? Notification.permission : "denied"));

  const setDesktop = async (on: boolean) => {
    if (on && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        toast("Notifications are blocked in your browser settings");
        return;
      }
    }
    p.set({ desktopNotifications: on });
  };

  return (
    <>
      <Group title="Messages">
        <Row label="In-app notifications" desc="Show a toast when a message arrives in another chat.">
          <Toggle label="In-app notifications" checked={p.showToasts} onChange={(v) => p.set({ showToasts: v })} />
        </Row>
        <Row label="Desktop notifications" desc={permission === "denied" ? "Blocked by your browser." : "Notify when Signal is in the background."}>
          <Toggle label="Desktop notifications" checked={p.desktopNotifications && permission === "granted"} onChange={(v) => void setDesktop(v)} />
        </Row>
        <Row label="Notification sound">
          <Toggle label="Notification sound" checked={p.notificationSound} onChange={(v) => p.set({ notificationSound: v })} />
        </Row>
        <Row label="Show name and message" desc="Turn off to show only “New message”.">
          <Toggle label="Show name and message" checked={p.showMessageContent} onChange={(v) => p.set({ showMessageContent: v })} />
        </Row>
      </Group>
    </>
  );
}

function PrivacySection() {
  const me = useAuth((st) => st.me!);
  const setMe = useAuth((st) => st.setMe);
  const toast = useUI((st) => st.toast);
  const update = async (patch: { read_receipts_enabled?: boolean; typing_indicators_enabled?: boolean }) => {
    try {
      setMe(await api.updateMe(patch));
    } catch {
      toast("Couldn't update privacy settings");
    }
  };
  return (
    <>
      <Group title="Phone number">
        <Row label="Who can see my number" desc="Only people who already have your number." onClick={soon("Phone number privacy")}>
          <span className={s.value}>Nobody</span>
        </Row>
      </Group>
      <Group title="Messaging">
        <Row
          label="Read receipts"
          desc="If read receipts are disabled, you won't be able to see read receipts from others."
        >
          <Toggle label="Read receipts" checked={me.read_receipts_enabled} onChange={(v) => void update({ read_receipts_enabled: v })} />
        </Row>
        <Row
          label="Typing indicators"
          desc="If typing indicators are disabled, you won't be able to see typing indicators from others."
        >
          <Toggle label="Typing indicators" checked={me.typing_indicators_enabled} onChange={(v) => void update({ typing_indicators_enabled: v })} />
        </Row>
        <Row label="Blocked" onClick={soon("Blocked contacts")}>
          <span className={s.value}>0 contacts</span>
        </Row>
      </Group>
      <Group title="Disappearing messages">
        <Row label="Default timer for new chats" desc="Set per chat from Chat settings." onClick={soon("Default timer")}>
          <span className={s.value}>Off</span>
        </Row>
      </Group>
      <Group title="Encryption">
        <Row label="End-to-end encryption" desc="Simulated in this clone — messages are stored in plain text on the demo server.">
          <Icon name="lock" size={18} />
        </Row>
      </Group>
    </>
  );
}

function HelpSection() {
  const openModal = useUI((st) => st.openModal);
  return (
    <>
      <Group>
        <Row label="Keyboard shortcuts" onClick={() => openModal({ kind: "shortcuts" })}>
          <Icon name="keyboard" size={18} />
        </Row>
        <Row label="Version" desc="Signal clone — Next.js + FastAPI + SQLite">
          <span className={s.value}>1.0.0</span>
        </Row>
      </Group>
      <Group title="About this clone">
        <Row
          label="Demo build"
          desc="Built as an SDE take-home assignment. Phone verification and end-to-end encryption are simulated; calls, stories and linked devices are placeholders."
        />
      </Group>
    </>
  );
}
