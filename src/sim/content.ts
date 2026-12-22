/**
 * Data tables for the simulation: weapons, passives, evolutions, enemies.
 *
 * Structure follows the genre standard (Vampire Survivors / HoloCure):
 *   - each ship starts with its hull weapon,
 *   - up to MAX_WEAPONS weapons and MAX_PASSIVES passive items,
 *   - a weapon at max level + its paired passive evolves from a boss chest.
 */

import type { HullClass } from '../game/ships';

export const MAX_WEAPONS = 4;
export const MAX_PASSIVES = 4;
export const WEAPON_MAX_LEVEL = 5;
export const PASSIVE_MAX_LEVEL = 5;

export type MainWeaponId = 'torpedo' | 'rapid' | 'salvo' | 'planes';
export type SubWeaponId = 'aa' | 'drone' | 'depth' | 'missile' | 'lightning';
export type WeaponId = MainWeaponId | SubWeaponId;

export type PassiveId =
  | 'firepower'
  | 'reload'
  | 'armor'
  | 'engine'
  | 'magnet'
  | 'radar'
  | 'luck'
  | 'repair'
  | 'ammo';

export const MAIN_WEAPON: Record<HullClass, MainWeaponId> = {
  DD: 'torpedo',
  CL: 'rapid',
  BB: 'salvo',
  CV: 'planes',
};

export const SUB_WEAPONS: SubWeaponId[] = ['aa', 'drone', 'depth', 'missile', 'lightning'];
export const ALL_WEAPONS: WeaponId[] = ['torpedo', 'rapid', 'salvo', 'planes', ...SUB_WEAPONS];

export const PASSIVES: PassiveId[] = [
  'firepower',
  'reload',
  'armor',
  'engine',
  'magnet',
  'radar',
  'luck',
  'repair',
  'ammo',
];

/** Weapon → passive required for its evolution. */
export const EVOLUTION_PAIR: Record<WeaponId, PassiveId> = {
  torpedo: 'reload',
  rapid: 'firepower',
  salvo: 'radar',
  planes: 'ammo',
  aa: 'armor',
  drone: 'engine',
  depth: 'magnet',
  missile: 'luck',
  lightning: 'repair',
};

/** Resolved per-shot parameters of a weapon at a given level. */
export interface WeaponParams {
  damage: number;
  cooldown: number; // ms
  count: number;
  pierce: number;
  speed: number;
  range: number;
  spread: number;
  area: number; // splash / aura / zone radius
  duration: number; // ms (zones)
}

type Table = Record<WeaponId, { base: WeaponParams; levels: Partial<Record<keyof WeaponParams, number>>[]; evo: Partial<Record<keyof WeaponParams, number>> }>;

/**
 * Level entries are deltas applied cumulatively. Values below 0 on `cooldown`
 * are percentage reductions (e.g. -0.15 = 15% faster); `damage` > 0 is a
 * percentage boost; other keys are flat additions.
 */
const TABLE: Table = {
  torpedo: {
    base: { damage: 18, cooldown: 760, count: 3, pierce: 1, speed: 460, range: 430, spread: 0.24, area: 0, duration: 1250 },
    levels: [{ count: 1 }, { damage: 0.3 }, { pierce: 1 }, { count: 1, cooldown: -0.15 }],
    evo: { count: 3, damage: 0.8, pierce: 3, speed: 120 },
  },
  rapid: {
    base: { damage: 11, cooldown: 340, count: 1, pierce: 2, speed: 720, range: 520, spread: 0.08, area: 0, duration: 950 },
    levels: [{ cooldown: -0.15 }, { count: 1 }, { damage: 0.3 }, { pierce: 2, cooldown: -0.15 }],
    evo: { cooldown: -0.55, pierce: 6, damage: 0.4 },
  },
  salvo: {
    base: { damage: 34, cooldown: 1150, count: 2, pierce: 0, speed: 560, range: 580, spread: 0.14, area: 75, duration: 1100 },
    levels: [{ damage: 0.25 }, { area: 25 }, { count: 1 }, { cooldown: -0.2 }],
    evo: { area: 60, damage: 1, count: 1 },
  },
  planes: {
    base: { damage: 22, cooldown: 960, count: 2, pierce: 0, speed: 380, range: 650, spread: 0.35, area: 0, duration: 2400 },
    levels: [{ count: 1 }, { damage: 0.3 }, { count: 1 }, { cooldown: -0.2 }],
    evo: { count: 3, damage: 0.6, area: 50 },
  },
  aa: {
    base: { damage: 6, cooldown: 500, count: 1, pierce: 0, speed: 0, range: 0, spread: 0, area: 90, duration: 0 },
    levels: [{ area: 15 }, { damage: 0.5 }, { area: 15 }, { damage: 0.5, cooldown: -0.15 }],
    evo: { area: 45, damage: 1 },
  },
  drone: {
    base: { damage: 12, cooldown: 400, count: 2, pierce: 0, speed: 3, range: 85, spread: 0, area: 18, duration: 0 },
    levels: [{ count: 1 }, { damage: 0.35 }, { count: 1 }, { range: 20, damage: 0.35 }],
    evo: { count: 2, damage: 1, range: 25, area: 8 },
  },
  depth: {
    base: { damage: 6, cooldown: 3000, count: 1, pierce: 0, speed: 0, range: 420, spread: 0, area: 60, duration: 2500 },
    levels: [{ count: 1 }, { area: 15, damage: 0.4 }, { count: 1 }, { duration: 800, damage: 0.4 }],
    evo: { area: 40, damage: 1, count: 1 },
  },
  missile: {
    base: { damage: 20, cooldown: 1400, count: 1, pierce: 0, speed: 420, range: 600, spread: 0.6, area: 0, duration: 2200 },
    levels: [{ count: 1 }, { damage: 0.35 }, { count: 1 }, { cooldown: -0.2, count: 1 }],
    evo: { count: 4, damage: 0.5, area: 45 },
  },
  lightning: {
    base: { damage: 30, cooldown: 2200, count: 2, pierce: 0, speed: 0, range: 520, spread: 0, area: 30, duration: 0 },
    levels: [{ count: 1 }, { damage: 0.35 }, { count: 1 }, { damage: 0.35, area: 15 }],
    evo: { count: 3, damage: 1, area: 30, cooldown: -0.45 },
  },
};

function applyDelta(p: WeaponParams, d: Partial<Record<keyof WeaponParams, number>>): void {
  for (const [k, v] of Object.entries(d) as [keyof WeaponParams, number][]) {
    if (k === 'damage') p.damage *= 1 + v;
    else if (k === 'cooldown') p.cooldown *= 1 + v;
    else p[k] += v;
  }
}

export function weaponParams(id: WeaponId, level: number, evolved: boolean): WeaponParams {
  const t = TABLE[id];
  const p = { ...t.base };
  for (let i = 0; i < Math.min(level - 1, t.levels.length); i++) applyDelta(p, t.levels[i]);
  if (evolved) applyDelta(p, t.evo);
  return p;
}

/** Hull base stats (movement, HP) mirror the existing ships.ts templates. */
export interface PassiveEffect {
  might: number;
  cooldown: number;
  area: number;
  amount: number;
  speed: number;
  maxHp: number;
  armor: number;
  magnet: number;
  crit: number;
  regen: number;
  xp: number;
  evasion: number;
}

export function passiveEffects(passives: { id: PassiveId; level: number }[]): PassiveEffect {
  const e: PassiveEffect = {
    might: 1,
    cooldown: 1,
    area: 1,
    amount: 0,
    speed: 1,
    maxHp: 1,
    armor: 0,
    magnet: 1,
    crit: 0.05,
    regen: 0,
    xp: 1,
    evasion: 0,
  };
  for (const p of passives) {
    const l = p.level;
    switch (p.id) {
      case 'firepower':
        e.might += 0.1 * l;
        break;
      case 'reload':
        e.cooldown *= 1 - 0.08 * l;
        break;
      case 'armor':
        e.maxHp += 0.12 * l;
        e.armor += l;
        break;
      case 'engine':
        e.speed += 0.07 * l;
        e.evasion += 0.03 * l;
        break;
      case 'magnet':
        e.magnet += 0.3 * l;
        break;
      case 'radar':
        e.area += 0.1 * l;
        break;
      case 'luck':
        e.crit += 0.05 * l;
        e.xp += 0.08 * l;
        break;
      case 'repair':
        e.regen += 0.35 * l;
        break;
      case 'ammo':
        e.amount += l >= 5 ? 2 : l >= 2 ? 1 : 0;
        break;
    }
  }
  return e;
}

// ---------------------------------------------------------------------------
// enemies
// ---------------------------------------------------------------------------

export type EnemyKind = 'small' | 'normal' | 'tank' | 'ranged' | 'charger' | 'elite' | 'boss' | 'final';

export const ENEMY_KIND_CODE: Record<EnemyKind, number> = {
  small: 0,
  normal: 1,
  tank: 2,
  ranged: 3,
  charger: 4,
  elite: 5,
  boss: 6,
  final: 7,
};

export interface EnemyArch {
  h: number; // render height in px
  r: number; // collision radius
  hp: number;
  speed: number;
  dmg: number;
  xp: number;
  mass: number; // knockback resistance (higher = heavier)
}

export const ENEMY_ARCH: Record<EnemyKind, EnemyArch> = {
  small: { h: 62, r: 13, hp: 8, speed: 108, dmg: 5, xp: 1, mass: 1 },
  normal: { h: 84, r: 16, hp: 18, speed: 80, dmg: 7, xp: 1, mass: 1.4 },
  tank: { h: 112, r: 22, hp: 52, speed: 52, dmg: 11, xp: 3, mass: 4 },
  ranged: { h: 80, r: 15, hp: 16, speed: 70, dmg: 6, xp: 2, mass: 1.2 },
  charger: { h: 86, r: 16, hp: 24, speed: 76, dmg: 10, xp: 2, mass: 2 },
  elite: { h: 104, r: 22, hp: 90, speed: 86, dmg: 12, xp: 12, mass: 6 },
  boss: { h: 176, r: 34, hp: 380, speed: 54, dmg: 22, xp: 40, mass: 30 },
  final: { h: 220, r: 44, hp: 2600, speed: 64, dmg: 40, xp: 0, mass: 99 },
};

export type EliteModifier = 'swift' | 'shielded' | 'splitting' | 'explosive';
export const MODIFIERS: EliteModifier[] = ['swift', 'shielded', 'splitting', 'explosive'];
export const MOD_BIT: Record<EliteModifier, number> = { swift: 1, shielded: 2, splitting: 4, explosive: 8 };

// ---------------------------------------------------------------------------
// cards
// ---------------------------------------------------------------------------

export type CardKind = 'weapon' | 'passive' | 'evo' | 'heal' | 'gold';

export interface Card {
  kind: CardKind;
  id: string;
  /** level the item will be at after picking (1 = new) */
  level: number;
}

export interface Loadout {
  weapons: { id: WeaponId; level: number; evolved: boolean }[];
  passives: { id: PassiveId; level: number }[];
}

export function evolutionsReady(l: Loadout): WeaponId[] {
  return l.weapons
    .filter(
      (w) =>
        !w.evolved &&
        w.level >= WEAPON_MAX_LEVEL &&
        l.passives.some((p) => p.id === EVOLUTION_PAIR[w.id])
    )
    .map((w) => w.id);
}

/** Weighted level-up roll. Owned items are favoured to keep builds coherent. */
export function rollCards(l: Loadout, mainWeapon: MainWeaponId, rng: () => number, count = 3): Card[] {
  const pool: { card: Card; w: number }[] = [];

  for (const w of l.weapons) {
    if (w.level < WEAPON_MAX_LEVEL) pool.push({ card: { kind: 'weapon', id: w.id, level: w.level + 1 }, w: 3 });
  }
  if (l.weapons.length < MAX_WEAPONS) {
    for (const id of SUB_WEAPONS) {
      if (!l.weapons.some((w) => w.id === id)) pool.push({ card: { kind: 'weapon', id, level: 1 }, w: 1.6 });
    }
  }
  if (!l.weapons.some((w) => w.id === mainWeapon) && l.weapons.length < MAX_WEAPONS) {
    pool.push({ card: { kind: 'weapon', id: mainWeapon, level: 1 }, w: 3 });
  }
  for (const p of l.passives) {
    if (p.level < PASSIVE_MAX_LEVEL) pool.push({ card: { kind: 'passive', id: p.id, level: p.level + 1 }, w: 2.2 });
  }
  if (l.passives.length < MAX_PASSIVES) {
    for (const id of PASSIVES) {
      if (!l.passives.some((p) => p.id === id)) {
        // nudge towards passives that unlock an evolution for an owned weapon
        const pairs = l.weapons.some((w) => EVOLUTION_PAIR[w.id] === id);
        pool.push({ card: { kind: 'passive', id, level: 1 }, w: pairs ? 2.4 : 1.2 });
      }
    }
  }

  const out: Card[] = [];
  while (out.length < count && pool.length > 0) {
    const total = pool.reduce((s, p) => s + p.w, 0);
    let r = rng() * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx++) {
      r -= pool[idx].w;
      if (r <= 0) break;
    }
    out.push(pool[idx].card);
    pool.splice(idx, 1);
  }
  // Fully built: offer filler cards so the panel never runs dry.
  if (out.length < count) out.push({ kind: 'heal', id: 'heal', level: 0 });
  if (out.length < count) out.push({ kind: 'gold', id: 'gold', level: 0 });
  return out;
}

export function applyCard(l: Loadout, c: Card): void {
  if (c.kind === 'weapon') {
    const w = l.weapons.find((x) => x.id === c.id);
    if (w) w.level = Math.min(WEAPON_MAX_LEVEL, w.level + 1);
    else if (l.weapons.length < MAX_WEAPONS) l.weapons.push({ id: c.id as WeaponId, level: 1, evolved: false });
  } else if (c.kind === 'passive') {
    const p = l.passives.find((x) => x.id === c.id);
    if (p) p.level = Math.min(PASSIVE_MAX_LEVEL, p.level + 1);
    else if (l.passives.length < MAX_PASSIVES) l.passives.push({ id: c.id as PassiveId, level: 1 });
  } else if (c.kind === 'evo') {
    const w = l.weapons.find((x) => x.id === c.id);
    if (w) w.evolved = true;
  }
}

/** XP needed to go from `level` to `level + 1` (team-shared pool). */
export function xpForLevel(level: number, players: number): number {
  const base = level < 20 ? 5 + (level - 1) * 3.2 : 66 + (level - 20) * 6;
  return Math.round(base * (1 + 0.3 * (players - 1)));
}

// Integer codes used by snapshots ------------------------------------------

export const PROJ_CODE = {
  bullet: 0,
  torpedo: 1,
  shell: 2,
  plane: 3,
  missile: 4,
  laser: 5,
  rainbow: 6,
} as const;
export type ProjType = keyof typeof PROJ_CODE;

export const PICKUP_CODE = {
  gem: 0,
  gemMid: 1,
  gemBig: 2,
  heal: 3,
  magnet: 4,
  bomb: 5,
  chest: 6,
  coin: 7,
} as const;
export type PickupKind = keyof typeof PICKUP_CODE;

export const WEAPON_ICON: Record<WeaponId, string> = {
  torpedo: '🌀',
  rapid: '🔫',
  salvo: '💥',
  planes: '✈',
  aa: '🛡',
  drone: '🛰',
  depth: '💣',
  missile: '🚀',
  lightning: '⚡',
};

export const PASSIVE_ICON: Record<PassiveId, string> = {
  firepower: '🔥',
  reload: '⏱',
  armor: '🧱',
  engine: '⚙',
  magnet: '🧲',
  radar: '📡',
  luck: '🍀',
  repair: '🔧',
  ammo: '📦',
};
