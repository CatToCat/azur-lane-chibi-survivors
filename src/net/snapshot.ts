/**
 * Render-facing view of the simulation plus a compact binary codec.
 *
 * Local / host sessions build the view straight from the Sim; online clients
 * decode it from snapshots (~20 Hz) and interpolate entity positions.
 * Bulk entities (enemies, projectiles, bullets, pickups) are packed into a
 * binary blob; small, irregular data (players, events) travels as JSON.
 */

import type { Card, EnemyKind, PassiveId, PickupKind, ProjType, WeaponId } from '../sim/content';
import { ENEMY_ARCH, ENEMY_KIND_CODE, PICKUP_CODE, PROJ_CODE } from '../sim/content';
import { ULT_CHARGE, type Sim } from '../sim/sim';
import type { HullClass } from '../game/ships';
import type { RunOutcome, SimEvent } from '../sim/types';

export interface ViewPlayer {
  slot: number;
  name: string;
  shipId: string;
  hull: HullClass;
  x: number;
  y: number;
  face: number;
  aim: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  connected: boolean;
  lives: number;
  revive: number; // 0..1 teammate revive progress
  selfRevive: number; // seconds left before auto-revive
  invuln: number;
  ult: number; // 0..1
  ultBuff: number;
  orbit: number;
  kills: number;
  dealt: number;
  moving: boolean;
  speed: number;
  weapons: [WeaponId, number, boolean][];
  passives: [PassiveId, number][];
  cards: Card[] | null;
  cardsT: number;
  rerolls: number;
  pending: number;
}

export interface ViewEnemy {
  id: number;
  kind: EnemyKind;
  sprite: number;
  x: number;
  y: number;
  hp: number; // 0..1
  mod: number;
  flash: boolean;
  enraged: boolean;
  windup: boolean;
  frozen: boolean;
  shield: boolean;
}

export interface ViewProj {
  type: ProjType;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface ViewPickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
}

export interface ViewZone {
  id: number;
  x: number;
  y: number;
  r: number;
  owner: number;
  ttl: number;
}

export interface ViewState {
  time: number;
  level: number;
  xp: number;
  xpNeed: number;
  gold: number;
  outcome: RunOutcome;
  paused: boolean;
  picking: boolean;
  storm: boolean;
  bossHp: number; // 0..1 of strongest boss, -1 if none
  bossFinal: boolean;
  players: ViewPlayer[];
  enemies: ViewEnemy[];
  projs: ViewProj[];
  ebullets: { x: number; y: number }[];
  pickups: ViewPickup[];
  zones: ViewZone[];
}

const KIND_BY_CODE = Object.fromEntries(Object.entries(ENEMY_KIND_CODE).map(([k, v]) => [v, k])) as Record<number, EnemyKind>;
const PROJ_BY_CODE = Object.fromEntries(Object.entries(PROJ_CODE).map(([k, v]) => [v, k])) as Record<number, ProjType>;
const PICKUP_BY_CODE = Object.fromEntries(Object.entries(PICKUP_CODE).map(([k, v]) => [v, k])) as Record<number, PickupKind>;

export function buildView(sim: Sim): ViewState {
  let boss: { hp: number; final: boolean } | null = null;
  for (const e of sim.enemies) {
    if (e.kind !== 'boss' && e.kind !== 'final') continue;
    if (!boss || e.kind === 'final') boss = { hp: e.hp / e.maxHp, final: e.kind === 'final' };
  }
  return {
    time: sim.time,
    level: sim.level,
    xp: sim.xp,
    xpNeed: sim.xpNeed,
    gold: sim.gold,
    outcome: sim.outcome,
    paused: sim.paused,
    picking: sim.isPicking(),
    storm: sim.dir.storm,
    bossHp: boss ? boss.hp : -1,
    bossFinal: boss?.final ?? false,
    players: sim.players.map((p) => ({
      slot: p.slot,
      name: p.name,
      shipId: p.shipId,
      hull: p.hull,
      x: p.x,
      y: p.y,
      face: p.face,
      aim: p.aim,
      hp: p.hp,
      maxHp: p.maxHp,
      alive: p.alive,
      connected: p.connected,
      lives: p.lives,
      revive: p.alive ? 0 : p.reviveT / sim.d.reviveTime,
      selfRevive: p.selfReviveT,
      invuln: p.invuln,
      ult: p.ult / ULT_CHARGE,
      ultBuff: p.ultBuff,
      orbit: p.orbit,
      kills: p.kills,
      dealt: Math.round(p.dealt),
      moving: p.moving,
      speed: Math.round(sim.moveSpeed(p)),
      weapons: p.loadout.weapons.map((w) => [w.id, w.level, w.evolved] as [WeaponId, number, boolean]),
      passives: p.loadout.passives.map((x) => [x.id, x.level] as [PassiveId, number]),
      cards: p.cards,
      cardsT: Number.isFinite(p.cardsT) ? p.cardsT : -1,
      rerolls: p.rerolls,
      pending: p.pending,
    })),
    enemies: sim.enemies.map((e) => ({
      id: e.id,
      kind: e.kind,
      sprite: e.sprite,
      x: e.x,
      y: e.y,
      hp: Math.max(0, e.hp / e.maxHp),
      mod: e.mod,
      flash: e.flash > 0,
      enraged: e.enraged,
      windup: e.kind === 'charger' && e.t2 <= 0 && e.t1 < 0.5,
      frozen: e.frozen > 0,
      shield: e.shield > 0,
    })),
    projs: sim.projs.map((b) => ({ type: b.type, x: b.x, y: b.y, vx: b.vx, vy: b.vy })),
    ebullets: sim.ebullets.map((b) => ({ x: b.x, y: b.y })),
    pickups: sim.pickups.map((g) => ({ id: g.id, kind: g.kind, x: g.x, y: g.y })),
    zones: sim.zones.map((z) => ({ id: z.id, x: z.x, y: z.y, r: z.r, owner: z.owner, ttl: z.ttl })),
  };
}

// -----------------------------------------------------------------------------
// binary codec
// -----------------------------------------------------------------------------

const enc = new TextEncoder();
const dec = new TextDecoder();
const u16 = (v: number) => Math.max(0, Math.min(65535, Math.round(v)));
const i16 = (v: number) => Math.max(-32768, Math.min(32767, Math.round(v)));

export function encodeSnapshot(view: ViewState, events: SimEvent[]): ArrayBuffer {
  const { enemies, projs, ebullets, pickups, ...rest } = view;
  const header = enc.encode(JSON.stringify({ ...rest, ev: events }));
  const size = 4 + header.length + 8 + enemies.length * 12 + projs.length * 9 + ebullets.length * 4 + pickups.length * 9;
  const buf = new ArrayBuffer(size);
  const dv = new DataView(buf);
  let o = 0;
  dv.setUint32(o, header.length);
  o += 4;
  new Uint8Array(buf, o, header.length).set(header);
  o += header.length;
  dv.setUint16(o, enemies.length);
  dv.setUint16(o + 2, projs.length);
  dv.setUint16(o + 4, ebullets.length);
  dv.setUint16(o + 6, pickups.length);
  o += 8;
  for (const e of enemies) {
    dv.setUint32(o, e.id);
    dv.setUint8(o + 4, ENEMY_KIND_CODE[e.kind]);
    dv.setUint8(o + 5, e.sprite);
    dv.setUint8(o + 6, Math.round(e.hp * 255));
    dv.setUint8(o + 7, (e.mod & 15) | (e.flash ? 16 : 0) | (e.enraged ? 32 : 0) | (e.windup ? 64 : 0) | (e.frozen || e.shield ? 128 : 0));
    dv.setUint16(o + 8, u16(e.x));
    dv.setUint16(o + 10, u16(e.y));
    o += 12;
  }
  for (const b of projs) {
    dv.setUint8(o, PROJ_CODE[b.type]);
    dv.setUint16(o + 1, u16(b.x));
    dv.setUint16(o + 3, u16(b.y));
    dv.setInt16(o + 5, i16(b.vx));
    dv.setInt16(o + 7, i16(b.vy));
    o += 9;
  }
  for (const b of ebullets) {
    dv.setUint16(o, u16(b.x));
    dv.setUint16(o + 2, u16(b.y));
    o += 4;
  }
  for (const g of pickups) {
    dv.setUint32(o, g.id);
    dv.setUint8(o + 4, PICKUP_CODE[g.kind]);
    dv.setUint16(o + 5, u16(g.x));
    dv.setUint16(o + 7, u16(g.y));
    o += 9;
  }
  return buf;
}

export function decodeSnapshot(buf: ArrayBuffer): { view: ViewState; events: SimEvent[] } {
  const dv = new DataView(buf);
  let o = 0;
  const hl = dv.getUint32(o);
  o += 4;
  const head = JSON.parse(dec.decode(new Uint8Array(buf, o, hl)));
  o += hl;
  const ne = dv.getUint16(o);
  const np = dv.getUint16(o + 2);
  const nb = dv.getUint16(o + 4);
  const ng = dv.getUint16(o + 6);
  o += 8;
  const enemies: ViewEnemy[] = new Array(ne);
  for (let i = 0; i < ne; i++) {
    const kind = KIND_BY_CODE[dv.getUint8(o + 4)];
    const flags = dv.getUint8(o + 7);
    enemies[i] = {
      id: dv.getUint32(o),
      kind,
      sprite: dv.getUint8(o + 5),
      hp: dv.getUint8(o + 6) / 255,
      mod: flags & 15,
      flash: !!(flags & 16),
      enraged: !!(flags & 32),
      windup: !!(flags & 64),
      frozen: false,
      shield: !!(flags & 128) && !!(flags & 2),
      x: dv.getUint16(o + 8),
      y: dv.getUint16(o + 10),
    };
    o += 12;
  }
  const projs: ViewProj[] = new Array(np);
  for (let i = 0; i < np; i++) {
    projs[i] = {
      type: PROJ_BY_CODE[dv.getUint8(o)],
      x: dv.getUint16(o + 1),
      y: dv.getUint16(o + 3),
      vx: dv.getInt16(o + 5),
      vy: dv.getInt16(o + 7),
    };
    o += 9;
  }
  const ebullets = new Array(nb);
  for (let i = 0; i < nb; i++) {
    ebullets[i] = { x: dv.getUint16(o), y: dv.getUint16(o + 2) };
    o += 4;
  }
  const pickups: ViewPickup[] = new Array(ng);
  for (let i = 0; i < ng; i++) {
    pickups[i] = {
      id: dv.getUint32(o),
      kind: PICKUP_BY_CODE[dv.getUint8(o + 4)],
      x: dv.getUint16(o + 5),
      y: dv.getUint16(o + 7),
    };
    o += 9;
  }
  const { ev, ...rest } = head;
  return { view: { ...rest, enemies, projs, ebullets, pickups } as ViewState, events: ev as SimEvent[] };
}

/** Linear interpolation of entity positions between two snapshots. */
export function interpolate(a: ViewState, b: ViewState, t: number): ViewState {
  const prevE = new Map(a.enemies.map((e) => [e.id, e]));
  const prevP = new Map(a.players.map((p) => [p.slot, p]));
  const prevG = new Map(a.pickups.map((g) => [g.id, g]));
  const lerp = (x: number, y: number) => x + (y - x) * t;
  return {
    ...b,
    time: lerp(a.time, b.time),
    players: b.players.map((p) => {
      const q = prevP.get(p.slot);
      return q ? { ...p, x: lerp(q.x, p.x), y: lerp(q.y, p.y) } : p;
    }),
    enemies: b.enemies.map((e) => {
      const q = prevE.get(e.id);
      return q ? { ...e, x: lerp(q.x, e.x), y: lerp(q.y, e.y) } : e;
    }),
    pickups: b.pickups.map((g) => {
      const q = prevG.get(g.id);
      return q ? { ...g, x: lerp(q.x, g.x), y: lerp(q.y, g.y) } : g;
    }),
  };
}

export function enemyHeight(kind: EnemyKind): number {
  return ENEMY_ARCH[kind].h;
}
