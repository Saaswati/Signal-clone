/** Incoming-message alerts: in-app toast, desktop notification, sound. */
import { usePrefs } from "@/store/prefs";
import { useUI } from "@/store/ui";

let audioCtx: AudioContext | null = null;

/** A short two-note chime synthesised with WebAudio (no asset needed). */
function chime() {
  try {
    audioCtx ??= new AudioContext();
    const ctx = audioCtx;
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  } catch {
    /* audio blocked until user gesture — fine */
  }
}

export function notifyIncoming(opts: { title: string; body: string; onOpen: () => void }) {
  const prefs = usePrefs.getState();
  const body = prefs.showMessageContent ? opts.body : "New message";

  if (prefs.notificationSound) chime();

  const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
  if (hidden && prefs.desktopNotifications && "Notification" in window && Notification.permission === "granted") {
    const n = new Notification(opts.title, { body, silent: true });
    n.onclick = () => {
      window.focus();
      opts.onOpen();
      n.close();
    };
    return;
  }
  if (prefs.showToasts) useUI.getState().toast(`${opts.title}: ${body}`, opts.onOpen);
}
