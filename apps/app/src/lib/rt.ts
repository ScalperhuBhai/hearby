import { wsUrl } from './config';

export type RtMessage = { type: string; [k: string]: unknown };
type Handler = (m: RtMessage) => void;

/** Auto-reconnecting /rt client with a 20 s keepalive PING. */
export class RtClient {
  private ws: WebSocket | null = null;
  private handlers = new Set<Handler>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(private token: string) {}

  connect(): void {
    this.closed = false;
    try {
      const ws = new WebSocket(wsUrl(this.token));
      this.ws = ws;
      ws.onmessage = (ev) => {
        try {
          const m = JSON.parse(String(ev.data)) as RtMessage;
          this.handlers.forEach((h) => h(m));
        } catch { /* ignore */ }
      };
      ws.onopen = () => {
        if (this.timer) clearInterval(this.timer);
        this.timer = setInterval(() => this.send({ type: 'PING' }), 20000);
      };
      ws.onclose = () => {
        if (this.timer) clearInterval(this.timer);
        if (!this.closed) this.retry = setTimeout(() => this.connect(), 3000);
      };
      ws.onerror = () => { /* onclose handles retry */ };
    } catch {
      if (!this.closed) this.retry = setTimeout(() => this.connect(), 3000);
    }
  }

  send(m: RtMessage): boolean {
    if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; }
    return false;
  }

  on(h: Handler): () => void { this.handlers.add(h); return () => { this.handlers.delete(h); }; }

  close(): void {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    if (this.retry) clearTimeout(this.retry);
    this.ws?.close();
  }
}
