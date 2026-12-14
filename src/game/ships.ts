/**
 * Hull classes, starter roster metadata, and weapon archetypes.
 *
 * Each ship in Azur Lane belongs to a hull classification with distinct combat
 * signatures:
 *   - DD (Destroyer): high speed, short-range spread of oxygen torpedoes.
 *   - CL / CA (Cruiser): rapid sustained fire with armor-piercing penetration.
 *   - BB (Battleship): heavy salvos with explosive splash damage.
 *   - CV (Carrier): launches homing fighter/bomber planes that dive on targets.
 */

export type HullClass = 'DD' | 'CL' | 'BB' | 'CV';

export type WeaponArchetype = 'torpedo' | 'rapid' | 'salvo' | 'planes';

export interface WeaponProfile {
  type: WeaponArchetype;
  damage: number;
  rate: number; // ms between attacks
  shots: number;
  speed: number;
  range: number;
  spread: number;
  pierce: number;
  splashRadius?: number;
  homing?: boolean;
}

export interface ShipProfile {
  id: string;
  hull: HullClass;
  speed: number; // base movement speed
  maxHp: number;
  weapon: WeaponProfile;
}

/** Pre-configured hull templates. */
const TEMPLATES: Record<HullClass, { speed: number; maxHp: number; weapon: WeaponProfile }> = {
  DD: {
    speed: 260,
    maxHp: 85,
    weapon: {
      type: 'torpedo',
      damage: 18,
      rate: 720,
      shots: 3,
      speed: 460,
      range: 420,
      spread: 0.24,
      pierce: 1,
    },
  },
  CL: {
    speed: 235,
    maxHp: 100,
    weapon: {
      type: 'rapid',
      damage: 11,
      rate: 340,
      shots: 1,
      speed: 720,
      range: 520,
      spread: 0.08,
      pierce: 2,
    },
  },
  BB: {
    speed: 200,
    maxHp: 135,
    weapon: {
      type: 'salvo',
      damage: 34,
      rate: 1150,
      shots: 2,
      speed: 560,
      range: 580,
      spread: 0.14,
      pierce: 0,
      splashRadius: 75,
    },
  },
  CV: {
    speed: 215,
    maxHp: 110,
    weapon: {
      type: 'planes',
      damage: 22,
      rate: 960,
      shots: 2,
      speed: 380,
      range: 650,
      spread: 0.35,
      pierce: 0,
      homing: true,
    },
  },
};

/** Class lookup by chibi ship ID (all 32 roster entries). */
export const SHIP_CLASSES: Record<string, HullClass> = {
  // Starters (6 prominent icons)
  laffey: 'DD',
  javelin: 'DD',
  belfast: 'CL',
  takao: 'CL',
  bismarck: 'BB',
  enterprise: 'CV',

  // Destroyers
  ayanami: 'DD',
  z23: 'DD',
  yukikaze: 'DD',
  shimakaze: 'DD',
  tashkent: 'DD',

  // Cruisers
  cleveland: 'CL',
  eugen: 'CL',
  sirius: 'CL',
  atago: 'CL',
  roon: 'CL',
  noshiro: 'CL',
  helena: 'CL',
  san_diego: 'CL',

  // Battleships
  tirpitz: 'BB',
  nagato: 'BB',
  hood: 'BB',
  warspite: 'BB',
  new_jersey: 'BB',
  richelieu: 'BB',
  fdg: 'BB',
  sovetskaya_rossiya: 'BB',

  // Carriers
  taihou: 'CV',
  akagi: 'CV',
  kaga: 'CV',
  shinano: 'CV',
  saratoga: 'CV',
  ark_royal: 'CV',
};

/** Returns the full profile for any ship id, falling back to DD. */
export function getShipProfile(id: string): ShipProfile {
  const hull = SHIP_CLASSES[id] ?? 'DD';
  const tpl = TEMPLATES[hull];
  return {
    id,
    hull,
    speed: tpl.speed,
    maxHp: tpl.maxHp,
    weapon: { ...tpl.weapon },
  };
}

/** Human-readable class badges with color. */
export const HULL_INFO: Record<HullClass, { name: string; color: number; hex: string }> = {
  DD: { name: 'Destroyer', color: 0x4fd1ff, hex: '#4fd1ff' },
  CL: { name: 'Cruiser', color: 0x62e6ac, hex: '#62e6ac' },
  BB: { name: 'Battleship', color: 0xffa44b, hex: '#ffa44b' },
  CV: { name: 'Carrier', color: 0xd885ff, hex: '#d885ff' },
};
