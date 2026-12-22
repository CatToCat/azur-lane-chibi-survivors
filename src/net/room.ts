/**
 * Online co-op rooms over WebRTC (PeerJS). No game server is needed: the
 * public PeerJS broker only brokers the handshake, then peers talk directly.
 *
 * Topology is a star — the host simulates the run and streams snapshots;
 * clients send inputs and choices. Two data channels per client:
 *   ctl  : reliable JSON (lobby, card picks, chat, lifecycle)
 *   snap : unreliable raw (binary snapshots host→client, inputs client→host)
 */

import Peer, { type DataConnection } from 'peerjs';
import type { DifficultyParams, DifficultyPreset } from '../game/difficulty';
import type { StageId } from '../game/stages';
import { MAX_PLAYERS, type PlayerInput, type RunConfig, type TechSnapshot } from '../sim/types';

const PREFIX = 'azlcs-v1-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface LobbyMember {
  slot: number;
  peerId: string;
  name: string;
  shipId: string;
  ready: boolean;
  tech: TechSnapshot;
  ping: number;
}

export interface LobbyState {
  code: string;
  members: LobbyMember[];
  stageId: StageId;
  preset: DifficultyPreset;
  difficulty: DifficultyParams;
}

export interface ChatLine {
  from: string;
  text: string;
  at: number;
}

/** Messages on the reliable channel. */
export type CtlMsg =
  | { t: 'hello'; name: string; shipId: string; tech: TechSnapshot }
  | { t: 'welcome'; slot: number }
  | { t: 'reject'; reason: 'full' | 'started' | 'version' }
  | { t: 'lobby'; state: LobbyState }
  | { t: 'member'; shipId?: string; ready?: boolean; name?: string }
  | { t: 'start'; cfg: RunConfig }
  | { t: 'pick'; index: number }
  | { t: 'reroll' }
  | { t: 'ult' }
  | { t: 'pause'; on: boolean }
  | { t: 'paused'; on: boolean; by: string }
  | { t: 'chat'; text: string }
  | { t: 'chatline'; line: ChatLine }
  | { t: 'ping'; ts: number }
  | { t: 'pong'; ts: number }
  | { t: 'end' }
  | { t: 'lobbyReturn' };

export type RoomRole = 'host' | 'client';

export interface RoomHandlers {
  onLobby?: (s: LobbyState) => void;
  onStart?: (cfg: RunConfig) => void;
  onSnapshot?: (buf: ArrayBuffer) => void;
  onInput?: (slot: number, input: PlayerInput) => void;
  onCtl?: (slot: number, msg: CtlMsg) => void;
  onChat?: (line: ChatLine) => void;
  onPeerLeft?: (slot: number, name: string) => void;
  onClosed?: (reason: string) => void;
  onPaused?: (on: boolean, by: string) => void;
}

interface Remote {
  slot: number;
  ctl: DataConnection;
  snap?: DataConnection;
}

/**
 * ICE servers. Public STUN works for most home networks; for strict NATs set
 * VITE_TURN_URL / VITE_TURN_USER / VITE_TURN_PASS at build time.
 */
function peerOptions() {
  const env: Partial<ImportMetaEnv> = import.meta.env ?? {};
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  if (env.VITE_TURN_URL) iceServers.push({ urls: env.VITE_TURN_URL, username: env.VITE_TURN_USER, credential: env.VITE_TURN_PASS });
  return { debug: 0, config: { iceServers } };
}

function randomCode(): string {
  let s = '';
  for (let i = 0; i < 5; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}

export class Room {
  role: RoomRole;
  peer: Peer | null = null;
  code = '';
  mySlot = 0;
  state: LobbyState | null = null;
  inRun = false;
  chat: ChatLine[] = [];
  handlers: RoomHandlers = {};
  private remotes = new Map<string, Remote>();
  private host?: { ctl: DataConnection; snap?: DataConnection };
  private pingTimer = 0;
  private closed = false;

  private constructor(role: RoomRole) {
    this.role = role;
  }

  // ---------------------------------------------------------------------------
  // creation
  // ---------------------------------------------------------------------------

  static create(me: Omit<LobbyMember, 'slot' | 'peerId' | 'ready' | 'ping'>, lobby: Omit<LobbyState, 'code' | 'members'>): Promise<Room> {
    const room = new Room('host');
    return new Promise((resolve, reject) => {
      let attempts = 0;
      const tryOpen = () => {
        const code = randomCode();
        const peer = new Peer(PREFIX + code, peerOptions());
        peer.on('open', (id) => {
          room.peer = peer;
          room.code = code;
          room.state = {
            ...lobby,
            code,
            members: [{ ...me, slot: 0, peerId: id, ready: true, ping: 0 }],
          };
          peer.on('connection', (c) => room.acceptConnection(c));
          peer.on('disconnected', () => {
            if (!room.closed) peer.reconnect();
          });
          room.pingTimer = window.setInterval(() => room.pingAll(), 2000);
          resolve(room);
        });
        peer.on('error', (err: { type?: string }) => {
          if (room.peer) {
            console.warn('[room] peer error', err);
            return;
          }
          peer.destroy();
          if (err.type === 'unavailable-id' && attempts++ < 4) tryOpen();
          else reject(err);
        });
      };
      tryOpen();
    });
  }

  static join(code: string, me: { name: string; shipId: string; tech: TechSnapshot }): Promise<Room> {
    const room = new Room('client');
    const target = PREFIX + code.trim().toUpperCase();
    return new Promise((resolve, reject) => {
      const peer = new Peer(peerOptions());
      let settled = false;
      const fail = (reason: string) => {
        if (settled) return;
        settled = true;
        peer.destroy();
        reject(new Error(reason));
      };
      const timeout = window.setTimeout(() => fail('timeout'), 12000);

      peer.on('error', (err: { type?: string }) => {
        if (!settled) fail(err.type === 'peer-unavailable' ? 'notFound' : err.type ?? 'error');
        else console.warn('[room] peer error', err);
      });

      peer.on('open', () => {
        room.peer = peer;
        room.code = code.trim().toUpperCase();
        const ctl = peer.connect(target, { label: 'ctl', serialization: 'json', reliable: true });
        const snap = peer.connect(target, { label: 'snap', serialization: 'raw', reliable: false });
        room.host = { ctl, snap };

        snap.on('data', (d) => {
          if (d instanceof ArrayBuffer) room.handlers.onSnapshot?.(d);
          else if (d instanceof Uint8Array) room.handlers.onSnapshot?.(d.slice().buffer);
        });

        ctl.on('open', () => ctl.send({ t: 'hello', ...me } satisfies CtlMsg));
        ctl.on('data', (raw) => {
          const msg = raw as CtlMsg;
          if (msg.t === 'welcome') {
            room.mySlot = msg.slot;
          } else if (msg.t === 'reject') {
            window.clearTimeout(timeout);
            fail(msg.reason);
            return;
          } else if (msg.t === 'lobby') {
            room.state = msg.state;
            if (!settled) {
              settled = true;
              window.clearTimeout(timeout);
              resolve(room);
            }
          }
          room.handleClientCtl(msg);
        });
        ctl.on('close', () => room.shutdown('hostLeft'));
        ctl.on('error', () => room.shutdown('hostLeft'));
      });
    });
  }

  // ---------------------------------------------------------------------------
  // host side
  // ---------------------------------------------------------------------------

  private acceptConnection(c: DataConnection): void {
    if (c.label === 'snap') {
      c.on('open', () => {
        const r = this.remotes.get(c.peer);
        if (r) r.snap = c;
        else this.pendingSnap.set(c.peer, c);
      });
      c.on('data', (d) => {
        const r = this.remotes.get(c.peer);
        if (!r || typeof d !== 'string') return;
        try {
          const inp = JSON.parse(d) as PlayerInput;
          this.handlers.onInput?.(r.slot, inp);
        } catch {
          // ignore malformed
        }
      });
      return;
    }

    c.on('data', (raw) => {
      const msg = raw as CtlMsg;
      if (msg.t === 'hello') return this.onHello(c, msg);
      const r = this.remotes.get(c.peer);
      if (!r) return;
      this.handleHostCtl(r, msg);
    });
    c.on('close', () => this.dropRemote(c.peer));
    c.on('error', () => this.dropRemote(c.peer));
  }

  private pendingSnap = new Map<string, DataConnection>();

  private onHello(c: DataConnection, msg: Extract<CtlMsg, { t: 'hello' }>): void {
    const s = this.state!;
    if (this.inRun) {
      c.send({ t: 'reject', reason: 'started' } satisfies CtlMsg);
      setTimeout(() => c.close(), 300);
      return;
    }
    if (s.members.length >= MAX_PLAYERS) {
      c.send({ t: 'reject', reason: 'full' } satisfies CtlMsg);
      setTimeout(() => c.close(), 300);
      return;
    }
    const used = new Set(s.members.map((m) => m.slot));
    let slot = 1;
    while (used.has(slot)) slot++;
    const remote: Remote = { slot, ctl: c, snap: this.pendingSnap.get(c.peer) };
    this.pendingSnap.delete(c.peer);
    this.remotes.set(c.peer, remote);
    s.members.push({
      slot,
      peerId: c.peer,
      name: String(msg.name || `Player ${slot + 1}`).slice(0, 16),
      shipId: msg.shipId,
      ready: false,
      tech: msg.tech,
      ping: 0,
    });
    c.send({ t: 'welcome', slot } satisfies CtlMsg);
    this.systemChat(`+ ${s.members[s.members.length - 1].name}`);
    this.broadcastLobby();
  }

  private handleHostCtl(r: Remote, msg: CtlMsg): void {
    const s = this.state!;
    const m = s.members.find((x) => x.slot === r.slot);
    switch (msg.t) {
      case 'member':
        if (!m || this.inRun) return;
        if (msg.shipId) m.shipId = msg.shipId;
        if (typeof msg.ready === 'boolean') m.ready = msg.ready;
        if (msg.name) m.name = msg.name.slice(0, 16);
        this.broadcastLobby();
        break;
      case 'chat':
        if (m) this.pushChat({ from: m.name, text: String(msg.text).slice(0, 120), at: Date.now() });
        break;
      case 'pong':
        if (m) m.ping = Math.round(performance.now() - msg.ts);
        break;
      default:
        this.handlers.onCtl?.(r.slot, msg);
    }
  }

  private dropRemote(peerId: string): void {
    const r = this.remotes.get(peerId);
    if (!r || !this.state) return;
    this.remotes.delete(peerId);
    const m = this.state.members.find((x) => x.slot === r.slot);
    this.state.members = this.state.members.filter((x) => x.slot !== r.slot);
    if (m) {
      this.systemChat(`- ${m.name}`);
      this.handlers.onPeerLeft?.(r.slot, m.name);
    }
    this.broadcastLobby();
  }

  private pingAll(): void {
    const ts = performance.now();
    for (const r of this.remotes.values()) if (r.ctl.open) r.ctl.send({ t: 'ping', ts } satisfies CtlMsg);
    if (!this.inRun) this.broadcastLobby();
  }

  broadcastLobby(): void {
    if (this.role !== 'host' || !this.state) return;
    this.sendAll({ t: 'lobby', state: this.state });
    this.handlers.onLobby?.(this.state);
  }

  sendAll(msg: CtlMsg): void {
    for (const r of this.remotes.values()) if (r.ctl.open) r.ctl.send(msg);
  }

  sendSnapshot(buf: ArrayBuffer): void {
    for (const r of this.remotes.values()) {
      const ch = r.snap;
      if (!ch || !ch.open) continue;
      // Drop the frame rather than queue when a peer is congested.
      const dc = (ch as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
      if (dc && dc.bufferedAmount > 256 * 1024) continue;
      ch.send(buf);
    }
  }

  /** Host only: edit lobby settings and rebroadcast. */
  updateLobby(mut: (s: LobbyState) => void): void {
    if (this.role !== 'host' || !this.state) return;
    mut(this.state);
    this.broadcastLobby();
  }

  startRun(cfg: RunConfig): void {
    this.inRun = true;
    this.sendAll({ t: 'start', cfg });
  }

  returnToLobby(): void {
    this.inRun = false;
    if (this.state) for (const m of this.state.members) m.ready = m.slot === 0;
    this.sendAll({ t: 'lobbyReturn' });
    this.broadcastLobby();
  }

  // ---------------------------------------------------------------------------
  // client side
  // ---------------------------------------------------------------------------

  private handleClientCtl(msg: CtlMsg): void {
    switch (msg.t) {
      case 'lobby':
        this.state = msg.state;
        this.handlers.onLobby?.(msg.state);
        break;
      case 'start':
        this.inRun = true;
        this.handlers.onStart?.(msg.cfg);
        break;
      case 'ping':
        this.host?.ctl.send({ t: 'pong', ts: msg.ts } satisfies CtlMsg);
        break;
      case 'chatline':
        this.chat.push(msg.line);
        this.chat = this.chat.slice(-30);
        this.handlers.onChat?.(msg.line);
        break;
      case 'paused':
        this.handlers.onPaused?.(msg.on, msg.by);
        break;
      case 'lobbyReturn':
        this.inRun = false;
        this.handlers.onCtl?.(0, msg);
        break;
      default:
        this.handlers.onCtl?.(0, msg);
    }
  }

  /** Client → host reliable message. */
  send(msg: CtlMsg): void {
    if (this.role === 'client') {
      if (this.host?.ctl.open) this.host.ctl.send(msg);
    } else {
      // host talking to itself: route through the same handler
      if (msg.t === 'chat') {
        const me = this.state?.members.find((m) => m.slot === 0);
        this.pushChat({ from: me?.name ?? 'Host', text: msg.text.slice(0, 120), at: Date.now() });
      } else if (msg.t === 'member') {
        const me = this.state?.members.find((m) => m.slot === 0);
        if (me && msg.shipId) me.shipId = msg.shipId;
        if (me && msg.name) me.name = msg.name.slice(0, 16);
        this.broadcastLobby();
      } else this.handlers.onCtl?.(0, msg);
    }
  }

  sendInput(input: PlayerInput): void {
    const ch = this.host?.snap;
    if (ch?.open) ch.send(JSON.stringify({ mx: +input.mx.toFixed(2), my: +input.my.toFixed(2) }));
  }

  // ---------------------------------------------------------------------------
  // shared
  // ---------------------------------------------------------------------------

  private pushChat(line: ChatLine): void {
    this.chat.push(line);
    this.chat = this.chat.slice(-30);
    this.sendAll({ t: 'chatline', line });
    this.handlers.onChat?.(line);
  }

  systemChat(text: string): void {
    if (this.role === 'host') this.pushChat({ from: '', text, at: Date.now() });
  }

  memberCount(): number {
    return this.state?.members.length ?? 1;
  }

  shutdown(reason = 'left'): void {
    if (this.closed) return;
    this.closed = true;
    window.clearInterval(this.pingTimer);
    try {
      this.peer?.destroy();
    } catch {
      // already gone
    }
    if (current === this) current = null;
    this.handlers.onClosed?.(reason);
  }
}

let current: Room | null = null;

export function currentRoom(): Room | null {
  return current;
}

export function setCurrentRoom(r: Room | null): void {
  if (current && current !== r) current.shutdown();
  current = r;
}
