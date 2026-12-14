/**
 * Stage Select & Environmental Hazards.
 */

export type StageId = 'solomon' | 'mirror' | 'arctic';

export interface StageDef {
  id: StageId;
  nameKey: string;
  descKey: string;
  icon: string;
  floorTexture: string;
  accentColor: number;
  hex: string;
}

export const STAGES: StageDef[] = [
  {
    id: 'solomon',
    nameKey: 'stageSolomon',
    descKey: 'stageSolomonDesc',
    icon: '🌊',
    floorTexture: 'px_floor_tile',
    accentColor: 0x4fd1ff,
    hex: '#4fd1ff',
  },
  {
    id: 'mirror',
    nameKey: 'stageMirror',
    descKey: 'stageMirrorDesc',
    icon: '⚡',
    floorTexture: 'px_floor_mirror',
    accentColor: 0xff3b6f,
    hex: '#ff3b6f',
  },
  {
    id: 'arctic',
    nameKey: 'stageArctic',
    descKey: 'stageArcticDesc',
    icon: '❄',
    floorTexture: 'px_floor_arctic',
    accentColor: 0x8fe3ff,
    hex: '#8fe3ff',
  },
];

export function getStage(id: StageId): StageDef {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}
