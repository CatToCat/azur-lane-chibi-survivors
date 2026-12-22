/**
 * A running match as seen by the GameScene, regardless of network role:
 *   - 'solo'   : local Sim, no network
 *   - 'host'   : local Sim + streams snapshots to peers
 *   - 'client' : no Sim, renders interpolated snapshots from the host
 */

import { Sim } from '../sim/sim';
import { TICK, type PlayerInput, type RunConfig, type SimEvent } from '../sim/types';
import { buildView, decodeSnapshot, encodeSnapshot, interpolate, type ViewState } from './snapshot';
import type { CtlMsg, Room } from './room';

const SNAPSHOT_HZ = 20;
const INTERP_DELAY = 110; // ms behind newest snapshot on clients

export type SessionMode = 'solo' | 'host' | 'client';

export class Session {
  mode: SessionMode;
  mySlot: number;
  sim: Sim | null = null;
  room: Room | null;
  cfg: RunConfig;
  private acc = 0;
  private snapAcc = 0;
  private pendingEvents: SimEvent[] = [];
  private netEvents: SimEvent[] = [];
  private buffer: { at: number; view: ViewState }[] = [];
  private lastInput: PlayerInput = { mx: 0, my: 0 };
  private inputAcc = 0;
  pausedBy = '';
  onRemoteCtl?: (msg: CtlMsg) => void;

  constructor(mode: SessionMode, cfg: RunConfig, room: Room | null, resume?: Sim) {
    this.mode = mode;
    this.cfg = cfg;
    this.room = room;
    this.mySlot = room?.mySlot ?? 0;
    if (mode !== 'client') this.sim = resume ?? new Sim(cfg);

    if (room && mode === 'host') {
      room.handlers.onInput = (slot, inp) => this.sim?.setInput(slot, inp);
      room.handlers.onCtl = (slot, msg) => this.hostCtl(slot, msg);
      room.handlers.onPeerLeft = (slot, name) => {
        this.sim?.setConnected(slot, false);
        this.sim?.events.push({ e: 'banner', k: 'peerLeft', v: { name } });
      };
    } else if (room && mode === 'client') {
      room.handlers.onSnapshot = (buf) => this.onSnapshot(buf);
      room.handlers.onCtl = (_slot, msg) => this.onRemoteCtl?.(msg);
      room.handlers.onPaused = (on, by) => {
        this.pausedBy = on ? by : '';
      };
    }
  }

  private hostCtl(slot: number, msg: CtlMsg): void {
    const sim = this.sim;
    if (!sim) return;
    switch (msg.t) {
      case 'pick':
        sim.pickCard(slot, msg.index);
        break;
      case 'reroll':
        sim.reroll(slot);
        break;
      case 'ult':
        sim.queueUlt(slot);
        break;
      case 'pause': {
        sim.paused = msg.on;
        const who = this.room?.state?.members.find((m) => m.slot === slot)?.name ?? '';
        this.pausedBy = msg.on ? who : '';
        this.room?.sendAll({ t: 'paused', on: msg.on, by: who });
        break;
      }
    }
  }

  private onSnapshot(buf: ArrayBuffer): void {
    try {
      const { view, events } = decodeSnapshot(buf);
      this.buffer.push({ at: performance.now(), view });
      if (this.buffer.length > 8) this.buffer.shift();
      this.netEvents.push(...events);
    } catch (err) {
      console.warn('[net] bad snapshot', err);
    }
  }

  // ---------------------------------------------------------------------------

  /** Advance the session; returns the view to render and fresh events. */
  update(deltaMs: number, input: PlayerInput): { view: ViewState | null; events: SimEvent[] } {
    if (this.mode === 'client') return this.updateClient(deltaMs, input);

    const sim = this.sim!;
    sim.setInput(this.mySlot, input);
    this.acc += Math.min(deltaMs, 250) / 1000;
    let steps = 0;
    while (this.acc >= TICK && steps < 8) {
      sim.tick(TICK);
      this.acc -= TICK;
      steps++;
    }
    if (steps === 8) this.acc = 0;

    const events = sim.drainEvents();
    const view = buildView(sim);

    if (this.mode === 'host' && this.room) {
      this.pendingEvents.push(...events);
      this.snapAcc += deltaMs;
      if (this.snapAcc >= 1000 / SNAPSHOT_HZ) {
        this.snapAcc = 0;
        // Only global events are useful remotely; per-player sfx stay local.
        const forward = this.pendingEvents.filter((e) => !(e.e === 'sfx' && e.slot === this.mySlot && e.n.startsWith('shoot')));
        this.room.sendSnapshot(encodeSnapshot(view, forward.slice(-120)));
        this.pendingEvents = [];
      }
    }
    return { view, events };
  }

  private updateClient(deltaMs: number, input: PlayerInput): { view: ViewState | null; events: SimEvent[] } {
    this.inputAcc += deltaMs;
    const changed = Math.abs(input.mx - this.lastInput.mx) > 0.05 || Math.abs(input.my - this.lastInput.my) > 0.05;
    if (changed || this.inputAcc > 66) {
      this.inputAcc = 0;
      this.lastInput = { ...input };
      this.room?.sendInput(input);
    }

    const events = this.netEvents;
    this.netEvents = [];
    if (this.buffer.length === 0) return { view: null, events };

    const renderAt = performance.now() - INTERP_DELAY;
    let view: ViewState;
    let i = this.buffer.length - 1;
    while (i > 0 && this.buffer[i - 1].at > renderAt) i--;
    if (i === 0 || this.buffer.length === 1) {
      view = this.buffer[i].view;
    } else {
      const a = this.buffer[i - 1];
      const b = this.buffer[i];
      const span = b.at - a.at || 1;
      const t = Math.max(0, Math.min(1, (renderAt - a.at) / span));
      view = interpolate(a.view, b.view, t);
    }
    return { view, events };
  }

  // ---------------------------------------------------------------------------
  // commands from the local player
  // ---------------------------------------------------------------------------

  pick(index: number): void {
    if (this.mode === 'client') this.room?.send({ t: 'pick', index });
    else this.sim?.pickCard(this.mySlot, index);
  }

  reroll(): void {
    if (this.mode === 'client') this.room?.send({ t: 'reroll' });
    else this.sim?.reroll(this.mySlot);
  }

  ult(): void {
    if (this.mode === 'client') this.room?.send({ t: 'ult' });
    else this.sim?.queueUlt(this.mySlot);
  }

  setPaused(on: boolean, myName: string): void {
    if (this.mode === 'solo') {
      if (this.sim) this.sim.paused = on;
    } else if (this.mode === 'host') {
      if (this.sim) this.sim.paused = on;
      this.pausedBy = on ? myName : '';
      this.room?.sendAll({ t: 'paused', on, by: myName });
    } else {
      this.room?.send({ t: 'pause', on });
    }
  }

  isOnline(): boolean {
    return this.mode !== 'solo';
  }
}
