/**
 * Persistent save: settings, lifetime records and a resumable run snapshot.
 * Stored in localStorage; every failure path degrades to in-memory defaults so
 * private-mode browsers still work.
 */

import { PRESETS, sanitize, type DifficultyParams, type DifficultyPreset } from './difficulty';

const KEY = 'azl-chibi-survivors/v1';
const HISTORY_LIMIT = 12;

export type LocalePref = 'auto' | 'en' | 'zh';

export interface Settings {
  locale: LocalePref;
  shake: boolean;
  sound: boolean;
  music: boolean;
  volume: number; // 0..1
  damageNumbers: boolean;
  reducedFlash: boolean;
  showFps: boolean;
  playerName: string;
  preset: DifficultyPreset;
  custom: DifficultyParams;
}

export interface ShipRecord {
  runs: number;
  bestTime: number;
  bestKills: number;
}

export interface RunRecord {
  at: number;
  ship: string;
  time: number;
  kills: number;
  level: number;
}

/** Single-player resume: serialised Sim (see src/sim/sim.ts). */
export interface Snapshot {
  starterId: string;
  savedAt: number;
  elapsed: number;
  level: number;
  sim: string;
}

export interface SaveData {
  version: 1;
  settings: Settings;
  totals: {
    runs: number;
    bestTime: number;
    bestKills: number;
    totalKills: number;
    totalTime: number;
  };
  ships: Record<string, ShipRecord>;
  history: RunRecord[];
  run: Snapshot | null;
  techPoints: number;
  tech: Record<string, number>;
}

function defaults(): SaveData {
  return {
    version: 1,
    settings: {
      locale: 'auto',
      shake: true,
      sound: true,
      music: true,
      volume: 0.8,
      damageNumbers: true,
      reducedFlash: false,
      showFps: false,
      playerName: '',
      preset: 'normal',
      custom: { ...PRESETS.normal },
    },
    totals: { runs: 0, bestTime: 0, bestKills: 0, totalKills: 0, totalTime: 0 },
    ships: {},
    history: [],
    run: null,
    techPoints: 0,
    tech: {},
  };
}

function storage(): Storage | null {
  try {
    const probe = '__azl_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(): SaveData {
  const store = storage();
  if (!store) return defaults();

  try {
    const raw = store.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = defaults();

    return {
      ...base,
      ...parsed,
      version: 1,
      settings: {
        ...base.settings,
        ...(parsed.settings ?? {}),
        custom: sanitize(parsed.settings?.custom),
      },
      totals: { ...base.totals, ...(parsed.totals ?? {}) },
      ships: { ...(parsed.ships ?? {}) },
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, HISTORY_LIMIT) : [],
      run: parsed.run && typeof (parsed.run as Snapshot).sim === 'string' ? parsed.run : null,
      techPoints: typeof parsed.techPoints === 'number' ? parsed.techPoints : 0,
      tech: typeof parsed.tech === 'object' && parsed.tech ? (parsed.tech as Record<string, number>) : {},
    };
  } catch {
    return defaults();
  }
}

let cache: SaveData | null = null;

export function getSave(): SaveData {
  if (!cache) cache = read();
  return cache;
}

function write(): void {
  const store = storage();
  if (!store || !cache) return;
  try {
    store.setItem(KEY, JSON.stringify(cache));
  } catch {
    // quota exceeded / serialisation failure: keep the in-memory copy
  }
}

export function patch(mutator: (data: SaveData) => void): SaveData {
  const data = getSave();
  mutator(data);
  write();
  return data;
}

export function resetSave(): void {
  cache = defaults();
  write();
}

export function shipRecord(shipId: string): ShipRecord {
  return getSave().ships[shipId] ?? { runs: 0, bestTime: 0, bestKills: 0 };
}

export interface RunResult {
  earned?: number;
  shipId: string;
  time: number;
  kills: number;
  level: number;
  isBestTime: boolean;
  /** difficulty reward multiplier applied to tech points */
  reward?: number;
  victory?: boolean;
  coop?: boolean;
}

/** Records a finished run, clears the resume snapshot, returns whether it set a record. */
export function recordRun(result: RunResult): RunResult {
  const bestBefore = getSave().totals.bestTime;
  const isBestTime = result.time > bestBefore;

  patch((data) => {
    data.totals.runs += 1;
    data.totals.totalKills += result.kills;
    data.totals.totalTime += result.time;
    data.totals.bestTime = Math.max(data.totals.bestTime, result.time);
    data.totals.bestKills = Math.max(data.totals.bestKills, result.kills);

    const ship = data.ships[result.shipId] ?? { runs: 0, bestTime: 0, bestKills: 0 };
    ship.runs += 1;
    ship.bestTime = Math.max(ship.bestTime, result.time);
    ship.bestKills = Math.max(ship.bestKills, result.kills);
    data.ships[result.shipId] = ship;

    // Tech points reward: 1 pt per kill + 1 pt per 2 seconds survived
    const base = result.kills + Math.floor(result.time / 2) + (result.victory ? 300 : 0);
    const earned = Math.round(base * (result.reward ?? 1));
    result.earned = earned;
    data.techPoints = (data.techPoints ?? 0) + earned;

    data.history.unshift({
      at: Date.now(),
      ship: result.shipId,
      time: result.time,
      kills: result.kills,
      level: result.level,
    });
    data.history = data.history.slice(0, HISTORY_LIMIT);

    if (!result.coop) data.run = null;
  });

  return { ...result, isBestTime };
}

export function saveSnapshot(snapshot: Snapshot): void {
  patch((data) => {
    data.run = snapshot;
  });
}

export function clearSnapshot(): void {
  patch((data) => {
    data.run = null;
  });
}

export function formatTime(seconds: number): string {
  const mm = Math.floor(seconds / 60).toString().padStart(2, '0');
  const ss = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

/** The difficulty parameters currently selected in settings. */
export function activeDifficulty(): DifficultyParams {
  const s = getSave().settings;
  return s.preset === 'custom' ? sanitize(s.custom) : { ...PRESETS[s.preset] };
}

export function playerName(): string {
  const n = getSave().settings.playerName.trim();
  return n || 'Commander';
}
