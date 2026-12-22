/**
 * Difficulty presets and fine-grained tuning knobs.
 *
 * Modelled on the industry pattern (Vampire Survivors curse / Hades heat /
 * Halls of Torment radiance): a handful of named presets, every parameter
 * individually editable, and a reward multiplier that scales with how hard the
 * resulting ruleset is.
 */

export type DifficultyPreset = 'easy' | 'normal' | 'hard' | 'nightmare' | 'custom';

export interface DifficultyParams {
  /** enemy health multiplier */
  enemyHp: number;
  /** enemy contact / bullet damage multiplier */
  enemyDmg: number;
  /** enemy movement speed multiplier */
  enemySpeed: number;
  /** spawn frequency multiplier */
  spawnRate: number;
  /** hard cap on simultaneous enemies */
  maxEnemies: number;
  /** boss & flagship health multiplier */
  bossHp: number;
  /** elite / special wave intensity */
  eliteRate: number;
  /** experience gain multiplier */
  xpGain: number;
  /** player max HP multiplier */
  playerHp: number;
  /** self-revives per player */
  lives: number;
  /** run length in minutes before the final boss; 0 = endless */
  runMinutes: number;
  /** enable ranged (shooting) enemy types */
  ranged: boolean;
  /** seconds a teammate must stand next to a downed ally */
  reviveTime: number;
  /** extra enemy HP per additional co-op player */
  coopScaling: number;
  /** seconds before the card choice auto-picks in co-op */
  pickTimeout: number;
  /** apply Fleet Tech permanent bonuses */
  techBonus: boolean;
  /** floor pickup / chest drop multiplier */
  dropRate: number;
}

export type ParamKey = keyof DifficultyParams;

export const PRESETS: Record<Exclude<DifficultyPreset, 'custom'>, DifficultyParams> = {
  easy: {
    enemyHp: 0.7,
    enemyDmg: 0.6,
    enemySpeed: 0.9,
    spawnRate: 0.75,
    maxEnemies: 110,
    bossHp: 0.7,
    eliteRate: 0.7,
    xpGain: 1.25,
    playerHp: 1.3,
    lives: 2,
    runMinutes: 10,
    ranged: false,
    reviveTime: 2.5,
    coopScaling: 0.4,
    pickTimeout: 25,
    techBonus: true,
    dropRate: 1.4,
  },
  normal: {
    enemyHp: 1,
    enemyDmg: 1,
    enemySpeed: 1,
    spawnRate: 1,
    maxEnemies: 160,
    bossHp: 1,
    eliteRate: 1,
    xpGain: 1,
    playerHp: 1,
    lives: 1,
    runMinutes: 15,
    ranged: true,
    reviveTime: 4,
    coopScaling: 0.6,
    pickTimeout: 20,
    techBonus: true,
    dropRate: 1,
  },
  hard: {
    enemyHp: 1.5,
    enemyDmg: 1.4,
    enemySpeed: 1.1,
    spawnRate: 1.35,
    maxEnemies: 200,
    bossHp: 1.5,
    eliteRate: 1.4,
    xpGain: 0.9,
    playerHp: 0.9,
    lives: 0,
    runMinutes: 20,
    ranged: true,
    reviveTime: 5,
    coopScaling: 0.75,
    pickTimeout: 15,
    techBonus: true,
    dropRate: 0.85,
  },
  nightmare: {
    enemyHp: 2.3,
    enemyDmg: 2,
    enemySpeed: 1.2,
    spawnRate: 1.8,
    maxEnemies: 260,
    bossHp: 2.2,
    eliteRate: 1.8,
    xpGain: 0.8,
    playerHp: 0.8,
    lives: 0,
    runMinutes: 30,
    ranged: true,
    reviveTime: 7,
    coopScaling: 0.9,
    pickTimeout: 12,
    techBonus: true,
    dropRate: 0.7,
  },
};

export type ParamFormat = 'mult' | 'int' | 'minutes' | 'bool' | 'seconds';

export interface ParamSpec {
  key: ParamKey;
  min: number;
  max: number;
  step: number;
  format: ParamFormat;
  /** true when larger values make the game easier */
  easier?: boolean;
}

/** Ordered list driving the settings UI. */
export const PARAM_SPECS: ParamSpec[] = [
  { key: 'enemyHp', min: 0.3, max: 4, step: 0.1, format: 'mult' },
  { key: 'enemyDmg', min: 0.3, max: 4, step: 0.1, format: 'mult' },
  { key: 'enemySpeed', min: 0.6, max: 1.8, step: 0.05, format: 'mult' },
  { key: 'spawnRate', min: 0.4, max: 3, step: 0.05, format: 'mult' },
  { key: 'maxEnemies', min: 60, max: 300, step: 10, format: 'int' },
  { key: 'bossHp', min: 0.3, max: 4, step: 0.1, format: 'mult' },
  { key: 'eliteRate', min: 0.3, max: 3, step: 0.1, format: 'mult' },
  { key: 'ranged', min: 0, max: 1, step: 1, format: 'bool' },
  { key: 'runMinutes', min: 0, max: 30, step: 5, format: 'minutes' },
  { key: 'xpGain', min: 0.5, max: 2.5, step: 0.05, format: 'mult', easier: true },
  { key: 'playerHp', min: 0.4, max: 2.5, step: 0.1, format: 'mult', easier: true },
  { key: 'lives', min: 0, max: 5, step: 1, format: 'int', easier: true },
  { key: 'dropRate', min: 0.3, max: 3, step: 0.1, format: 'mult', easier: true },
  { key: 'techBonus', min: 0, max: 1, step: 1, format: 'bool', easier: true },
  { key: 'reviveTime', min: 1, max: 10, step: 0.5, format: 'seconds' },
  { key: 'coopScaling', min: 0, max: 1.5, step: 0.05, format: 'mult' },
  { key: 'pickTimeout', min: 5, max: 60, step: 5, format: 'seconds' },
];

export const PRESET_ORDER: DifficultyPreset[] = ['easy', 'normal', 'hard', 'nightmare', 'custom'];

export function presetParams(preset: DifficultyPreset, custom?: Partial<DifficultyParams>): DifficultyParams {
  if (preset === 'custom') return { ...PRESETS.normal, ...(custom ?? {}) };
  return { ...PRESETS[preset] };
}

/** Clamp + snap a single value to its spec. */
export function clampParam(spec: ParamSpec, value: number): number {
  const v = Math.min(spec.max, Math.max(spec.min, value));
  const snapped = Math.round(v / spec.step) * spec.step;
  return Math.round(snapped * 1000) / 1000;
}

/** Sanitise incoming params (from save data or the network). */
export function sanitize(p: Partial<DifficultyParams> | undefined): DifficultyParams {
  const base = { ...PRESETS.normal, ...(p ?? {}) } as DifficultyParams;
  for (const spec of PARAM_SPECS) {
    const raw = base[spec.key] as unknown;
    if (spec.format === 'bool') {
      (base as unknown as Record<string, unknown>)[spec.key] = !!raw;
    } else {
      const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : (PRESETS.normal[spec.key] as number);
      (base as unknown as Record<string, unknown>)[spec.key] = clampParam(spec, n);
    }
  }
  return base;
}

/**
 * Score the ruleset: >1 is harder than Normal and yields more Tech Points.
 */
export function rewardMultiplier(d: DifficultyParams): number {
  const harder =
    Math.pow(d.enemyHp, 0.5) *
    Math.pow(d.enemyDmg, 0.4) *
    Math.pow(d.spawnRate, 0.4) *
    Math.pow(d.enemySpeed, 0.8) *
    Math.pow(d.bossHp, 0.2) *
    Math.pow(d.eliteRate, 0.2) *
    (d.ranged ? 1.05 : 0.95);
  const easier =
    Math.pow(d.xpGain, 0.5) *
    Math.pow(d.playerHp, 0.5) *
    Math.pow(d.dropRate, 0.3) *
    (1 + d.lives * 0.12) *
    (d.techBonus ? 1.1 : 0.9);
  const v = (harder / easier) * (1 / ((1 * 1.05) / (1.12 * 1.1)));
  return Math.round(Math.min(4, Math.max(0.25, v)) * 100) / 100;
}

export function formatParam(spec: ParamSpec, value: number | boolean, onLabel: string, offLabel: string, endless: string): string {
  switch (spec.format) {
    case 'bool':
      return value ? onLabel : offLabel;
    case 'mult':
      return `×${(value as number).toFixed(2).replace(/0$/, '')}`;
    case 'int':
      return `${value}`;
    case 'minutes':
      return (value as number) === 0 ? endless : `${value}:00`;
    case 'seconds':
      return `${(value as number).toFixed(1).replace(/\.0$/, '')}s`;
  }
}
