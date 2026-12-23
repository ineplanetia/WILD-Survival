// Minimal MQTT 3.1.1 client over secure WebSockets for multiplayer room signaling.
// Game data itself goes directly between players over WebRTC, not through the broker.

export type SocketLike = {
  binaryType: string;
  readyState: number;
  send(data: Uint8Array): void;
  close(): void;
  onopen: (() => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
};

export type SocketCtor = new (url: string, protocols?: string | string[]) => SocketLike;

export const DEFAULT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

function varLen(n: number) {
  const out: number[] = [];
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0);
  return out;
}
function utf8(text: string) { return Array.from(new TextEncoder().encode(text)); }

export class MqttSignal {
  private ws?: SocketLike;
  private buf: number[] = [];
  private packetId = 1;
  private subs = new Set<string>();
  private waiters = new Map<number, () => void>();
  private keepalive?: ReturnType<typeof setInterval>;
  private closed = false;
  private connack?: (ok: boolean) => void;
  onMessage: (topic: string, text: string) => void = () => {};
  onDrop: () => void = () => {};

  constructor(private brokers: string[] = DEFAULT_BROKERS, private WS?: SocketCtor) {}

  async connect(onState?: (s: string) => void): Promise<void> {
    let lastError = '';
    for (const url of this.brokers) {
      if (this.closed) throw new Error('Закрыто');
      onState?.('Связываемся с сервером комнат...');
      try { await this.openSocket(url); onState?.('Сервер комнат найден'); return; }
      catch (err) { lastError = (err as Error).message || ''; this.closeSocketOnly(); }
    }
    throw new Error('Не удалось подключиться к серверу комнат. Проверь интернет или используй приглашение кодом. ' + lastError.slice(0, 45));
  }

  private openSocket(url: string) {
    return new Promise<void>((resolve, reject) => {
      const WSClass = this.WS || (WebSocket as unknown as SocketCtor);
      let ws: SocketLike;
      try { ws = new WSClass(url, ['mqtt']); }
      catch (e) { reject(e as Error); return; }
      ws.binaryType = 'arraybuffer';
      this.ws = ws;
      this.buf = [];
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; try { ws.close(); } catch { /* ignore */ } reject(new Error('таймаут')); }
      }, 6500);
      ws.onmessage = ev => {
        const raw = ev.data;
        if (raw instanceof Uint8Array) this.feed(raw);
        else if (raw instanceof ArrayBuffer) this.feed(new Uint8Array(raw));
        else if (ArrayBuffer.isView(raw as ArrayBufferView)) {
          const v = raw as ArrayBufferView;
          this.feed(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
        }
      };
      ws.onopen = () => {
        const id = 'wf_' + Math.random().toString(36).slice(2, 12);
        const client = utf8(id);
        const rest = [0, 4, 77, 81, 84, 84, 4, 2, 0, 45, 0, client.length, ...client];
        this.sendRaw(16, rest);
      };
      ws.onerror = () => {
        if (!settled) { settled = true; clearTimeout(timer); reject(new Error('ошибка WebSocket')); }
      };
      ws.onclose = () => {
        if (!settled) { settled = true; clearTimeout(timer); reject(new Error('сервер закрыл связь')); }
        else if (!this.closed) this.onDrop();
      };
      this.connack = ok => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        if (ok) {
          this.keepalive = setInterval(() => { if (this.ws?.readyState === 1) this.sendRaw(192, []); }, 22000);
          resolve();
        } else reject(new Error('брокер отклонил подключение'));
      };
    });
  }

  subscribe(topic: string) {
    this.subs.add(topic);
    return new Promise<void>(resolve => {
      const id = (this.packetId++ % 60000) + 1;
      const t = utf8(topic);
      const done = () => { clearTimeout(timer); this.waiters.delete(id); resolve(); };
      this.waiters.set(id, done);
      const timer = setTimeout(done, 2500);
      this.sendRaw(130, [id >> 8, id & 255, t.length >> 8, t.length & 255, ...t, 0]);
    });
  }

  async subscribeMany(topics: string[]) {
    for (const t of topics) await this.subscribe(t);
  }

  publish(topic: string, text: string, retain = false) {
    if (this.ws?.readyState !== 1) return;
    const t = utf8(topic), body = utf8(text);
    this.sendRaw(retain ? 49 : 48, [t.length >> 8, t.length & 255, ...t, ...body]);
  }

  private sendRaw(header: number, body: number[]) {
    if (this.ws?.readyState !== 1) return;
    const packet = new Uint8Array([header, ...varLen(body.length), ...body]);
    this.ws.send(packet);
  }

  private feed(chunk: Uint8Array) {
    for (let i = 0; i < chunk.length; i++) this.buf.push(chunk[i]);
    while (this.buf.length >= 2) {
      let pos = 1, mult = 1, len = 0, digit = 0;
      do {
        if (pos >= this.buf.length) return;
        digit = this.buf[pos++];
        len += (digit & 127) * mult;
        mult *= 128;
        if (pos > 5) return;
      } while (digit & 128);
      const end = pos + len;
      if (this.buf.length < end) return;
      const header = this.buf[0];
      const body = this.buf.slice(pos, end);
      this.buf.splice(0, end);
      this.handlePacket(header, body);
    }
  }

  private handlePacket(header: number, b: number[]) {
    const kind = header >> 4;
    if (kind === 2) {
      this.connack?.(b.length >= 2 && b[1] === 0);
    } else if (kind === 9 && b.length >= 2) {
      const id = (b[0] << 8) | b[1];
      this.waiters.get(id)?.();
    } else if (kind === 3 && b.length >= 2) {
      const tlen = (b[0] << 8) | b[1];
      if (tlen <= 0 || b.length < 2 + tlen) return;
      const topic = new TextDecoder().decode(new Uint8Array(b.slice(2, 2 + tlen)));
      let start = 2 + tlen;
      const qos = (header >> 1) & 3;
      if (qos === 1 && b.length >= start + 2) start += 2;
      const text = new TextDecoder().decode(new Uint8Array(b.slice(start)));
      this.onMessage(topic, text);
    }
  }

  close() { this.closed = true; this.closeSocketOnly(); }
  private closeSocketOnly() {
    if (this.keepalive) clearInterval(this.keepalive);
    if (this.ws) {
      const old = this.ws;
      this.ws = undefined;
      old.onclose = null; old.onerror = null;
      try { if (old.readyState === 1) old.send(new Uint8Array([224, 0])); old.close(); } catch { /* Already closed. */ }
    }
  }
}
