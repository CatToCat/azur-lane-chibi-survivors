/**
 * Wave Director and enemy modifiers.
 *
 * Implements rhythmic pacing (peaks, valleys, swarms, elites, boss events)
 * to keep runs dynamic instead of a flat linear difficulty ramp.
 */

export type EliteModifier = 'swift' | 'shielded' | 'splitting' | 'explosive';

export interface WaveEvent {
  at: number; // seconds into run
  type: 'swarm' | 'elite' | 'boss' | 'pincer';
  duration?: number;
  count?: number;
  modifier?: EliteModifier;
  label?: string;
}

export const SCRIPTED_EVENTS: WaveEvent[] = [
  // 00:30 Swarm Rush 1
  { at: 30, type: 'swarm', duration: 10, count: 24, label: 'SWARM INCOMING' },

  // 00:45 First Flagship Boss
  { at: 45, type: 'boss', label: 'FLAGSHIP DETECTED' },

  // 01:10 Elite Vanguard: Shielded Captain
  { at: 70, type: 'elite', modifier: 'shielded', label: 'ELITE VANGUARD' },

  // 01:30 Pincer Wave: enemies converge from two sides
  { at: 90, type: 'pincer', duration: 12, count: 28, label: 'PINCER ATTACK' },

  // 01:50 Elite Swift Raider
  { at: 110, type: 'elite', modifier: 'swift', label: 'ELITE RAIDER' },

  // 02:15 Swarm Rush 2
  { at: 135, type: 'swarm', duration: 12, count: 35, label: 'MASSIVE SWARM' },

  // 02:30 Second Flagship Boss (with Splitting Modifier)
  { at: 150, type: 'boss', modifier: 'splitting', label: 'SUPER FLAGSHIP' },

  // 03:00 Explosive Elite
  { at: 180, type: 'elite', modifier: 'explosive', label: 'EXPLOSIVE ELITE' },

  // 03:30 Armored Line
  { at: 210, type: 'pincer', duration: 15, count: 40, label: 'BATTLE FLEET' },

  // 04:00 Third Flagship Boss
  { at: 240, type: 'boss', modifier: 'shielded', label: 'ARMORED FLAGSHIP' },
];

export interface EliteInfo {
  modifier: EliteModifier;
  color: number;
  hex: string;
  name: string;
}

export const MODIFIER_INFO: Record<EliteModifier, EliteInfo> = {
  swift: { modifier: 'swift', color: 0xffe24a, hex: '#ffe24a', name: 'Swift' },
  shielded: { modifier: 'shielded', color: 0x4fd1ff, hex: '#4fd1ff', name: 'Shielded' },
  splitting: { modifier: 'splitting', color: 0xc462ff, hex: '#c462ff', name: 'Splitting' },
  explosive: { modifier: 'explosive', color: 0xff4f4f, hex: '#ff4f4f', name: 'Explosive' },
};
