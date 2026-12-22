/** Shared simulation types. Everything here is plain data so it can be
 * serialised for save/resume and sent over the network. */

import type { DifficultyParams } from '../game/difficulty';
import type { HullClass } from '../game/ships';
import type { StageId } from '../game/stages';
import type { Card, EliteModifier, EnemyKind, Loadout, PickupKind, ProjType, WeaponId } from './content';

export const WORLD_W = 3200;
export const WORLD_H = 2400;
export const MAX_PLAYERS = 4;
export const TICK = 1 / 60;

export interface PlayerInput {
  mx: number;
  my: number;
}

export interface TechSnapshot {
  hpMult: number;
  speedMult: number;
  dmgMult: number;
  magnetMult: number;
  rerolls: number;
}

/** Everything the host needs to know about a participant before a run. */
export interface PlayerSlot {
  slot: number;
  peerId: string;
  name: string;
  shipId: string;
  tech: TechSnapshot;
}

export interface RunConfig {
  seed: number;
  stageId: StageId;
  difficulty: DifficultyParams;
  players: PlayerSlot[];
}

export interface SimPlayer {
  slot: number;
  peerId: string;
  name: string;
  shipId: string;
  hull: HullClass;
  x: number;
  y: number;
  face: number; // -1 left, 1 right
  aim: number; // last aim angle
  hp: number;
  maxHp: number;
  baseSpeed: number;
  baseHp: number;
  tech: TechSnapshot;
  alive: boolean; // false = downed
  connected: boolean;
  lives: number;
  reviveT: number; // progress of teammate revive (s)
  selfReviveT: number; // countdown for auto revive (s)
  invuln: number; // seconds remaining
  loadout: Loadout;
  cd: Partial<Record<WeaponId, number>>; // ms until next shot
  ult: number; // charge seconds
  ultBuff: number; // seconds remaining of ult side effect
  orbit: number; // drone orbit angle
  kills: number;
  dealt: number;
  rerolls: number;
  pending: number; // level-ups waiting to be chosen
  cards: Card[] | null; // current offer
  cardsT: number; // seconds left before auto-pick
  input: PlayerInput;
  ultQueued: boolean;
  moving: boolean;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  sprite: number;
  x: number;
  y: number;
  vx: number; // knockback velocity
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  xp: number;
  mass: number;
  mod: number; // bitfield of modifiers
  shield: number;
  flash: number;
  enraged: boolean;
  /** generic per-enemy timer: barrage, charge or shot cooldown (s) */
  t1: number;
  /** charge state for chargers: >0 while dashing */
  t2: number;
  dx: number;
  dy: number;
  frozen: number;
}

export interface Projectile {
  id: number;
  type: ProjType;
  owner: number;
  weapon: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  ttl: number;
  dmg: number;
  pierce: number;
  area: number;
  homing: number; // turn rate rad/s
  hits: number[];
}

export interface EnemyBullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
  dmg: number;
}

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  value: number;
  pull: number; // -1 = free, otherwise slot being pulled to
  ttl: number;
}

export interface Zone {
  id: number;
  owner: number;
  x: number;
  y: number;
  r: number;
  ttl: number;
  dmg: number;
  tick: number;
}

export type SimEvent =
  | { e: 'blast'; x: number; y: number; r: number; c?: number }
  | { e: 'dmg'; x: number; y: number; v: number; crit: boolean }
  | { e: 'sfx'; n: string; slot?: number }
  | { e: 'banner'; k: string; v?: Record<string, string | number> }
  | { e: 'bolt'; x: number; y: number }
  | { e: 'kill'; x: number; y: number; big: boolean }
  | { e: 'hurt'; slot: number }
  | { e: 'shake'; d: number; i: number; slot?: number }
  | { e: 'flash'; c: number; slot?: number }
  | { e: 'pickup'; slot: number; k: string }
  | { e: 'ult'; slot: number; hull: HullClass }
  | { e: 'level'; level: number }
  | { e: 'revive'; slot: number }
  | { e: 'down'; slot: number };

export type RunOutcome = 'victory' | 'defeat' | null;

export interface Obstacle {
  x: number;
  y: number;
  r: number;
}

/** Re-exported for convenience. */
export type { EliteModifier };
