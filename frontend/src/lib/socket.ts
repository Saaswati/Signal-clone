/**
 * Auto-reconnecting WebSocket client.
 * - Exponential backoff (1s → 15s) on disconnect.
 * - Heartbeat ping every 25s so idle proxies don't drop the connection.
 * - `onOpen` fires on every (re)connect so the app can resync state it may
 *   have missed while offline.
 */
import { WS_URL } from "./api";
import type { ServerEvent } from "./types";

type ClientEvent =
  | { type: "typing"; conversation_id: number; is_typing: boolean }
  | { type: "delivered"; message_ids: number[] }
  | { type: "ping" };

interface Handlers {
  onEvent: (e: ServerEvent) => void;
  onOpen: () => void;
  onStatusChange: (connected: boolean) => void;
  /** The handshake failed before opening. Browsers hide the reason (a
   * rejected token looks the same as a network error), so the app checks
   * its session over HTTP and signs out if the token is no longer valid. */
  onHandshakeFailed?: () => void;
}

export class RealtimeSocket {
  private ws: WebSocket | null = null;
  private retry = 0;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closedByUs = false;

  constructor(private token: string, private handlers: Handlers) {}

  connect() {
    this.closedByUs = false;
    const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(this.token)}`);
    this.ws = ws;

    let opened = false;
    ws.onopen = () => {
      opened = true;
      this.retry = 0;
      this.handlers.onStatusChange(true);
      this.handlers.onOpen();
      this.heartbeat = setInterval(() => this.send({ type: "ping" }), 25_000);
    };
    ws.onmessage = (msg) => {
      try {
        this.handlers.onEvent(JSON.parse(msg.data) as ServerEvent);
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onclose = () => {
      this.cleanup();
      this.handlers.onStatusChange(false);
      if (!opened && !this.closedByUs) this.handlers.onHandshakeFailed?.();
      if (!this.closedByUs) {
        const delay = Math.min(15_000, 1000 * 2 ** this.retry++);
        this.reconnectTimer = setTimeout(() => this.connect(), delay);
      }
    };
  }

  send(event: ClientEvent) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(event));
  }

  close() {
    this.closedByUs = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.cleanup();
  }

  private cleanup() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }
}

/** Module-level handle so components can emit typing/acks without prop drilling. */
let current: RealtimeSocket | null = null;
export const socketRef = {
  set: (s: RealtimeSocket | null) => (current = s),
  send: (e: ClientEvent) => current?.send(e),
};
