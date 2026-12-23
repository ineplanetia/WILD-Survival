import { MqttSignal, DEFAULT_BROKERS } from './mqtt';
import { ITEMS, type ItemId } from '../game/items';
import { Survival, type NetHooks } from '../game/Survival';
import type { Kind } from '../game/world';
import type { RemoteVisual } from '../game/WorldView';

export type AndroidLanBridge = {
  startHost(label: string): string;
  stopHost(): void;
  hostInfo(): string;
  sendClient(id: number, text: string): void;
  closeClient(id: number): void;
  scan(): string;
  join(ip: string, port: number): string;
  send(text: string): void;
  leave(): void;
};

declare global {
  interface Window { AndroidLan?: AndroidLanBridge; wildfallLanEvent?: (e: any) => void; }
}

export const hasNativeLan = () => typeof window !== 'undefined' && !!window.AndroidLan;

const STUN: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const codeId = (n = 6) => Math.random().toString(36).slice(2, 2 + n).toUpperCase();
const randCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

type Conn = { peerId: string; name: string; dc: RTCDataChannel; pc: RTCPeerConnection; x: number; z: number; yaw: number; held: ItemId | null; hp: number; moving: boolean };

const buildKindToItem: Record<string, ItemId> = { fire: 'campfire', wall: 'spikes', workbench: 'workbench', torch: 'torch' };

function toBase64Url(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 4096) binary += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64Url(text: string) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const bin = atob(b64);
  return new Uint8Array(Array.from(bin, ch => ch.charCodeAt(0)));
}

export async function packSignal(data: unknown): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(data));
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      void writer.write(raw);
      void writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return 'W1.' + toBase64Url(new Uint8Array(buf));
    } catch { /* Fall back to uncompressed base64 below. */ }
  }
  return 'W0.' + toBase64Url(raw);
}

export async function unpackSignal(text: string): Promise<any> {
  const clean = text.trim();
  if (!clean) throw new Error('Вставь код приглашения');
  if (clean.startsWith('{')) { try { return JSON.parse(clean); } catch { /* Continue. */ } }
  const found = clean.match(/W[01]\.[A-Za-z0-9_-]{12,}/g);
  const token = found ? found.sort((a, b) => b.length - a.length)[0] : '';
  if (!token) throw new Error('Код не найден. Скопируй весь длинный код целиком.');
  try {
    const bytes = fromBase64Url(token.slice(3));
    let textData: string;
    if (token.startsWith('W1.') && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      void writer.write(bytes);
      void writer.close();
      textData = await new Response(ds.readable).text();
    } else textData = new TextDecoder().decode(bytes);
    return JSON.parse(textData);
  } catch { throw new Error('Код повреждён. Попроси друга прислать его ещё раз.'); }
}

function waitIce(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>(resolve => {
    const done = () => { pc.removeEventListener('icegatheringstatechange', check); resolve(); };
    const check = () => { if (pc.iceGatheringState === 'complete') done(); };
    pc.addEventListener('icegatheringstatechange', check);
    window.setTimeout(done, 3200);
  });
}

export class MultiplayerSession {
  role: 'host' | 'guest' = 'host';
  active = false;
  roomOpen = false;
  connected = false;
  roomCode = '';
  name = 'Странник';
  statusText = '';
  errorText = '';
  selfId = 'P' + codeId(6);
  conns: Conn[] = [];
  hostDc: RTCDataChannel | null = null;
  hostConn?: RTCPeerConnection;
  game: Survival | null = null;
  others: RemoteVisual[] = [];
  private mqtt?: MqttSignal;
  private manualHost?: { pc: RTCPeerConnection; dc: RTCDataChannel };
  private manualInternet = false;
  private guestStarted = false;
  private snapT = 0;
  private posT = 0;
  private cleanups: (() => void)[] = [];
  private version = 0;
  listeners = new Set<() => void>();

  onHostWorld?: (game: Survival) => void;
  onJoinWorld?: (game: Survival) => void;
  onKicked?: (reason: string) => void;

  subscribe(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  emit() { this.listeners.forEach(fn => fn()); }

  private status(text: string) { this.statusText = text; this.emit(); }

  readonly hooks: NetHooks = {
    isGuest: false, // overwritten per world binding via getter below
    guestHitResource: (index, dmg, woodGained, stoneGained) => { this.sendHost({ t: 'hitR', i: index, d: Math.round(dmg), w: woodGained, st: stoneGained }); },
    guestHitMob: (id, dmg) => { this.sendHost({ t: 'hitM', id, d: Math.round(dmg) }); },
    guestPlace: (kind, x, z, yaw) => { this.sendHost({ t: 'place', k: kind, x, z, yaw }); },
    guestShoot: (kind, x, y, z, vx, vy, vz, damage) => { this.sendHost({ t: 'shoot', k: kind, x, y, z, vx, vy, vz, d: damage }); },
    guestSmelt: (count) => { this.sendHost({ t: 'smelt', n: count }); },
    guestDragonHorn: () => { this.sendHost({ t: 'horn' }); },
    rewardPeers: (items) => { for (const c of this.conns) this.sendConn(c, { t: 'reward', items }); },
    hostTargets: () => this.role === 'host' ? this.conns.map(c => ({ peerId: c.peerId, x: c.x, z: c.z })) : [],
    hurtPeer: (peerId, damage) => {
      const c = this.conns.find(item => item.peerId === peerId);
      if (c) this.sendConn(c, { t: 'dmg', d: Math.round(damage) });
    },
    givePeerItem: (peerId, item, count, dur) => {
      const c = this.conns.find(item => item.peerId === peerId);
      if (c) this.sendConn(c, { t: 'loot', item, count, dur });
    },
    giveDroppedItem: (item, count, dur, at) => {
      this.sendHost({ t: 'dropItem', item, count, dur, x: at?.x ?? this.game?.s.player.x ?? 0, z: at?.z ?? this.game?.s.player.z ?? 0 });
    },
    givePeerNotice: (peerId, text) => {
      const c = this.conns.find(item => item.peerId === peerId);
      if (c) this.sendConn(c, { t: 'note', text });
    },
    hostSpawnPoints: () => this.game ? [{ x: this.game.s.player.x, z: this.game.s.player.z }] : [],
  };

  private hooksFor(role: 'host' | 'guest'): NetHooks {
    const base = this.hooks;
    return { ...base, isGuest: role === 'guest' };
  }

  private adoptHost(g: Survival) {
    this.game = g;
    this.role = 'host';
    g.coop = true;
    g.net = this.hooksFor('host');
    this.active = true;
    this.connected = true;
    this.statusText = 'Общий мир открыт для друзей';
    this.onHostWorld?.(g);
    this.emit();
  }

  bindExistingHost(game: Survival) {
    this.closeSession(false);
    this.adoptHost(game);
  }

  // ---------------------------------------------------------------- Internet rooms via MQTT room code.
  async hostOnline(name: string, game?: Survival | null) {
    this.closeSession(false);
    const ver = ++this.version;
    this.name = name || 'Хозяин';
    const g = game || new Survival(null);
    this.adoptHost(g);
    this.status('Открываем общий мир в интернете...');
    const mqtt = new MqttSignal();
    this.mqtt = mqtt;
    this.roomCode = randCode();
    const roomTag = this.roomCode;
    mqtt.onMessage = (topic, text) => {
      if (topic !== `wf/${roomTag}/to/${this.selfId}`) return;
      try {
        const m = JSON.parse(text);
        if (m?.t === 'offer' && m.peerId && m.code) void this.answerOnlineOffer(m.peerId, m.name || 'Друг', m.code);
      } catch { /* Ignore foreign traffic. */ }
    };
    mqtt.onDrop = () => {
      if (ver === this.version && this.active && this.role === 'host') this.status('Сигнальный сервер оборвался. Уже подключённые друзья играют дальше.');
    };
    await mqtt.connect(s => this.status(s));
    if (ver !== this.version) { mqtt.close(); return; }
    await mqtt.subscribe(`wf/${roomTag}/to/${this.selfId}`);
    const beaconTopic = `wf/${roomTag}/beacon`;
    const beaconText = JSON.stringify({ host: this.selfId, name: this.name });
    mqtt.publish(beaconTopic, beaconText, false);
    const beaconTimer = window.setInterval(() => { mqtt.publish(beaconTopic, beaconText, false); }, 1100);
    this.cleanups.push(() => clearInterval(beaconTimer));
    this.roomOpen = true;
    this.status(`Комната ${this.roomCode} открыта! Друзья заходят прямо сейчас`);
    this.emit();
  }

  private async answerOnlineOffer(peerId: string, peerName: string, code: string) {
    if (this.conns.length >= 5 || this.role !== 'host') return;
    const existing = this.conns.find(c => c.peerId === peerId);
    if (existing) return;
    const pc = new RTCPeerConnection({ iceServers: STUN });
    const conn: Conn = { peerId, name: peerName, dc: undefined as unknown as RTCDataChannel, pc, x: 0, z: 7, yaw: 0, held: null, hp: 100, moving: false };
    pc.ondatachannel = ev => { this.attachHostChannel(conn, ev.channel); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.dropConn(conn);
    };
    try {
      const offer = await unpackSignal(code);
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIce(pc);
      const packed = await packSignal({ type: pc.localDescription!.type, sdp: pc.localDescription!.sdp });
      this.mqtt?.publish(`wf/${this.roomCode}/to/${peerId}`, JSON.stringify({ t: 'answer', to: peerId, code: packed }));
    } catch { pc.close(); }
  }

  async joinOnline(codeInput: string, name: string) {
    this.closeSession(false);
    const ver = ++this.version;
    this.role = 'guest';
    this.name = name || 'Друг';
    const clean = codeInput.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 3) throw new Error('Введи код комнаты из 4 знаков');
    this.roomCode = clean;

    let overallOk = false;
    for (const brokerUrl of DEFAULT_BROKERS) {
      if (ver !== this.version) return;
      const bus = new MqttSignal([brokerUrl]);
      this.mqtt = bus;
      let triedHere = false;
      const attemptOffer = async (hostPeer: string) => {
        if (triedHere || ver !== this.version) return;
        triedHere = true;
        this.status(`Комната ${clean} найдена! Открываем прямой канал с хозяином...`);
        const pc = new RTCPeerConnection({ iceServers: STUN });
        this.hostConn = pc;
        const dc = pc.createDataChannel('wildfall', { ordered: true });
        this.attachGuestChannel(dc);
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'failed') { this.status('Канал к этому игроку закрыт сетью. Попробуй приглашение кодом.'); this.emit(); }
        };
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await waitIce(pc);
          const packed = await packSignal({ type: pc.localDescription!.type, sdp: pc.localDescription!.sdp });
          bus.publish(`wf/${clean}/to/${hostPeer}`, JSON.stringify({ t: 'offer', peerId: this.selfId, name: this.name, code: packed }));
        } catch (e) { this.status('Ошибка подготовки связи: ' + (e as Error).message); this.emit(); }
      };
      bus.onMessage = (topic, text) => {
        try {
          if (topic === `wf/${clean}/beacon`) {
            const info = JSON.parse(text);
            if (info.host) void attemptOffer(String(info.host));
          } else if (topic === `wf/${clean}/to/${this.selfId}`) {
            const m = JSON.parse(text);
            if (m?.t === 'answer' && m.code && this.hostConn && !this.guestStarted) {
              void unpackSignal(m.code).then(d => {
                if (!this.guestStarted && this.hostConn?.signalingState === 'have-local-offer') return this.hostConn.setRemoteDescription({ type: 'answer', sdp: d.sdp });
              }).catch(() => {});
            }
          }
        } catch { /* Ignore unrelated packets. */ }
      };
      this.status(`Проверяем сеть (${brokerUrl.includes('emqx') ? 1 : 2}/2)...`);
      try {
        await bus.connect();
        if (ver !== this.version) { bus.close(); return; }
        await bus.subscribeMany([`wf/${clean}/beacon`, `wf/${clean}/to/${this.selfId}`]);
        this.status(`Ищем комнату ${clean}...`);
        // Live room beacon repeats every ~1.1s so both brokers work without retained storage.
        for (let t = 0; t < 38; t++) {
          if (triedHere || this.guestStarted || ver !== this.version) { overallOk = true; break; }
          await new Promise(r => window.setTimeout(r, 100));
        }
      } catch {
        overallOk = false;
      }
      if (overallOk || triedHere || this.guestStarted) {
        // Keep the bus alive until WebRTC takes over.
        this.roomOpen = true;
        this.emit();
        break;
      }
      bus.close();
      if (this.mqtt === bus) this.mqtt = undefined;
    }
    if (!overallOk && !this.guestStarted && ver === this.version) {
      this.errorText = 'Комната с таким кодом не найдена ни на одном сервере. Проверь код и что друг уже нажал «Создать комнату».';
      this.status(this.errorText);
      this.emit();
    }
    const timeout = window.setTimeout(() => {
      if (!this.guestStarted && ver === this.version) {
        this.errorText = 'Комната найдена, но прямой канал не поднялся за 20 секунд. Попробуй «Приглашение длинным кодом».';
        this.status(this.errorText);
        this.emit();
      }
    }, 20000);
    this.cleanups.push(() => clearTimeout(timeout));
  }

  // ------------------------------------------------------- Native Android Wi-Fi with zero internet.
  startLanHost(game?: Survival | null, label = 'Лагерь друзей') {
    if (!window.AndroidLan) throw new Error('Автопоиск Wi-Fi доступен в Android-приложении');
    this.closeSession(false);
    this.adoptHost(game || new Survival(null));
    this.labelLan = `${label} (${this.name})`;
    this.installLanListener();
    const result = JSON.parse(window.AndroidLan.startHost(this.labelLan));
    if (!result.ok) throw new Error(result.error || 'Не удалось открыть локальную сеть');
    this.lanPort = result.port;
    this.lanIps = result.ips || [];
    this.roomOpen = true;
    this.status(`Игра видна в Wi-Fi (${this.lanIps.join(', ')}). Друзья могут нажать «Найти игры»`);
    this.emit();
  }
  private labelLan = 'Лагерь друзей';
  lanPort = 0;
  lanIps: string[] = [];

  private installLanListener() {
    if (this.cleanups.some(c => (c as any).__lan)) return;
    const handler = (e: any) => {
      try {
        if (e?.type === 'hostData') this.onLanHostPacket(e.id as number, String(e.data || ''));
        else if (e?.type === 'guestData') this.onLanGuestPacket(String(e.data || ''));
      } catch { /* Ignore malformed packets. */ }
    };
    window.wildfallLanEvent = handler;
    const clean = () => { window.wildfallLanEvent = undefined; };
    (clean as any).__lan = true;
    this.cleanups.push(clean);
  }

  scanLan(): { ip: string; port: number; label: string }[] {
    if (!window.AndroidLan) return [];
    try { return JSON.parse(window.AndroidLan.scan()); } catch { return []; }
  }

  // Guest joins over Java TCP only to exchange WebRTC offers/answers. Game runs over WebRTC.
  async joinLan(ip: string, port: number) {
    if (!window.AndroidLan) throw new Error('Присоединение по Wi-Fi через приложение доступно в APK');
    this.closeSession(false);
    const ver = ++this.version;
    this.role = 'guest';
    this.installLanListener();
    const res = JSON.parse(window.AndroidLan.join(ip, port));
    if (!res.ok) throw new Error(res.error || 'Ошибка соединения по Wi-Fi');
    this.status('Вижу телефон хозяина, открываем общий мир...');
    const ice: RTCIceServer[] = this.manualInternet ? STUN : [];
    const pc = new RTCPeerConnection({ iceServers: ice });
    this.hostConn = pc;
    const dc = pc.createDataChannel('wildfall', { ordered: true });
    this.attachGuestChannel(dc);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') { this.status('Связь не установилась: вы в одной сети Wi-Fi?'); this.emit(); }
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIce(pc);
    const code = await packSignal({ type: pc.localDescription!.type, sdp: pc.localDescription!.sdp });
    if (ver !== this.version) { pc.close(); return; }
    window.AndroidLan.send(JSON.stringify({ kind: 'offer', peerId: this.selfId, name: this.name, code }));
  }

  private onLanHostPacket(clientId: number, raw: string) {
    if (this.role !== 'host') return;
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    if (m?.kind === 'offer' && m.code && m.peerId) {
      void (async () => {
        const pc = new RTCPeerConnection({ iceServers: (this.manualInternet ? STUN : []) as RTCIceServer[] });
        const conn: Conn = { peerId: m.peerId, name: m.name || 'Друг', dc: undefined as unknown as RTCDataChannel, pc, x: 0, z: 7, yaw: 0, held: null, hp: 100, moving: false };
        pc.ondatachannel = ev => { this.attachHostChannel(conn, ev.channel); };
        pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.dropConn(conn); };
        try {
          const offer = await unpackSignal(m.code);
          await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
          const ans = await pc.createAnswer(); await pc.setLocalDescription(ans); await waitIce(pc);
          const code = await packSignal({ type: pc.localDescription!.type, sdp: pc.localDescription!.sdp });
          window.AndroidLan?.sendClient(clientId, JSON.stringify({ kind: 'answer', code }));
        } catch { pc.close(); }
      })();
    }
  }

  private onLanGuestPacket(raw: string) {
    try {
      const m = JSON.parse(raw);
      if (m?.kind === 'answer' && m.code && this.hostConn && this.hostConn.signalingState === 'have-local-offer' && !this.guestStarted) {
        void unpackSignal(m.code).then(d => {
          if (this.hostConn?.signalingState === 'have-local-offer') return this.hostConn.setRemoteDescription({ type: 'answer', sdp: d.sdp });
        }).catch(() => {});
      }
    } catch { /* Ignore. */ }
  }

  // -------------------------------------------------- Universal manual codes (Wi-Fi or Internet, any device).
  // Host creates an invite code; friend pastes it and gets an answer code; host pastes it back.
  async manualCreateInvite(internet: boolean, game?: Survival | null): Promise<string> {
    const h = game || this.game || undefined;
    if (this.role === 'guest' || !this.active) this.adoptHost(h || new Survival(null));
    else if (h) this.adoptHost(h);
    this.manualInternet = internet;
    this.manualHost = undefined;
    const pc = new RTCPeerConnection({ iceServers: internet ? STUN : [] });
    const dc = pc.createDataChannel('wildfall', { ordered: true });
    const conn: Conn = { peerId: 'M' + codeId(5), name: 'Друг', dc, pc, x: 0, z: 7, yaw: 0, held: null, hp: 100, moving: false };
    this.manualHost = { pc, dc };
    this.attachHostChannel(conn, dc);
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') { pc.close(); } };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIce(pc);
    return packSignal({ type: pc.localDescription!.type, sdp: pc.localDescription!.sdp });
  }

  async manualAcceptAnswer(answerCode: string): Promise<boolean> {
    const m = this.manualHost;
    if (!m) throw new Error('Сначала нажми «Пригласить кодом», чтобы создать приглашение');
    const d = await unpackSignal(answerCode);
    if (d.type !== 'answer' && !String(d.sdp || '').includes('m=application')) throw new Error('Это не код ответа, а код приглашения');
    await m.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
    return true;
  }

  async manualMakeAnswer(inviteCode: string, internet: boolean): Promise<string> {
    // Guest stays in modal until host pastes answer and world arrives over DataChannel.
    this.closeSession(false);
    this.role = 'guest';
    this.manualInternet = internet;
    const pc = new RTCPeerConnection({ iceServers: internet ? STUN : [] });
    this.hostConn = pc;
    pc.ondatachannel = ev => this.attachGuestChannel(ev.channel);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') { this.errorText = 'Прямая связь не поднялась: проверьте сеть.'; this.emit(); }
    };
    const d = await unpackSignal(inviteCode);
    if (!d.sdp) throw new Error('Это не приглашение');
    await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitIce(pc);
    return packSignal({ type: pc.localDescription!.type, sdp: pc.localDescription!.sdp });
  }

  // ------------------------------------------------------------------ DataChannel + world sync.
  private attachHostChannel(conn: Conn, dc: RTCDataChannel) {
    conn.dc = dc;
    dc.onopen = () => {
      if (!this.conns.includes(conn)) this.conns.push(conn);
      this.connected = true;
      if (this.game) {
        const p = this.game.s.player;
        let spawn = { x: p.x + 3.5, z: p.z + 2.5 };
        for (let k = 0; k < 12; k++) {
          const a = this.game.s.player.yaw + k * Math.PI / 6;
          const sx = p.x + Math.sin(a) * 4.2, sz = p.z - Math.cos(a) * 4.2;
          if (this.game.map.height(sx, sz) >= 0.5) { spawn = { x: Math.round(sx * 10) / 10, z: Math.round(sz * 10) / 10 }; break; }
        }
        const spawnYaw = Math.atan2(p.x - spawn.x, -(p.z - spawn.z));
        this.sendConn(conn, { t: 'welcome', seed: this.game.s.seed, hostName: this.name, spawn, spawnYaw, snap: this.game.packShared() });
      }
      this.status(`Играют вместе (${this.conns.length + 1} чел.)`);
      this.emit();
    };
    dc.onmessage = e => { if (typeof e.data === 'string') this.onHostMessage(conn, e.data); };
    dc.onclose = () => this.dropConn(conn);
  }

  private dropConn(conn: Conn) {
    const i = this.conns.indexOf(conn);
    if (i >= 0) this.conns.splice(i, 1);
    this.others = this.others.filter(r => r.id !== conn.peerId);
    this.emit();
  }

  private attachGuestChannel(dc: RTCDataChannel) {
    this.hostDc = dc;
    dc.onopen = () => { this.posT = 99; this.status('Канал открыт, загружаем мир друга...'); this.emit(); };
    dc.onmessage = e => { if (typeof e.data === 'string') this.onGuestMessage(e.data); };
    dc.onclose = () => {
      if (this.active && this.role === 'guest') {
        this.onKicked?.('Связь с хостом потеряна. Мир друга закрыт.');
      }
    };
  }

  private sendConn(c: Conn, msg: any) { if (c.dc?.readyState === 'open') try { c.dc.send(JSON.stringify(msg)); } catch { /* Closing. */ } }
  private sendHost(msg: any) { if (this.hostDc?.readyState === 'open') try { this.hostDc.send(JSON.stringify(msg)); } catch { /* Closing. */ } }
  private sendAll(msg: any) { for (const c of this.conns) this.sendConn(c, msg); }

  private onHostMessage(c: Conn, raw: string) {
    const g = this.game;
    if (!g) return;
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    switch (m.t) {
      case 'p':
        if (typeof m.id === 'string' && m.id.length <= 14) c.peerId = m.id;
        if (typeof m.x === 'number' && typeof m.z === 'number' && Math.abs(m.x) < 60 && Math.abs(m.z) < 60) {
          c.x = m.x; c.z = m.z; c.yaw = m.yaw || 0; c.hp = Math.max(0, Math.min(100, m.hp ?? 100)); c.held = m.held || null; c.moving = !!m.moving;
          if (m.name && typeof m.name === 'string') c.name = m.name.slice(0, 16);
        }
        break;
      case 'hitR':
        if (Number.isInteger(m.i) && m.i >= 0 && m.i < g.s.resources.length) g.hitResourceIndex(m.i, Math.min(10, Math.max(0, Number(m.d) || 1)), false, Math.max(0, Number(m.w) || 0), Math.max(0, Number(m.st) || 0));
        break;
      case 'hitM': {
        const mob = g.s.mobs.find(item => item.id === m.id);
        if (mob) g.damageMob(mob, Math.min(80, Math.max(1, Number(m.d) || 5)));
        break;
      }
      case 'place': {
        const kind = m.k as Kind;
        const validKind = kind === 'fire' || kind === 'wall' || kind === 'workbench' || kind === 'torch';
        if (validKind && typeof m.x === 'number' && typeof m.z === 'number' && g.canPlaceAt(kind, m.x, m.z, { x: c.x, z: c.z })) {
          g.placeObject(kind, m.x, m.z, Number(m.yaw) || 0);
          g.s.score += 10;
        } else {
          this.sendConn(c, { t: 'refund', item: buildKindToItem[kind] || 'wood' });
        }
        break;
      }
      case 'dropItem':
        if (ITEMS[m.item as ItemId] && m.count > 0) g.spawnDrop(m.x, m.z, m.item as ItemId, Math.min(50, m.count), m.dur);
        break;
      case 'shoot': {
        const kinds = ['arrow', 'bolt', 'fire', 'ice'];
        if (kinds.includes(m.k) && Number.isFinite(m.x) && Number.isFinite(m.y) && Number.isFinite(m.z)) {
          const clampV = (v: number) => Math.max(-60, Math.min(60, Number(v) || 0));
          g.spawnShot(m.k, m.x, m.y, m.z, clampV(m.vx), clampV(m.vy), clampV(m.vz), Math.min(80, Math.max(1, Number(m.d) || 10)), true, c.peerId);
        }
        break;
      }
      case 'smelt': g.s.statsSmelted += Math.min(20, Math.max(1, Math.round(Number(m.n) || 1))); break;
      case 'horn':
        if (g.summonDragon()) this.sendAll({ t: 'note', text: (this.name || 'Игрок') + ': прозвучал Рог Дракона! Дракон прилетел!' });
        else this.sendConn(c, { t: 'note', text: 'Дракон уже летает над островом!' });
        break;
      case 'bye': this.dropConn(c); break;
    }
  }

  private onGuestMessage(raw: string) {
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'welcome') {
      if (this.guestStarted) return;
      this.guestStarted = true;
      const g = Survival.fromShared(Number(m.seed) || 12345, m.snap);
      g.s.player.x = Number(m.spawn?.x ?? 2) || 2;
      g.s.player.z = Number(m.spawn?.z ?? 9) || 9;
      if (typeof m.spawnYaw === 'number') g.s.player.yaw = m.spawnYaw;
      g.coop = true;
      g.net = this.hooksFor('guest');
      this.game = g;
      this.active = true;
      this.connected = true;
      this.status('Вы в общем мире!');
      this.emit();
      this.onJoinWorld?.(g);
      if (this.mqtt) { const mq = this.mqtt; this.mqtt = undefined; window.setTimeout(() => mq.close(), 1500); }
      return;
    }
    const g = this.game;
    if (!g) return;
    switch (m.t) {
      case 'world':
        if (m.snap) g.applyShared(m.snap);
        break;
      case 'plist':
        if (Array.isArray(m.list)) {
          this.others = m.list.filter((p: any) => p.id && p.id !== this.selfId).map((p: any) => ({
            id: String(p.id), name: String(p.name || 'Друг').slice(0, 14), x: Number(p.x) || 0, z: Number(p.z) || 0,
            yaw: Number(p.yaw) || 0, held: p.held || null, hp: Number(p.hp) || 0, moving: !!p.moving,
          }));
        }
        break;
      case 'dmg': g.damageFromNetwork(Number(m.d) || 0, 'Тебя разорвали враги'); break;
      case 'loot':
        if (ITEMS[m.item as ItemId]) { g.giveItem(m.item as ItemId, Number(m.count) || 1, m.dur); g.message(`Найдено: ${ITEMS[m.item as ItemId].name} +${m.count}`, 1.5); }
        break;
      case 'refund':
        if (ITEMS[m.item as ItemId]) { g.giveItem(m.item as ItemId, 1); g.message('Место занято: предмет вернули в рюкзак'); }
        break;
      case 'note': if (m.text) g.message(String(m.text), 2); break;
      case 'reward':
        if (Array.isArray(m.items)) for (const pair of m.items) if (ITEMS[pair?.[0] as ItemId]) { g.giveItem(pair[0] as ItemId, Number(pair[1]) || 1); }
        break;
    }
  }

  // Called each frame from Play.tsx while playing.
  update(dt: number, game: Survival) {
    if (!this.active) return;
    this.game = game;
    this.posT += dt;
    if (this.posT >= 0.09) {
      this.posT = 0;
      const p = game.s.player;
      const msg = { t: 'p', id: this.selfId, name: this.name, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, yaw: Math.round(p.yaw * 100) / 100,
        held: game.held?.id || null, hp: Math.round(game.s.hp), moving: game.speed > 0.5 };
      if (this.role === 'host') {
        const list = [
          { id: this.selfId, name: this.name, x: p.x, z: p.z, yaw: p.yaw, held: game.held?.id || null, hp: Math.round(game.s.hp), moving: game.speed > 0.5 },
          ...this.conns.map(c => ({ id: c.peerId, name: c.name, x: c.x, z: c.z, yaw: c.yaw, held: c.held, hp: c.hp, moving: c.moving })),
        ];
        this.sendAll({ t: 'plist', list });
      } else this.sendHost(msg);
    }
    if (this.role === 'host') {
      this.snapT += dt;
      if (this.snapT >= 0.14) { this.snapT = 0; this.sendAll({ t: 'world', snap: game.packShared() }); }
    }
  }

  listFriends(): RemoteVisual[] {
    if (!this.active) return [];
    if (this.role === 'guest') return this.others.filter(o => o.id !== this.selfId);
    return this.conns.map(c => ({ id: c.peerId, name: c.name, x: c.x, z: c.z, yaw: c.yaw, held: c.held, hp: c.hp, moving: c.moving }));
  }

  peopleForHud() {
    if (!this.active) return [];
    return this.role === 'host'
      ? this.conns.map(c => ({ id: c.peerId, name: c.name, hp: c.hp }))
      : this.others.map(o => ({ id: o.id, name: o.name, hp: o.hp }));
  }

  remotePlayerCount() { return this.role === 'host' ? this.conns.length : this.hostDc?.readyState === 'open' ? 1 : 0; }

  leaveWorld(game?: Survival | null) {
    this.sendHost({ t: 'bye' });
    if (game) { game.net = null; game.coop = false; }
    this.closeSession(true);
  }

  closeSession(leaveAndroid = true) {
    this.version++;
    for (const fn of this.cleanups.splice(0)) fn();
    this.mqtt?.close(); this.mqtt = undefined;
    for (const c of this.conns.splice(0)) { try { c.pc.close(); } catch { /* ignore */ } }
    this.others = [];
    if (this.manualHost) { try { this.manualHost.pc.close(); } catch { /* ignore */ } this.manualHost = undefined; }
    if (this.hostDc) { try { this.hostDc.close(); } catch { /* ignore */ } this.hostDc = null; }
    if (this.hostConn) { try { this.hostConn.close(); } catch { /* ignore */ } this.hostConn = undefined; }
    if (window.AndroidLan && leaveAndroid) {
      try { window.AndroidLan.stopHost(); window.AndroidLan.leave(); } catch { /* Not an APK bridge. */ }
    }
    this.active = false; this.roomOpen = false; this.connected = false; this.guestStarted = false;
    this.errorText = ''; this.statusText = '';
    this.emit();
  }
}

