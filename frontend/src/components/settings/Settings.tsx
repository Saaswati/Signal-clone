"use client";
/**
 * Settings, laid out like Signal Desktop's in-window settings:
 * the section list in the sidebar, the selected section on the right.
 *
 * What is functional:
 *  - Account/profile editing, logout, "Delete data"
 *  - Appearance: theme, chat (bubble) colour, zoom level
 *  - Chats: keep muted chats archived (server), spell check, emoticon → emoji,
 *    emoji skin tone, export chat history (JSON download), import contacts
 *  - Notifications: on/off, content shown, reaction alerts, sounds, badge rules
 *  - Privacy: read receipts & typing indicators (enforced by the server),
 *    default disappearing timer for new groups, hide/show Stories
 *  - General: microphone/camera permission prompts
 * Everything else persists locally but has no backing feature (calls, backups…).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/common/Avatar";
import { IconButton, Toggle } from "@/components/common/Controls";
import { Icon, type IconName } from "@/components/common/Icon";
import { api, ApiError } from "@/lib/api";
import { AVATAR_COLOR_KEYS, avatarColor } from "@/lib/colors";
import { SKIN_TONES, withSkinTone } from "@/lib/emoji";
import { DISAPPEARING_OPTIONS, nationalPhone, prettyPhone } from "@/lib/format";
import { useAuth } from "@/store/auth";
import { useChat } from "@/store/chat";
import { CHAT_COLORS, usePrefs, ZOOM_LEVELS, type Prefs } from "@/store/prefs";
import { useUI, type SettingsSection } from "@/store/ui";
import s from "./settings.module.css";

const SECTIONS: { id: SettingsSection; label: string; icon: IconName }[] = [
  { id: "account", label: "Account", icon: "account" },
  { id: "donate", label: "Donate to Signal", icon: "heart" },
  { id: "general", label: "General", icon: "settings" },
  { id: "appearance", label: "Appearance", icon: "appearance" },
  { id: "chats", label: "Chats", icon: "chat" },
  { id: "calls", label: "Calls", icon: "phone" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "privacy", label: "Privacy", icon: "lock" },
  { id: "data", label: "Data usage", icon: "dataUsage" },
  { id: "backups", label: "Backups", icon: "backup" },
];

// ================================================================ sidebar
export function SettingsNav() {
  const me = useAuth((st) => st.me!);
  const section = useUI((st) => st.settingsSection);
  const setSection = useUI((st) => st.setSettingsSection);

  const item = (x: (typeof SECTIONS)[number]) => (
    <button
      key={x.id}
      className={`${s.item} ${section === x.id ? s.itemOn : ""}`}
      onClick={() => setSection(x.id)}
      aria-current={section === x.id ? "page" : undefined}
    >
      <Icon name={x.icon} size={24} strokeWidth={1.6} />
      {x.label}
    </button>
  );

  return (
    <div className={s.sidebar}>
      <header className={s.sideHeader}>
        <h1 className={s.sideTitle}>Settings</h1>
      </header>
      <nav className={s.nav} aria-label="Settings sections">
        <div className={`${s.profile} ${section === "profile" ? s.itemOn : ""}`}>
          <button className={s.profileMain} onClick={() => setSection("profile")}>
            <Avatar name={me.display_name} color={me.avatar_color} url={me.avatar_url} size={48} />
            <span className={s.profileText}>
              <span className={s.profileName}>{me.display_name}</span>
              <span className={s.profileSub}>{nationalPhone(me.phone)}</span>
              {me.username && <span className={s.profileSub}>{me.username}</span>}
            </span>
          </button>
          <button
            className={s.qrBtn}
            onClick={() => useUI.getState().openModal({ kind: "qrCode" })}
            aria-label="QR code or link"
            data-tip="QR code or link"
          >
            <Icon name="qr" size={20} strokeWidth={1.6} />
          </button>
        </div>
        {SECTIONS.slice(0, 2).map(item)}
        <div className={s.navDivider} />
        {SECTIONS.slice(2).map(item)}
      </nav>
    </div>
  );
}

// ================================================================ content
export function SettingsContent() {
  const section = useUI((st) => st.settingsSection);
  const closeDetail = useUI((st) => st.closeSettingsDetail);
  const pages: Record<SettingsSection, ReactNode> = {
    profile: <ProfilePage />,
    account: <AccountPage />,
    donate: <DonatePage />,
    general: <GeneralPage />,
    appearance: <AppearancePage />,
    chats: <ChatsPage />,
    calls: <CallsPage />,
    notifications: <NotificationsPage />,
    privacy: <PrivacyPage />,
    data: <DataUsagePage />,
    backups: <BackupsPage />,
  };
  return (
    <div className={s.content}>
      <IconButton icon="back" label="Back" className={s.mobileBack} onClick={closeDetail} />
      {pages[section]}
    </div>
  );
}

// ================================================================ building blocks
function Page({ title, compact, children }: { title: string; compact?: boolean; children: ReactNode }) {
  return (
    <>
      <h2 className={`${s.title} ${compact ? s.titleCompact : ""}`}>{title}</h2>
      <div className={`${s.page} ${compact ? s.pageWide : ""}`}>{children}</div>
    </>
  );
}

const Card = ({ children }: { children: ReactNode }) => <div className={s.card}>{children}</div>;
const Section = ({ children }: { children: ReactNode }) => <h3 className={s.sectionTitle}>{children}</h3>;
const Note = ({ children }: { children: ReactNode }) => <p className={s.note}>{children}</p>;

function Row({
  label,
  desc,
  icon,
  children,
  onClick,
  chevron,
  size,
}: {
  label: ReactNode;
  desc?: ReactNode;
  icon?: IconName;
  children?: ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  size?: "control" | "controlLg" | "tall";
}) {
  const cls = [s.row, icon && s.rowIcon, size === "control" && s.rowControl, size === "controlLg" && s.rowControlLg, size === "tall" && s.rowTall].filter(Boolean).join(" ");
  const body = (
    <>
      {icon && <Icon name={icon} size={23} strokeWidth={1.6} />}
      <span className={s.rowText}>
        <span>{label}</span>
        {desc && <span className={s.rowDesc}>{desc}</span>}
      </span>
      {children}
      {chevron && <Icon name="chevronRight" size={16} className={s.chev} />}
    </>
  );
  return onClick ? (
    <button className={cls} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function PillSelect<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <span className={s.pillWrap}>
      <span className={s.pillFace} aria-hidden="true">
        {current?.label}
        <Icon name="chevronDown" size={14} strokeWidth={2} />
      </span>
      <select
        className={s.pillSelect}
        value={String(value)}
        aria-label={label}
        onChange={(e) => {
          const opt = options.find((o) => String(o.value) === e.target.value);
          if (opt) onChange(opt.value);
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Toggle bound to a boolean device preference. */
function PrefToggle({ k, label, desc, onEnable }: { k: keyof Prefs; label: string; desc?: ReactNode; onEnable?: () => Promise<boolean> }) {
  const value = usePrefs((st) => st[k]) as boolean;
  const set = usePrefs((st) => st.set);
  return (
    <Row label={label} desc={desc} size={desc ? "tall" : undefined}>
      <Toggle
        label={label}
        checked={value}
        onChange={async (v) => {
          if (v && onEnable && !(await onEnable())) return;
          set({ [k]: v } as Partial<Prefs>);
        }}
      />
    </Row>
  );
}

const soon = (title: string, description?: string) => () =>
  useUI.getState().openModal({ kind: "comingSoon", title, description });

function deviceName(): string {
  if (typeof navigator === "undefined") return "Web";
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return "iOS";
  if (/Android/.test(ua)) return "Android";
  if (/Mac/.test(ua)) return "macOS";
  if (/Windows/.test(ua)) return "Windows";
  if (/Linux/.test(ua)) return "Linux";
  return "Web";
}

async function requestMedia(kind: "audio" | "video"): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ [kind]: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    useUI.getState().toast(`${kind === "audio" ? "Microphone" : "Camera"} access was blocked by your browser`);
    return false;
  }
}

// ================================================================ pages
function AccountPage() {
  const me = useAuth((st) => st.me!);
  const logout = useAuth((st) => st.logout);
  const setSection = useUI((st) => st.setSettingsSection);
  const openModal = useUI((st) => st.openModal);
  return (
    <Page title="Account" compact>
      <Card>
        <Row icon="account" label="Profile" desc="Name, photo, about and username" chevron size="tall" onClick={() => setSection("profile")} />
      </Card>
      <Card>
        <Row label="Phone number">
          <span className={s.value}>{prettyPhone(me.phone)}</span>
        </Row>
        <Row label="Username" chevron onClick={() => setSection("profile")}>
          <span className={s.value}>{me.username ? `@${me.username}` : "Not set"}</span>
        </Row>
      </Card>
      <Card>
        <Row label="Log out" desc="Your messages stay on the server. Log back in with your phone number." size="tall">
          <button
            className={`${s.pillBtn} ${s.dangerPill}`}
            onClick={() =>
              openModal({
                kind: "confirm",
                title: "Log out?",
                body: "You'll need your phone number and code to log back in.",
                confirmLabel: "Log out",
                danger: true,
                onConfirm: () => void logout(),
              })
            }
          >
            Log out
          </button>
        </Row>
      </Card>
    </Page>
  );
}

function DonatePage() {
  const me = useAuth((st) => st.me!);
  return (
    <Page title="Donate to Signal" compact>
      <div className={s.hero}>
        <Avatar name={me.display_name} color={me.avatar_color} url={me.avatar_url} size={72} />
        <h3 className={s.heroTitle}>Proudly nonprofit</h3>
        <p className={s.heroText}>
          Donate to support private messaging. Keep Signal independent and ad-free.{" "}
          <a href="https://signal.org/donate/" target="_blank" rel="noopener noreferrer">
            Read more
          </a>
        </p>
        <button className={`${s.pillBtn} ${s.primaryPill}`} onClick={() => window.open("https://signal.org/donate/", "_blank", "noopener")}>
          Donate
        </button>
      </div>
      <div className={s.divider} style={{ margin: "0 24px" }} />
      <button className={`${s.plainRow} ${s.donateRow}`} onClick={() => window.open("https://support.signal.org/", "_blank", "noopener")}>
        <Icon name="help" size={20} strokeWidth={1.5} />
        <span className={s.plainText}>Donor FAQs</span>
        <Icon name="external" size={20} strokeWidth={1.5} />
      </button>
      <p className={s.note} style={{ padding: "0 31px", margin: 0 }}>
        Badges and monthly donations can be managed on your mobile device.
      </p>
    </Page>
  );
}

function GeneralPage() {
  const me = useAuth((st) => st.me!);
  const logout = useAuth((st) => st.logout);
  const openModal = useUI((st) => st.openModal);
  return (
    <Page title="General">
      <Card>
        <Row label="Phone Number">
          <span className={s.value}>{prettyPhone(me.phone)}</span>
        </Row>
        <Row label="Device Name">
          <span className={s.value}>{deviceName()}</span>
        </Row>
      </Card>
      <Note>To change the name of this device, open Signal on your phone and navigate to Settings &gt; Linked devices</Note>

      <Section>System</Section>
      <Card>
        <PrefToggle k="openAtLogin" label="Open at computer login" />
      </Card>

      <Section>Permissions</Section>
      <Card>
        <PrefToggle k="micAccess" label="Allow access to the microphone" onEnable={() => requestMedia("audio")} />
        <PrefToggle k="cameraAccess" label="Allow access to the camera" onEnable={() => requestMedia("video")} />
      </Card>

      <Section>Updates</Section>
      <Card>
        <PrefToggle k="autoUpdate" label="Automatically download updates" />
      </Card>
      <Card>
        <Row
          label="Delete application data"
          desc="This will delete all data in the application, removing all messages and saved account information."
          size="tall"
        >
          <button
            className={`${s.pillBtn} ${s.dangerPill}`}
            onClick={() =>
              openModal({
                kind: "confirm",
                title: "Delete all data?",
                body: "This removes all local settings and signs you out of this device.",
                confirmLabel: "Delete data",
                danger: true,
                onConfirm: async () => {
                  await logout();
                  localStorage.clear();
                  window.location.reload();
                },
              })
            }
          >
            Delete data
          </button>
        </Row>
      </Card>
    </Page>
  );
}

function AppearancePage() {
  const { theme, chatColor, zoom, set } = usePrefs();
  const openModal = useUI((st) => st.openModal);
  const color = CHAT_COLORS.find((c) => c.id === chatColor) ?? CHAT_COLORS[0];
  return (
    <Page title="Appearance">
      <Card>
        <Row icon="globe" label="Language" chevron onClick={soon("Language", "Only English is available in this clone.")}>
          <span className={s.value}>System Language</span>
        </Row>
        <Row icon="theme" label="Theme" size="controlLg">
          <PillSelect
            label="Theme"
            value={theme}
            onChange={(v) => set({ theme: v })}
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </Row>
        <Row icon="palette" label="Chat color" chevron size="controlLg" onClick={() => openModal({ kind: "chatColor" })}>
          <span className={s.swatch} style={{ background: color.value }} title={color.name} />
        </Row>
        <Row icon="zoomIn" label="Zoom level" size="controlLg">
          <PillSelect
            label="Zoom level"
            value={zoom}
            onChange={(v) => set({ zoom: v })}
            options={ZOOM_LEVELS.map((z) => ({ value: z, label: `${Math.round(z * 100)}%` }))}
          />
        </Row>
      </Card>
    </Page>
  );
}

function ChatsPage() {
  const me = useAuth((st) => st.me!);
  const setMe = useAuth((st) => st.setMe);
  const skinTone = usePrefs((st) => st.skinTone);
  const lastImport = usePrefs((st) => st.lastContactImport);
  const set = usePrefs((st) => st.set);
  const toast = useUI((st) => st.toast);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  // Server-side setting: muted chats stay archived when new messages arrive.
  const setKeepArchived = async (v: boolean) => {
    setMe({ ...me, keep_muted_archived: v });
    try {
      setMe(await api.updateMe({ keep_muted_archived: v }));
    } catch (e) {
      setMe({ ...me, keep_muted_archived: !v });
      toast(e instanceof ApiError ? e.message : "Couldn't save that setting");
    }
  };

  const exportHistory = async () => {
    setExporting(true);
    try {
      const blob = await api.exportHistory();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `signal-chats-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("Chat history exported");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't export your chats");
    } finally {
      setExporting(false);
    }
  };

  // "Import contacts" re-syncs the contact list and conversation list from the server.
  const importContacts = async () => {
    setImporting(true);
    try {
      const [contacts] = await Promise.all([api.contacts(), useChat.getState().loadConversations()]);
      set({ lastContactImport: new Date().toISOString() });
      toast(`Imported ${contacts.length} contact${contacts.length === 1 ? "" : "s"}`);
    } catch {
      toast("Couldn't import contacts");
    } finally {
      setImporting(false);
    }
  };

  return (
    <Page title="Chats">
      <Card>
        <PrefToggle k="addressBookPhotos" label="Use address book photos" desc="Display contact photos from your address book if available." />
        <Row label="Keep muted chats archived" desc="Muted chats that are archived will remain archived when a new message arrives." size="tall">
          <Toggle label="Keep muted chats archived" checked={me.keep_muted_archived} onChange={(v) => void setKeepArchived(v)} />
        </Row>
      </Card>
      <Section>Text input</Section>
      <Card>
        <PrefToggle k="spellCheck" label="Spell check text entered in message composition box" />
        <PrefToggle k="formattingPopover" label="Show text formatting popover when text is selected" />
        <PrefToggle k="linkPreviews" label="Generate link previews" desc="Retrieve link previews directly from websites for messages you send." />
        <PrefToggle
          k="convertEmoticons"
          label="Convert typed emoticons to emoji"
          desc={
            <>
              For example, :-) will be converted to <span className={s.inlineEmoji}>🙂</span>
            </>
          }
        />
        <Row label="Emoji skin tone" size="tall">
          <span className={s.skinTones} role="radiogroup" aria-label="Emoji skin tone">
            {SKIN_TONES.map((_, i) => (
              <button
                key={i}
                role="radio"
                aria-checked={skinTone === i}
                aria-label={SKIN_TONE_NAMES[i]}
                data-tip={SKIN_TONE_NAMES[i]}
                className={`${s.skinTone} ${skinTone === i ? s.skinToneOn : ""}`}
                onClick={() => set({ skinTone: i })}
              >
                {withSkinTone("✋", i)}
              </button>
            ))}
          </span>
        </Row>
      </Card>
      <Section>Chat folders</Section>
      <Card>
        <Row
          label="Add a chat folder"
          desc="Organize your chats into folders and quickly switch between them on your chat list."
          size="tall"
          chevron
          onClick={soon("Chat folders", "Organizing chats into folders is coming soon.")}
        />
      </Card>
      <div className={s.cardGap} />
      <Card>
        <Row
          label="Export chat history"
          desc="Export a machine-readable JSON copy of all your chats. Disappearing messages will not be exported."
          size="tall"
        >
          <button className={s.pillBtn} onClick={() => void exportHistory()} disabled={exporting}>
            {exporting ? "Exporting…" : "Export"}
          </button>
        </Row>
      </Card>
      <div className={s.cardGap} />
      <Card>
        <Row
          label="Import contacts"
          desc={`Import all Signal groups and contacts from your mobile device.${
            lastImport ? ` Last import at ${new Date(lastImport).toLocaleDateString()} ${new Date(lastImport).toLocaleTimeString()}` : ""
          }`}
          size="tall"
        >
          <button className={s.pillBtn} onClick={() => void importContacts()} disabled={importing}>
            {importing ? "Importing…" : "Import now"}
          </button>
        </Row>
      </Card>
    </Page>
  );
}

const SKIN_TONE_NAMES = ["Default", "Light", "Medium-light", "Medium", "Medium-dark", "Dark"];

function useMediaDevices() {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices().then(setDevices).catch(() => {});
  }, []);
  const of = (kind: MediaDeviceKind, fallback: string) => {
    const list = devices.filter((d) => d.kind === kind);
    const opts = list.map((d, i) => ({ value: d.deviceId || `${kind}-${i}`, label: d.label || (i === 0 ? fallback : `${fallback} ${i + 1}`) }));
    return opts.length ? opts : [{ value: "default", label: fallback }];
  };
  return of;
}

function CallsPage() {
  const of = useMediaDevices();
  const [sel, setSel] = useState<Record<string, string>>({});
  const device = (key: string, label: string, kind: MediaDeviceKind, fallback: string) => {
    const options = of(kind, fallback);
    return (
      <Row label={label} size="control">
        <PillSelect label={label} value={sel[key] ?? options[0].value} options={options} onChange={(v) => setSel({ ...sel, [key]: v })} />
      </Row>
    );
  };
  return (
    <Page title="Calls">
      <Card>
        <PrefToggle k="incomingCalls" label="Enable incoming calls" />
        <PrefToggle k="callSounds" label="Play calling sounds" />
      </Card>
      <Section>Devices</Section>
      <Card>
        {device("video", "Video", "videoinput", "Default camera")}
        {device("mic", "Microphone", "audioinput", "Default microphone")}
        {device("spk", "Speakers", "audiooutput", "Default speakers")}
      </Card>
      <Section>Advanced</Section>
      <Card>
        <PrefToggle
          k="alwaysRelay"
          label="Always relay calls"
          desc="Relay all calls through the Signal server to avoid revealing your IP address to your contact. Enabling will reduce call quality."
        />
      </Card>
    </Page>
  );
}

function NotificationsPage() {
  const p = usePrefs();
  const openModal = useUI((st) => st.openModal);
  const toast = useUI((st) => st.toast);

  const enable = async (): Promise<boolean> => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      await Notification.requestPermission();
    }
    return true;
  };

  return (
    <Page title="Notifications">
      <Card>
        <PrefToggle k="notificationsEnabled" label="Enable notifications" onEnable={enable} />
        <Row label="Show" size="control">
          <PillSelect
            label="Notification content"
            value={p.notifyShow}
            onChange={(v) => p.set({ notifyShow: v })}
            options={[
              { value: "all", label: "Name, content, and actions" },
              { value: "name", label: "Name only" },
              { value: "none", label: "No name or content" },
            ]}
          />
        </Row>
        <Row label="While muted" desc="Choose notifications to show for muted chats." chevron size="tall" onClick={soon("While muted", "Muted chats never notify in this clone.")}>
          <span className={s.value}>Mentions, replies</span>
        </Row>
      </Card>
      <Card>
        <PrefToggle k="reactionNotifications" label="Reaction notifications" desc="Notify when someone reacts to your message" />
        <PrefToggle k="unreadReminders" label="Unread reminders" desc="Occasionally notify when there are unread messages in muted chats." />
      </Card>

      <Section>Sounds</Section>
      <Card>
        <PrefToggle k="notificationSound" label="Push notification sounds" />
        <PrefToggle k="inChatSounds" label="In-chat message sounds" desc="Hear a notification sound for sent and received messages while in the chat." />
      </Card>

      <Section>Unread badges</Section>
      <Card>
        <Row label="Badge count" desc="Select if the badge count displays the number of unread messages or the number of unread chats" size="tall">
          <PillSelect
            label="Badge count"
            value={p.badgeCount}
            onChange={(v) => p.set({ badgeCount: v })}
            options={[
              { value: "messages", label: "Unread messages" },
              { value: "chats", label: "Unread chats" },
            ]}
          />
        </Row>
        <PrefToggle k="includeMutedInBadge" label="Include muted chats in app badge" desc="Chat folder badges will always include muted chats" />
      </Card>
      <Card>
        <Row label="Notification profiles" desc="Add or edit notification profiles" chevron size="tall" onClick={soon("Notification profiles")} />
      </Card>
      <Card>
        <Row label="Reset notification settings to default, including custom settings for your chats.">
          <button
            className={`${s.pillBtn} ${s.dangerPill}`}
            onClick={() =>
              openModal({
                kind: "confirm",
                title: "Reset notification settings?",
                body: "All notification settings will return to their defaults.",
                confirmLabel: "Reset",
                danger: true,
                onConfirm: () => {
                  p.resetNotifications();
                  toast("Notification settings reset");
                },
              })
            }
          >
            Reset
          </button>
        </Row>
      </Card>
    </Page>
  );
}

function PrivacyPage() {
  const me = useAuth((st) => st.me!);
  const setMe = useAuth((st) => st.setMe);
  const { defaultTimer, storiesEnabled, set } = usePrefs();
  const toast = useUI((st) => st.toast);

  const update = async (patch: { read_receipts_enabled?: boolean; typing_indicators_enabled?: boolean }) => {
    try {
      setMe(await api.updateMe(patch));
    } catch {
      toast("Couldn't update privacy settings");
    }
  };

  return (
    <Page title="Privacy">
      <Card>
        <Row
          label="Phone Number"
          desc="Choose who can see your phone number and who can contact you on Signal with it."
          chevron
          size="tall"
          onClick={soon("Phone number privacy", "In this clone, people can find you only by your exact number or username.")}
        />
      </Card>
      <Card>
        <Row label="Blocked" desc="No users or groups" chevron size="tall" onClick={soon("Blocked")} />
      </Card>

      <Section>Messaging</Section>
      <Card>
        <Row label="Read receipts">
          <Toggle label="Read receipts" checked={me.read_receipts_enabled} onChange={(v) => void update({ read_receipts_enabled: v })} />
        </Row>
        <Row label="Typing indicators">
          <Toggle label="Typing indicators" checked={me.typing_indicators_enabled} onChange={(v) => void update({ typing_indicators_enabled: v })} />
        </Row>
      </Card>
      <Note>
        See and share when message are being read and typed. If disabled, you won&apos;t see read receipts or typing
        indicators from others.
      </Note>

      <Section>Disappearing messages</Section>
      <Card>
        <Row label="Default timer for new chats" desc="Set a default disappearing message timer for all new chats started by you." size="tall">
          <PillSelect
            label="Default timer"
            value={defaultTimer}
            onChange={(v) => set({ defaultTimer: v })}
            options={DISAPPEARING_OPTIONS.map((o) => ({ value: o.seconds, label: o.label }))}
          />
        </Row>
      </Card>

      <Section>Stories</Section>
      <Card>
        <Row
          label="Share & View Stories"
          desc={storiesEnabled ? "If you opt out of stories you will no longer be able to share or view stories." : "Stories are turned off."}
          size="tall"
        >
          <button
            className={`${s.pillBtn} ${storiesEnabled ? s.dangerPill : ""}`}
            onClick={() => set({ storiesEnabled: !storiesEnabled })}
          >
            {storiesEnabled ? "Turn off stories" : "Turn on stories"}
          </button>
        </Row>
      </Card>

      <Section>Sealed Sender</Section>
      <Card>
        <PrefToggle k="sealedSenderIcon" label="Show status icon" desc="Show an icon in message details when they were delivered using sealed sender." />
      </Card>

      <Section>Advanced</Section>
      <Card>
        <PrefToggle
          k="autoKeyVerification"
          label="Automatic key verification"
          desc={
            <>
              When enabled, Signal will attempt to automatically verify the encryption of 1:1 chats.{" "}
              <a href="https://support.signal.org/" target="_blank" rel="noopener noreferrer">
                Learn More
              </a>
            </>
          }
        />
      </Card>
    </Page>
  );
}

function DataUsagePage() {
  const { mediaQuality, set } = usePrefs();
  return (
    <Page title="Data usage">
      <Section>Media auto-download</Section>
      <Card>
        <PrefToggle k="autoPhotos" label="Photos" />
        <PrefToggle k="autoVideos" label="Videos" />
        <PrefToggle k="autoAudio" label="Audio" />
        <PrefToggle k="autoDocuments" label="Documents" />
      </Card>
      <Note>Voice messages and stickers are always auto-downloaded.</Note>
      <div style={{ height: 24 }} />
      <Card>
        <Row label="Sent media quality" desc="Sending high quality media will use more data." size="tall">
          <PillSelect
            label="Sent media quality"
            value={mediaQuality}
            onChange={(v) => set({ mediaQuality: v })}
            options={[
              { value: "standard", label: "Standard" },
              { value: "high", label: "High" },
            ]}
          />
        </Row>
      </Card>
    </Page>
  );
}

function BackupsPage() {
  return (
    <Page title="Backups" compact>
      <p className={s.lead}>Back up your message history so you never lose data when you get a new phone or reinstall Signal.</p>
      <div className={s.plainRow}>
        <Icon name="backup" size={20} strokeWidth={1.5} />
        <div className={s.plainText}>
          <div className={s.plainTitle}>Signal Secure Backups</div>
          <div className={s.plainDesc}>
            Automatic backups with Signal&apos;s secure, end-to-end encrypted storage service. Get started on your phone.{" "}
            <a className={s.inlineLink} href="https://support.signal.org/" target="_blank" rel="noopener noreferrer">
              Learn more
            </a>
            .
          </div>
        </div>
      </div>
      <div className={s.divider} style={{ margin: "16px 0 0" }} />
      <h3 className={s.subhead}>Other ways to back up</h3>
      <div className={s.plainRow}>
        <Icon name="laptop" size={20} strokeWidth={1.5} />
        <div className={s.plainText}>
          <div className={s.plainTitle}>Desktop backups</div>
          <div className={s.plainDesc} style={{ maxWidth: 400 }}>
            Create an end-to-end encrypted backup that you can restore on your phone.
          </div>
        </div>
        <button className={`${s.pillBtn} ${s.pillLg}`} onClick={soon("Desktop backups", "Backups aren't available in this clone yet. All messages are stored on the server.")}>
          Set up
        </button>
      </div>
    </Page>
  );
}

function ProfilePage() {
  const me = useAuth((st) => st.me!);
  const setMe = useAuth((st) => st.setMe);
  const toast = useUI((st) => st.toast);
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
    <Page title="Profile">
      <div className={s.profileTop}>
        <button className={s.avatarBtn} onClick={() => fileRef.current?.click()} aria-label="Change photo">
          <Avatar name={me.display_name} color={me.avatar_color} url={me.avatar_url} size={80} />
          <span className={s.avatarEdit}>
            <Icon name="camera" size={15} />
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
          <button className={s.pillBtn} onClick={() => void patch({ remove_avatar: true })}>
            Remove photo
          </button>
        ) : (
          <div className={s.swatches} role="radiogroup" aria-label="Avatar colour">
            {AVATAR_COLOR_KEYS.map((k) => (
              <button
                key={k}
                role="radio"
                aria-checked={k === me.avatar_color}
                aria-label={k}
                className={`${s.colorDot} ${k === me.avatar_color ? s.colorDotOn : ""}`}
                style={{ background: avatarColor(k).bg, borderColor: avatarColor(k).fg }}
                onClick={() => void patch({ avatar_color: k })}
              />
            ))}
          </div>
        )}
      </div>

      <form onSubmit={save}>
        <Card>
          <label className={s.inputRow}>
            <span className={s.inputLabel}>Name</span>
            <input className={s.inputBare} value={name} onChange={(e) => setName(e.target.value)} maxLength={64} required />
          </label>
          <label className={s.inputRow}>
            <span className={s.inputLabel}>About</span>
            <input className={s.inputBare} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={140} placeholder="Write a few words about yourself" />
          </label>
          <label className={s.inputRow}>
            <span className={s.inputLabel}>Username</span>
            <input className={s.inputBare} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={32} placeholder="e.g. alex.42" />
          </label>
        </Card>
        <Note>People can find you by username without seeing your phone number. Your profile is visible to people you message.</Note>
        {error && <div className={s.error}>{error}</div>}
        <div className={s.actions}>
          <button type="submit" className={`${s.pillBtn} ${s.primaryPill}`} disabled={!dirty || !name.trim()} style={{ opacity: !dirty || !name.trim() ? 0.5 : 1 }}>
            Save
          </button>
        </div>
      </form>
    </Page>
  );
}
