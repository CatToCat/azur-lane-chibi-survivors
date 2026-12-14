/**
 * Fleet Tech Research (Naval Institute) & Ship Unlock Track.
 *
 * Tech Points are earned from battles (kills, survival time, flagship defeats)
 * and spent on permanent account-wide bonuses.
 */

import { getSave, patch, type SaveData } from './save';

export interface TechNode {
  id: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  nameKey: string;
  descKey: string;
}

export const TECH_NODES: TechNode[] = [
  {
    id: 'hull_reinforce',
    maxLevel: 5,
    baseCost: 80,
    costStep: 60,
    nameKey: 'techHull',
    descKey: 'techHullDesc',
  },
  {
    id: 'engine_tune',
    maxLevel: 5,
    baseCost: 70,
    costStep: 50,
    nameKey: 'techEngine',
    descKey: 'techEngineDesc',
  },
  {
    id: 'powder_formula',
    maxLevel: 5,
    baseCost: 100,
    costStep: 80,
    nameKey: 'techPowder',
    descKey: 'techPowderDesc',
  },
  {
    id: 'mag_sweep',
    maxLevel: 5,
    baseCost: 60,
    costStep: 40,
    nameKey: 'techMag',
    descKey: 'techMagDesc',
  },
  {
    id: 'tactical_reroll',
    maxLevel: 5,
    baseCost: 120,
    costStep: 100,
    nameKey: 'techReroll',
    descKey: 'techRerollDesc',
  },
];

export interface TechBonus {
  hpMult: number;
  speedMult: number;
  dmgMult: number;
  magnetMult: number;
  rerolls: number;
}

export function getTechLevel(id: string): number {
  const save = getSave() as any;
  return save.tech?.[id] ?? 0;
}

export function getTechPoints(): number {
  const save = getSave() as any;
  return save.techPoints ?? 0;
}

export function getTechNodeCost(node: TechNode, curLevel: number): number {
  return node.baseCost + curLevel * node.costStep;
}

export function buyTechUpgrade(nodeId: string): boolean {
  const node = TECH_NODES.find((n) => n.id === nodeId);
  if (!node) return false;

  const save = getSave() as any;
  const curLevel = save.tech?.[nodeId] ?? 0;
  if (curLevel >= node.maxLevel) return false;

  const cost = getTechNodeCost(node, curLevel);
  if ((save.techPoints ?? 0) < cost) return false;

  patch((data: any) => {
    data.techPoints = (data.techPoints ?? 0) - cost;
    if (!data.tech) data.tech = {};
    data.tech[nodeId] = curLevel + 1;
  });

  return true;
}

export function resetTechTree(): void {
  const save = getSave() as any;
  let refunded = 0;

  for (const node of TECH_NODES) {
    const lvl = save.tech?.[node.id] ?? 0;
    for (let i = 0; i < lvl; i++) {
      refunded += getTechNodeCost(node, i);
    }
  }

  patch((data: any) => {
    data.techPoints = (data.techPoints ?? 0) + refunded;
    data.tech = {};
  });
}

export function getTechBonus(): TechBonus {
  const hpLvl = getTechLevel('hull_reinforce');
  const spdLvl = getTechLevel('engine_tune');
  const dmgLvl = getTechLevel('powder_formula');
  const magLvl = getTechLevel('mag_sweep');
  const rerollLvl = getTechLevel('tactical_reroll');

  return {
    hpMult: 1 + hpLvl * 0.08,
    speedMult: 1 + spdLvl * 0.04,
    dmgMult: 1 + dmgLvl * 0.06,
    magnetMult: 1 + magLvl * 0.15,
    rerolls: rerollLvl,
  };
}

/** Starters available immediately. */
const DEFAULT_UNLOCKED = new Set(['laffey', 'javelin', 'ayanami', 'z23']);

export interface UnlockRule {
  id: string;
  name: string;
  conditionKey: string;
  check: (save: SaveData) => boolean;
}

export const UNLOCK_RULES: Record<string, UnlockRule> = {
  belfast: {
    id: 'belfast',
    name: 'Belfast',
    conditionKey: 'unlockBelfast',
    check: (s) => s.totals.bestTime >= 180,
  },
  bismarck: {
    id: 'bismarck',
    name: 'Bismarck',
    conditionKey: 'unlockBismarck',
    check: (s) => s.totals.bestKills >= 60,
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    conditionKey: 'unlockEnterprise',
    check: (s) => s.totals.totalKills >= 200,
  },
  takao: {
    id: 'takao',
    name: 'Takao',
    conditionKey: 'unlockTakao',
    check: (s) => s.totals.runs >= 2,
  },
  taihou: {
    id: 'taihou',
    name: 'Taihou',
    conditionKey: 'unlockTaihou',
    check: (s) => s.totals.bestTime >= 240,
  },
  shinano: {
    id: 'shinano',
    name: 'Shinano',
    conditionKey: 'unlockShinano',
    check: (s) => s.totals.totalKills >= 350,
  },
};

export function isShipUnlocked(id: string): boolean {
  if (DEFAULT_UNLOCKED.has(id)) return true;
  const rule = UNLOCK_RULES[id];
  if (!rule) return true; // Other ships unlocked or fallback
  const save = getSave();
  return rule.check(save);
}
