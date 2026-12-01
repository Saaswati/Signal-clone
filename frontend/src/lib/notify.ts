/** Incoming-message alerts: in-app toast, desktop notification, sound —
 * all governed by Settings → Notifications. */
import { usePrefs } from "@/store/prefs";
import { useUI } from "@/store/ui";

let audioCtx: AudioContext | null = null;

/** A short two-note chime synthesised with WebAudio (no asset needed). */
export function chime(soft = false) {
  try {
    audioCtx ??= new AudioContext();
    const ctx = audioCtx;
    (soft ? [660] : [880, 1320]).forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(soft ? 0.04 : 0.08, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  } catch {
    /* audio blocked until user gesture — fine */
  }
}

/** "In-chat message sounds": quiet tick for messages in the open chat. */
export function inChatSound() {
  if (usePrefs.getState().inChatSounds) chime(true);
}

export function notifyIncoming(opts: { sender: string; title: string; body: string; onOpen: () => void }) {
  const prefs = usePrefs.getState();
  if (!prefs.notificationsEnabled) return;

  // Settings → Notifications → Show
  const title = prefs.notifyShow === "none" ? "Signal" : opts.title;
  const body = prefs.notifyShow === "all" ? opts.body : prefs.notifyShow === "name" ? "New message" : "New message";

  if (prefs.notificationSound) chime();

  const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
  if (hidden && "Notification" in window && Notification.permission === "granted") {
    const n = new Notification(title, { body, silent: true });
    n.onclick = () => {
      window.focus();
      opts.onOpen();
      n.close();
    };
    return;
  }
  useUI.getState().toast(prefs.notifyShow === "none" ? "New message" : `${title}: ${body}`, opts.onOpen);
}
