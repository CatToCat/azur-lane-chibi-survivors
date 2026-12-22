/**
 * Host-authoritative simulation. Pure TypeScript, no Phaser: the same code
 * runs single-player (local host, no peers) and online co-op (the room host
 * simulates, clients send inputs and render snapshots).
 */

import type { DifficultyParams } from '../game/difficulty';
import { getShipProfile } from '../game/ships';
import {
  applyCard,
  evolutionsReady,
  MAIN_WEAPON,
  passiveEffects,
  rollCards,
  xpForLevel,
  type Card,
  type PassiveEffect,
} from './content';
import {
  fireWeapons,
  projectilesTick,
  scheduledTick,
  triggerUltimate,
  zonesTick,
  type Scheduled,
} from './combat';
import { directorTick, enemiesTick, enemyBulletsTick } from './director';
import {
  MAX_PLAYERS,
  WORLD_H,
  WORLD_W,
  type Enemy,
  type EnemyBullet,
  type Obstacle,
  type Pickup,
  type PlayerInput,
  type PlayerSlot,
  type Projectile,
  type RunConfig,
  type RunOutcome,
  type SimEvent,
  type SimPlayer,
  type Zone,
} from './types';
import { Grid, Rng } from './util';

export const ULT_CHARGE = 32;
const MAX_PICKUPS = 420;
const COLLECT_R = 26;

export interface DirectorState {
  spawnT: number;
  nextSwarm: number;
  nextElite: number;
  nextBoss: number;
  nextRing: number;
  nextEmp: number;
  nextBolt: number;
  bossCount: number;
  finalSpawned: boolean;
  storm: boolean;
}

export class Sim {
  cfg: RunConfig;
  d: DifficultyParams;
  rng: Rng;
  time = 0;
  nextId = 1;
  players: SimPlayer[] = [];
  enemies: Enemy[] = [];
  projs: Projectile[] = [];
  ebullets: EnemyBullet[] = [];
  pickups: Pickup[] = [];
  zones: Zone[] = [];
  obstacles: Obstacle[] = [];
  scheduled: Scheduled[] = [];
  events: SimEvent[] = [];
  level = 1;
  xp = 0;
  xpNeed = 5;
  gold = 0;
  outcome: RunOutcome = null;
  paused = false;
  dir: DirectorState;
  fx = new Map<number, PassiveEffect>();
  grid = new Grid<Enemy>(80);

  constructor(cfg: RunConfig) {
    this.cfg = cfg;
    this.d = cfg.difficulty;
    this.rng = new Rng(cfg.seed);
    this.dir = {
      spawnT: 1,
      nextSwarm: 30,
      nextElite: 70 / this.d.eliteRate,
      nextBoss: 120,
      nextRing: 165,
      nextEmp: 16,
      nextBolt: 0,
      bossCount: 0,
      finalSpawned: false,
      storm: false,
    };

    cfg.players.slice(0, MAX_PLAYERS).forEach((slot, i) => this.addPlayer(slot, i, cfg.players.length));
    this.xpNeed = xpForLevel(1, this.players.length);

    if (cfg.stageId === 'arctic') {
      const r = new Rng(cfg.seed ^ 0x1ce);
      for (let i = 0; i < 22; i++) {
        const x = r.range(150, WORLD_W - 150);
        const y = r.range(150, WORLD_H - 150);
        if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 260) continue;
        this.obstacles.push({ x, y, r: r.range(26, 44) });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // players
  // ---------------------------------------------------------------------------

  private addPlayer(slot: PlayerSlot, index: number, total: number): void {
    const prof = getShipProfile(slot.shipId);
    const tech = this.d.techBonus
      ? slot.tech
      : { hpMult: 1, speedMult: 1, dmgMult: 1, magnetMult: 1, rerolls: 0 };
    const angle = (index / Math.max(1, total)) * Math.PI * 2;
    const spread = total > 1 ? 60 : 0;
    const p: SimPlayer = {
      slot: slot.slot,
      peerId: slot.peerId,
      name: slot.name.slice(0, 16),
      shipId: slot.shipId,
      hull: prof.hull,
      x: WORLD_W / 2 + Math.cos(angle) * spread,
      y: WORLD_H / 2 + Math.sin(angle) * spread,
      face: 1,
      aim: 0,
      hp: 1,
      maxHp: 1,
      baseSpeed: prof.speed,
      baseHp: prof.maxHp,
      tech,
      alive: true,
      connected: true,
      lives: this.d.lives,
      reviveT: 0,
      selfReviveT: 0,
      invuln: 1.5,
      loadout: { weapons: [{ id: MAIN_WEAPON[prof.hull], level: 1, evolved: false }], passives: [] },
      cd: {},
      ult: ULT_CHARGE * 0.75,
      ultBuff: 0,
      orbit: 0,
      kills: 0,
      dealt: 0,
      rerolls: tech.rerolls,
      pending: 0,
      cards: null,
      cardsT: 0,
      input: { mx: 0, my: 0 },
      ultQueued: false,
      moving: false,
    };
    this.players.push(p);
    this.refreshStats(p, true);
  }

  refreshStats(p: SimPlayer, fill = false): void {
    const fx = passiveEffects(p.loadout.passives);
    this.fx.set(p.slot, fx);
    const max = Math.round(p.baseHp * this.d.playerHp * p.tech.hpMult * fx.maxHp);
    if (fill) p.hp = max;
    else p.hp = Math.min(max, p.hp + Math.max(0, max - p.maxHp));
    p.maxHp = max;
  }

  moveSpeed(p: SimPlayer): number {
    return p.baseSpeed * p.tech.speedMult * this.effects(p).speed * (p.hull === 'DD' && p.ultBuff > 0 ? 1.6 : 1);
  }

  effects(p: SimPlayer): PassiveEffect {
    return this.fx.get(p.slot)!;
  }

  player(slot: number): SimPlayer | undefined {
    return this.players.find((p) => p.slot === slot);
  }

  alivePlayers(): SimPlayer[] {
    return this.players.filter((p) => p.alive && p.connected);
  }

  nearestPlayer(x: number, y: number): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bd = Infinity;
    for (const p of this.players) {
      if (!p.alive || !p.connected) continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  setInput(slot: number, input: PlayerInput): void {
    const p = this.player(slot);
    if (!p) return;
    const len = Math.hypot(input.mx, input.my);
    p.input = len > 1 ? { mx: input.mx / len, my: input.my / len } : { mx: input.mx || 0, my: input.my || 0 };
  }

  queueUlt(slot: number): void {
    const p = this.player(slot);
    if (p && p.alive && p.ult >= ULT_CHARGE) p.ultQueued = true;
  }

  setConnected(slot: number, on: boolean): void {
    const p = this.player(slot);
    if (!p) return;
    p.connected = on;
    if (!on) {
      p.input = { mx: 0, my: 0 };
      p.cards = null;
      p.pending = 0;
    }
  }

  pickCard(slot: number, index: number): void {
    const p = this.player(slot);
    if (!p || !p.cards) return;
    const card = p.cards[index];
    if (!card) return;
    this.applyCardTo(p, card);
    p.pending = Math.max(0, p.pending - 1);
    p.cards = null;
    this.events.push({ e: 'sfx', n: 'ui', slot: p.slot });
    if (p.pending > 0) this.offerCards(p);
  }

  reroll(slot: number): void {
    const p = this.player(slot);
    if (!p || !p.cards || p.rerolls <= 0) return;
    p.rerolls -= 1;
    p.cards = rollCards(p.loadout, MAIN_WEAPON[p.hull], () => this.rng.next());
  }

  private applyCardTo(p: SimPlayer, card: Card): void {
    if (card.kind === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35);
      return;
    }
    if (card.kind === 'gold') {
      this.gold += 25;
      return;
    }
    applyCard(p.loadout, card);
    this.refreshStats(p);
  }

  private offerCards(p: SimPlayer): void {
    p.cards = rollCards(p.loadout, MAIN_WEAPON[p.hull], () => this.rng.next());
    p.cardsT = this.players.length > 1 ? this.d.pickTimeout : Infinity;
  }

  /** Any connected player choosing a card freezes the run for everyone. */
  isPicking(): boolean {
    return this.players.some((p) => p.connected && p.cards !== null);
  }

  // ---------------------------------------------------------------------------
  // main step
  // ---------------------------------------------------------------------------

  tick(dt: number): void {
    if (this.outcome || this.paused) return;

    if (this.isPicking()) {
      for (const p of this.players) {
        if (!p.cards) continue;
        p.cardsT -= dt;
        if (p.cardsT <= 0) this.pickCard(p.slot, 0);
      }
      return;
    }

    this.time += dt;
    this.playersTick(dt);
    scheduledTick(this);
    fireWeapons(this, dt);
    directorTick(this, dt);
    this.rebuildGrid();
    enemiesTick(this, dt);
    this.rebuildGrid();
    projectilesTick(this, dt);
    enemyBulletsTick(this, dt);
    zonesTick(this, dt);
    this.pickupsTick(dt);
    this.levelTick();
    this.outcomeTick();
  }

  rebuildGrid(): void {
    this.grid.clear();
    for (const e of this.enemies) this.grid.insert(e);
  }

  private playersTick(dt: number): void {
    for (const p of this.players) {
      if (!p.connected) continue;
      p.invuln = Math.max(0, p.invuln - dt);
      p.ultBuff = Math.max(0, p.ultBuff - dt);
      p.orbit += dt * 3;

      if (!p.alive) {
        this.downedTick(p, dt);
        continue;
      }

      const fx = this.effects(p);
      const speed = this.moveSpeed(p);
      const { mx, my } = p.input;
      p.moving = Math.abs(mx) > 0.05 || Math.abs(my) > 0.05;
      p.x = clamp(p.x + mx * speed * dt, 20, WORLD_W - 20);
      p.y = clamp(p.y + my * speed * dt, 40, WORLD_H - 10);
      if (Math.abs(mx) > 0.1) p.face = mx < 0 ? -1 : 1;
      this.pushOutOfObstacles(p, 16);

      if (fx.regen > 0) p.hp = Math.min(p.maxHp, p.hp + fx.regen * dt);
      if (p.ult < ULT_CHARGE) {
        p.ult = Math.min(ULT_CHARGE, p.ult + dt);
        if (p.ult >= ULT_CHARGE) this.events.push({ e: 'sfx', n: 'levelup', slot: p.slot });
      }
      if (p.ultQueued) {
        p.ultQueued = false;
        if (p.ult >= ULT_CHARGE) {
          p.ult = 0;
          triggerUltimate(this, p);
        }
      }
    }
  }

  private downedTick(p: SimPlayer, dt: number): void {
    if (p.selfReviveT > 0) {
      p.selfReviveT -= dt;
      if (p.selfReviveT <= 0) this.revive(p, 0.6);
      return;
    }
    // teammates standing close revive the downed ship
    const helper = this.players.some(
      (o) => o !== p && o.alive && o.connected && Math.hypot(o.x - p.x, o.y - p.y) < 70
    );
    if (helper) {
      p.reviveT += dt;
      if (p.reviveT >= this.d.reviveTime) this.revive(p, 0.4);
    } else {
      p.reviveT = Math.max(0, p.reviveT - dt * 0.5);
    }
  }

  private revive(p: SimPlayer, frac: number): void {
    p.alive = true;
    p.hp = Math.max(1, p.maxHp * frac);
    p.reviveT = 0;
    p.selfReviveT = 0;
    p.invuln = 2.5;
    this.events.push({ e: 'revive', slot: p.slot });
    this.events.push({ e: 'sfx', n: 'levelup' });
    // revive shockwave clears breathing room
    this.events.push({ e: 'blast', x: p.x, y: p.y - 30, r: 180, c: 0x4fd1ff });
    for (const e of this.enemies) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 180) {
        e.vx += (dx / d) * 700 / Math.sqrt(e.mass);
        e.vy += (dy / d) * 700 / Math.sqrt(e.mass);
      }
    }
  }

  /** Applies incoming damage to a player, respecting i-frames, armor and evasion. */
  hurtPlayer(p: SimPlayer, raw: number): void {
    if (!p.alive || p.invuln > 0 || this.outcome) return;
    const fx = this.effects(p);
    if (fx.evasion > 0 && this.rng.next() < fx.evasion) {
      this.events.push({ e: 'dmg', x: p.x, y: p.y - 60, v: 0, crit: false });
      p.invuln = 0.25;
      return;
    }
    const dmg = Math.max(1, raw * this.d.enemyDmg - fx.armor);
    p.hp -= dmg;
    p.invuln = 0.8;
    this.events.push({ e: 'hurt', slot: p.slot });
    this.events.push({ e: 'sfx', n: 'hurt', slot: p.slot });
    this.events.push({ e: 'shake', d: 120, i: 0.008, slot: p.slot });
    if (p.hp <= 0) {
      p.hp = 0;
      p.alive = false;
      p.reviveT = 0;
      p.input = { mx: 0, my: 0 };
      if (p.lives > 0) {
        p.lives -= 1;
        p.selfReviveT = 2.5;
      }
      this.events.push({ e: 'down', slot: p.slot });
      this.events.push({ e: 'sfx', n: 'defeat', slot: p.slot });
    }
  }

  pushOutOfObstacles(o: { x: number; y: number }, r: number): boolean {
    let hit = false;
    for (const ob of this.obstacles) {
      const dx = o.x - ob.x;
      const dy = o.y - ob.y;
      const d = Math.hypot(dx, dy);
      const min = ob.r + r;
      if (d < min) {
        const n = d || 1;
        o.x = ob.x + (dx / n) * min;
        o.y = ob.y + (dy / n) * min;
        hit = true;
      }
    }
    return hit;
  }

  // ---------------------------------------------------------------------------
  // pickups & levels
  // ---------------------------------------------------------------------------

  dropGem(x: number, y: number, value: number): void {
    if (value <= 0) return;
    if (this.pickups.length >= MAX_PICKUPS) {
      // Merge into an existing gem (Vampire Survivors-style red gem).
      const g = this.pickups.find((p) => p.kind === 'gemBig') ?? this.pickups.find((p) => p.kind.startsWith('gem'));
      if (g) {
        g.value += value;
        g.kind = 'gemBig';
        return;
      }
    }
    const kind = value >= 10 ? 'gemBig' : value >= 3 ? 'gemMid' : 'gem';
    this.pickups.push({
      id: this.nextId++,
      kind,
      x: x + this.rng.range(-14, 14),
      y: y + this.rng.range(-10, 10),
      value,
      pull: -1,
      ttl: Infinity,
    });
  }

  dropItem(kind: Pickup['kind'], x: number, y: number, value = 1): void {
    this.pickups.push({ id: this.nextId++, kind, x, y, value, pull: -1, ttl: kind === 'chest' ? Infinity : 40 });
  }

  private pickupsTick(dt: number): void {
    const keep: Pickup[] = [];
    for (const g of this.pickups) {
      g.ttl -= dt;
      if (g.ttl <= 0) continue;

      let target = g.pull >= 0 ? this.player(g.pull) : undefined;
      if (target && (!target.alive || !target.connected)) {
        g.pull = -1;
        target = undefined;
      }
      if (!target) {
        for (const p of this.players) {
          if (!p.alive || !p.connected) continue;
          const reach = g.kind === 'chest' ? 40 : 115 * this.effects(p).magnet * p.tech.magnetMult;
          if ((p.x - g.x) ** 2 + (p.y - 30 - g.y) ** 2 < reach * reach) {
            g.pull = p.slot;
            target = p;
            break;
          }
        }
      }
      if (target) {
        const dx = target.x - g.x;
        const dy = target.y - 30 - g.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < COLLECT_R) {
          this.collect(target, g);
          continue;
        }
        const s = Math.min(d, (520 + (115 - Math.min(115, d)) * 4) * dt);
        g.x += (dx / d) * s;
        g.y += (dy / d) * s;
      }
      keep.push(g);
    }
    this.pickups = keep;
  }

  private collect(p: SimPlayer, g: Pickup): void {
    switch (g.kind) {
      case 'gem':
      case 'gemMid':
      case 'gemBig':
        this.xp += g.value * this.effects(p).xp * this.d.xpGain;
        this.events.push({ e: 'sfx', n: 'pickup', slot: p.slot });
        break;
      case 'heal':
        for (const o of this.players) if (o.alive) o.hp = Math.min(o.maxHp, o.hp + 30);
        this.events.push({ e: 'pickup', slot: p.slot, k: 'heal' });
        break;
      case 'magnet':
        for (const o of this.pickups) if (o.kind.startsWith('gem')) o.pull = p.slot;
        this.events.push({ e: 'pickup', slot: p.slot, k: 'magnet' });
        break;
      case 'bomb':
        this.events.push({ e: 'blast', x: p.x, y: p.y - 30, r: 520, c: 0xffd479 });
        this.events.push({ e: 'flash', c: 0xffffff });
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < 560) {
            e.hp = e.kind === 'boss' || e.kind === 'final' ? e.hp - e.maxHp * 0.1 : 0;
            if (e.hp <= 0) e.flash = -1; // marked for death in next combat sweep
          }
        }
        this.events.push({ e: 'pickup', slot: p.slot, k: 'bomb' });
        break;
      case 'coin':
        this.gold += g.value;
        this.events.push({ e: 'sfx', n: 'pickup', slot: p.slot });
        break;
      case 'chest':
        this.openChest(p);
        break;
    }
  }

  private openChest(p: SimPlayer): void {
    const ready = evolutionsReady(p.loadout);
    this.events.push({ e: 'sfx', n: 'boss' });
    if (ready.length > 0) {
      const id = ready[0];
      applyCard(p.loadout, { kind: 'evo', id, level: 0 });
      this.refreshStats(p);
      this.events.push({ e: 'banner', k: 'evolved', v: { name: p.name, weapon: id } });
      this.events.push({ e: 'flash', c: 0xffd479, slot: p.slot });
    } else {
      this.gold += 50;
      p.pending += 1;
      if (!p.cards) this.offerCards(p);
      this.events.push({ e: 'pickup', slot: p.slot, k: 'chest' });
    }
  }

  private levelTick(): void {
    let ups = 0;
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.level += 1;
      this.xpNeed = xpForLevel(this.level, this.players.length);
      ups += 1;
    }
    if (ups === 0) return;
    this.events.push({ e: 'level', level: this.level });
    this.events.push({ e: 'sfx', n: 'levelup' });
    for (const p of this.players) {
      if (!p.connected) continue;
      p.pending += ups;
      if (!p.cards) this.offerCards(p);
    }
  }

  private outcomeTick(): void {
    const active = this.players.filter((p) => p.connected);
    if (active.length === 0) return;
    const anyAlive = active.some((p) => p.alive || p.selfReviveT > 0);
    if (!anyAlive) {
      this.outcome = 'defeat';
      this.events.push({ e: 'sfx', n: 'defeat' });
    }
  }

  win(): void {
    if (this.outcome) return;
    this.outcome = 'victory';
    this.events.push({ e: 'banner', k: 'victory' });
    this.events.push({ e: 'sfx', n: 'levelup' });
  }

  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ---------------------------------------------------------------------------
  // persistence (single-player resume)
  // ---------------------------------------------------------------------------

  serialize(): string {
    return JSON.stringify({
      cfg: this.cfg,
      rng: this.rng.state,
      time: this.time,
      nextId: this.nextId,
      players: this.players,
      enemies: this.enemies,
      pickups: this.pickups,
      zones: this.zones,
      level: this.level,
      xp: this.xp,
      xpNeed: this.xpNeed,
      gold: this.gold,
      dir: this.dir,
    });
  }

  static restore(json: string): Sim | null {
    try {
      const s = JSON.parse(json);
      const sim = new Sim(s.cfg);
      sim.rng.state = s.rng;
      sim.time = s.time;
      sim.nextId = s.nextId;
      sim.players = s.players.map((p: SimPlayer) => ({
        ...p,
        input: { mx: 0, my: 0 },
        connected: true,
        cardsT: p.cards ? Infinity : 0,
        invuln: 2,
      }));
      sim.enemies = s.enemies;
      sim.pickups = s.pickups.map((g: Pickup) => ({ ...g, ttl: g.ttl ?? Infinity }));
      sim.zones = s.zones;
      sim.level = s.level;
      sim.xp = s.xp;
      sim.xpNeed = s.xpNeed;
      sim.gold = s.gold;
      sim.dir = s.dir;
      for (const p of sim.players) sim.refreshStats(p);
      return sim;
    } catch {
      return null;
    }
  }
}

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
