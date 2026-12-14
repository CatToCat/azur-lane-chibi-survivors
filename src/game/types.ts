export interface Chibi {
  id: string;
  name: string;
  file: string;
  w: number;
  h: number;
}

/** Player stats that upgrades modify. Kept plain so it can be saved verbatim. */
export interface Stats {
  damage: number;
  rate: number; // ms between volleys
  shots: number;
  speed: number;
  maxHp: number;
  magnet: number;
  pierce: number;
  crit: number;
  regen: number;
  splashRadius: number;
  homing: boolean;
  evasion: number; // 0 to 1
  xpBonus: number; // multiplier e.g. 1.0 to 2.0
  hasAegis: boolean;
  isEvolved: boolean;
}

export const FONT = '"Segoe UI", "Microsoft YaHei", system-ui, sans-serif';

/** Design resolution (960x540, 16:9). All scenes layout on this grid. */
export const VIEW_W = 960;
export const VIEW_H = 540;


/** Palette shared by both scenes (Azur Lane-ish deep blue + cyan accents). */
export const C = {
  bg: 0x05080f,
  panel: 0x0b1524,
  panelHi: 0x14304a,
  line: 0x1d3d5c,
  cyan: 0x4fd1ff,
  cyanSoft: '#8fe3ff',
  text: '#dceeff',
  dim: '#7d9bb5',
  danger: 0xff5d6c,
  gold: '#ffd479',
  xp: 0x7cf0d0,
};
