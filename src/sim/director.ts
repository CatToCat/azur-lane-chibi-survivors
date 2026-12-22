/**
 * Wave director and enemy AI.
 *
 * Pacing follows the genre template: a continuous spawn rate that ramps with
 * time, punctuated by swarms, encirclement rings, elite captains, a flagship
 * boss every two minutes and a final "Siren Arbiter" when the run timer ends.
 */

import { ENEMY_ARCH, MOD_BIT, MODIFIERS, type EliteModifier, type EnemyKind } from './content';
import { clamp, type Sim } from './sim';
import { WORLD_H, WORLD_W, type Enemy } from './types';
import { killEnemy } from './combat';

const SPRITE_COUNT = 32;

function enemyCap(sim: Sim): number {
  return sim.d.maxEnemies;
}

/** Time-scaled toughness: grows ~linearly, then faster past 10 minutes. */
function hpScale(sim: Sim): number {
  const m = sim.time / 60;
  const curve = 1 + m * 0.75 + Math.max(0, m - 10) * 0.8;
  const coop = 1 + sim.d.coopScaling * (sim.players.filter((p) => p.connected).length - 1);
  return curve * sim.d.enemyHp * coop;
}

function speedScale(sim: Sim): number {
  return (1 + Math.min(0.5, sim.time / 900)) * sim.d.enemySpeed;
}

export function spawnPointNear(sim: Sim, x: number, y: number): { x: number; y: number } {
  const a = sim.rng.next() * Math.PI * 2;
  const r = sim.rng.range(620, 760);
  return {
    x: clamp(x + Math.cos(a) * r, 30, WORLD_W - 30),
    y: clamp(y + Math.sin(a) * r, 50, WORLD_H - 20),
  };
}

export function spawnEnemy(
  sim: Sim,
  kind: EnemyKind,
  at?: { x: number; y: number },
  mods: EliteModifier[] = []
): Enemy | null {
  if (sim.enemies.length >= enemyCap(sim) && kind !== 'boss' && kind !== 'final' && kind !== 'elite') return null;
  const anchor = sim.rng.pick(sim.alivePlayers().length ? sim.alivePlayers() : sim.players);
  if (!anchor) return null;
  const p = at ?? spawnPointNear(sim, anchor.x, anchor.y);
  const a = ENEMY_ARCH[kind];
  const isBoss = kind === 'boss' || kind === 'final';
  const hp = a.hp * hpScale(sim) * (isBoss ? sim.d.bossHp * (1 + sim.dir.bossCount * 0.35) : 1);
  let mod = 0;
  for (const m of mods) mod |= MOD_BIT[m];

  const e: Enemy = {
    id: sim.nextId++,
    kind,
    sprite: sim.rng.int(0, SPRITE_COUNT - 1),
    x: p.x,
    y: p.y,
    vx: 0,
    vy: 0,
    r: a.r,
    hp,
    maxHp: hp,
    speed: a.speed * speedScale(sim) * (mod & MOD_BIT.swift ? 1.6 : 1),
    dmg: a.dmg * (1 + sim.time / 600),
    xp: a.xp,
    mass: a.mass,
    mod,
    shield: mod & MOD_BIT.shielded ? hp * 0.6 : 0,
    flash: 0,
    enraged: false,
    t1: kind === 'ranged' ? sim.rng.range(1.5, 3) : isBoss ? 3.5 : sim.rng.range(2, 4),
    t2: 0,
    dx: 0,
    dy: 0,
    frozen: 0,
  };
  sim.enemies.push(e);
  return e;
}

function pickKind(sim: Sim): EnemyKind {
  const t = sim.time;
  const r = sim.rng.next();
  if (t < 30) return r < 0.85 ? 'small' : 'normal';
  if (t < 90) return r < 0.45 ? 'small' : r < 0.85 ? 'normal' : 'tank';
  const ranged = sim.d.ranged && t > 120 ? 0.12 : 0;
  const charger = t > 180 ? 0.1 : 0;
  if (r < ranged) return 'ranged';
  if (r < ranged + charger) return 'charger';
  const rest = sim.rng.next();
  return rest < 0.3 ? 'small' : rest < 0.72 ? 'normal' : 'tank';
}

export function directorTick(sim: Sim, dt: number): void {
  const dir = sim.dir;
  const d = sim.d;
  const t = sim.time;
  const coop = sim.players.filter((p) => p.connected).length;

  // --- continuous trickle ----------------------------------------------------
  const interval = Math.max(0.12, 0.8 - t * 0.0035) / d.spawnRate / (1 + 0.25 * (coop - 1));
  dir.spawnT -= dt;
  if (dir.spawnT <= 0) {
    dir.spawnT = interval;
    const batch = 1 + Math.floor(t / 150);
    for (let i = 0; i < batch; i++) spawnEnemy(sim, pickKind(sim));
  }

  // --- swarm rush ------------------------------------------------------------
  if (t >= dir.nextSwarm) {
    dir.nextSwarm = t + sim.rng.range(55, 75);
    sim.events.push({ e: 'banner', k: 'swarmWarning' });
    sim.events.push({ e: 'sfx', n: 'boss' });
    const count = Math.round((20 + t / 12) * d.eliteRate);
    const target = sim.rng.pick(sim.alivePlayers());
    if (target) {
      const a = sim.rng.next() * Math.PI * 2;
      const cx = target.x + Math.cos(a) * 700;
      const cy = target.y + Math.sin(a) * 700;
      for (let i = 0; i < count; i++) {
        const e = spawnEnemy(sim, 'small', {
          x: clamp(cx + sim.rng.range(-120, 120), 30, WORLD_W - 30),
          y: clamp(cy + sim.rng.range(-120, 120), 50, WORLD_H - 20),
        });
        if (e) e.speed *= 1.3;
      }
    }
  }

  // --- encirclement ring (Vampire Survivors "wall" event) ---------------------
  if (t >= dir.nextRing) {
    dir.nextRing = t + sim.rng.range(100, 140);
    const target = sim.rng.pick(sim.alivePlayers());
    if (target) {
      sim.events.push({ e: 'banner', k: 'ringWarning' });
      const n = Math.round(36 * Math.min(2, d.eliteRate));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        spawnEnemy(sim, i % 3 === 0 ? 'tank' : 'normal', {
          x: clamp(target.x + Math.cos(a) * 560, 30, WORLD_W - 30),
          y: clamp(target.y + Math.sin(a) * 560, 50, WORLD_H - 20),
        });
      }
    }
  }

  // --- elite captain ---------------------------------------------------------
  if (t >= dir.nextElite) {
    dir.nextElite = t + sim.rng.range(50, 70) / d.eliteRate;
    const mods: EliteModifier[] = [sim.rng.pick(MODIFIERS)];
    if (t > 420 && sim.rng.next() < 0.5) mods.push(sim.rng.pick(MODIFIERS));
    const e = spawnEnemy(sim, 'elite', undefined, mods);
    if (e) sim.events.push({ e: 'banner', k: 'eliteWarning', v: { mod: mods[0] } });
  }

  // --- flagship boss ---------------------------------------------------------
  const runEnd = d.runMinutes * 60;
  if (t >= dir.nextBoss && (runEnd === 0 || t < runEnd - 20)) {
    dir.nextBoss = t + 120;
    const mods: EliteModifier[] = dir.bossCount > 0 ? [MODIFIERS[dir.bossCount % MODIFIERS.length]] : [];
    spawnEnemy(sim, 'boss', undefined, mods);
    dir.bossCount += 1;
    sim.events.push({ e: 'banner', k: 'bossWarning' });
    sim.events.push({ e: 'sfx', n: 'boss' });
  }

  // --- final boss: the run's win condition -----------------------------------
  if (runEnd > 0 && t >= runEnd && !dir.finalSpawned) {
    dir.finalSpawned = true;
    spawnEnemy(sim, 'final');
    sim.events.push({ e: 'banner', k: 'finalWarning' });
    sim.events.push({ e: 'sfx', n: 'boss' });
    sim.events.push({ e: 'flash', c: 0xff2244 });
  }

  // --- stage hazards ---------------------------------------------------------
  if (sim.cfg.stageId === 'solomon') {
    if (!dir.storm && t >= 90) {
      dir.storm = true;
      dir.nextBolt = t + 12;
      sim.events.push({ e: 'banner', k: 'stormWarning' });
    }
    if (dir.storm && t >= dir.nextBolt) {
      // Lightning strikes near a random player: telegraphed hazard for both sides.
      dir.nextBolt = t + sim.rng.range(6, 11);
      const p = sim.rng.pick(sim.alivePlayers());
      if (p) {
        const x = p.x + sim.rng.range(-300, 300);
        const y = p.y + sim.rng.range(-220, 220);
        sim.zones.push({ id: sim.nextId++, owner: -2, x, y, r: 90, ttl: 1.1, dmg: 0, tick: 0 });
      }
    }
  } else if (sim.cfg.stageId === 'mirror' && t >= dir.nextEmp) {
    dir.nextEmp = t + 18;
    sim.events.push({ e: 'banner', k: 'empWarning' });
    sim.events.push({ e: 'sfx', n: 'explosion' });
    for (const p of sim.alivePlayers()) {
      sim.events.push({ e: 'blast', x: p.x, y: p.y - 20, r: 360, c: 0x4fd1ff });
      for (const e of sim.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < 360) {
          e.frozen = 1.2;
          e.hp -= 28 * (1 + t / 120);
          e.flash = 0.08;
        }
      }
    }
  }
}

// -----------------------------------------------------------------------------
// enemy behaviour
// -----------------------------------------------------------------------------

export function enemiesTick(sim: Sim, dt: number): void {
  const dead: Enemy[] = [];
  for (const e of sim.enemies) {
    if (e.hp <= 0) {
      dead.push(e);
      continue;
    }
    e.flash = Math.max(0, e.flash - dt);
    const target = sim.nearestPlayer(e.x, e.y);

    // recycle far-away stragglers in front of the team (keeps pressure up)
    if (target && e.kind !== 'boss' && e.kind !== 'final' && e.kind !== 'elite') {
      const far = (target.x - e.x) ** 2 + (target.y - e.y) ** 2 > 1300 * 1300;
      if (far) {
        const p = spawnPointNear(sim, target.x, target.y);
        e.x = p.x;
        e.y = p.y;
      }
    }

    let mx = 0;
    let my = 0;
    if (target && e.frozen <= 0) {
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const len = Math.hypot(dx, dy) || 1;
      mx = dx / len;
      my = dy / len;

      if (e.kind === 'ranged') {
        // kite: keep ~260px distance, shoot periodically
        if (len < 230) {
          mx = -mx;
          my = -my;
        } else if (len < 320) {
          mx *= 0.15;
          my *= 0.15;
        }
        e.t1 -= dt;
        if (e.t1 <= 0 && len < 520) {
          e.t1 = 2.6;
          fireEnemyBullet(sim, e, Math.atan2(dy, dx), 210, e.dmg);
        }
      } else if (e.kind === 'charger') {
        if (e.t2 > 0) {
          e.t2 -= dt;
          mx = e.dx * 3.2;
          my = e.dy * 3.2;
        } else {
          e.t1 -= dt;
          if (e.t1 < 0.5) {
            mx = 0;
            my = 0; // wind-up telegraph (renderer shakes the sprite)
          }
          if (e.t1 <= 0 && len < 480) {
            e.t1 = 3.5;
            e.t2 = 0.55;
            e.dx = dx / len;
            e.dy = dy / len;
          }
        }
      } else if (e.kind === 'boss' || e.kind === 'final') {
        bossTick(sim, e, dt, Math.atan2(dy, dx));
      } else if (e.mod & MOD_BIT.swift) {
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.t1 = 3;
          e.vx += mx * 420;
          e.vy += my * 420;
        }
      }
    }
    e.frozen = Math.max(0, e.frozen - dt);

    e.x += (mx * e.speed + e.vx) * dt;
    e.y += (my * e.speed + e.vy) * dt;
    const damp = Math.exp(-dt * 8);
    e.vx *= damp;
    e.vy *= damp;
    if (sim.obstacles.length) sim.pushOutOfObstacles(e, e.r);
    e.x = clamp(e.x, 10, WORLD_W - 10);
    e.y = clamp(e.y, 30, WORLD_H - 5);
  }

  separate(sim);

  // contact damage
  for (const p of sim.players) {
    if (!p.alive || !p.connected || p.invuln > 0) continue;
    sim.grid.query(p.x, p.y, 60, (e) => {
      if (e.hp <= 0) return;
      const rr = e.r + 14;
      if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < rr * rr) sim.hurtPlayer(p, e.dmg);
    });
  }

  for (const e of dead) killEnemy(sim, e, -1);
}

/** Cheap soft-body separation so hordes form readable blobs, not a single pixel. */
function separate(sim: Sim): void {
  sim.rebuildGrid();
  for (const e of sim.enemies) {
    sim.grid.query(e.x, e.y, e.r * 2, (o) => {
      if (o.id <= e.id) return;
      const dx = o.x - e.x;
      const dy = o.y - e.y;
      const min = (e.r + o.r) * 0.8;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) return;
      const d = Math.sqrt(d2);
      const push = (min - d) * 0.5;
      const nx = dx / d;
      const ny = dy / d;
      const total = e.mass + o.mass;
      e.x -= nx * push * (o.mass / total);
      e.y -= ny * push * (o.mass / total);
      o.x += nx * push * (e.mass / total);
      o.y += ny * push * (e.mass / total);
    });
  }
}

export function fireEnemyBullet(sim: Sim, e: Enemy, angle: number, speed: number, dmg: number): void {
  if (sim.ebullets.length > 260) return;
  sim.ebullets.push({
    id: sim.nextId++,
    x: e.x,
    y: e.y - e.r * 2,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    ttl: 4,
    dmg,
  });
}

function bossTick(sim: Sim, e: Enemy, dt: number, aim: number): void {
  if (!e.enraged && e.hp < e.maxHp * 0.5) {
    e.enraged = true;
    e.speed *= 1.35;
    sim.events.push({ e: 'banner', k: 'enrageWarning' });
    sim.events.push({ e: 'shake', d: 200, i: 0.015 });
    sim.events.push({ e: 'flash', c: 0xdc1e32 });
  }
  e.t1 -= dt;
  if (e.t1 > 0) return;
  const final = e.kind === 'final';
  e.t1 = final ? (e.enraged ? 1.8 : 2.6) : e.enraged ? 3.2 : 4.6;
  sim.events.push({ e: 'sfx', n: 'shoot_shell' });
  const pattern = sim.rng.int(0, final ? 2 : 1);
  const dmg = 12;
  if (pattern === 0) {
    const n = (e.enraged ? 14 : 10) + (final ? 8 : 0);
    for (let i = 0; i < n; i++) fireEnemyBullet(sim, e, aim + (i / n) * Math.PI * 2, 220, dmg);
  } else if (pattern === 1) {
    for (let i = -2; i <= 2; i++) fireEnemyBullet(sim, e, aim + i * 0.16, 290, dmg);
  } else {
    for (let k = 0; k < 3; k++) {
      sim.scheduled.push({
        at: sim.time + k * 0.35,
        fn: (s) => {
          const n = 16;
          for (let i = 0; i < n; i++) fireEnemyBullet(s, e, (i / n) * Math.PI * 2 + k * 0.2, 200, dmg);
        },
      });
    }
  }
  // flagship summons escorts
  if (sim.rng.next() < 0.4) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      spawnEnemy(sim, 'small', { x: e.x + Math.cos(a) * 80, y: e.y + Math.sin(a) * 80 });
    }
  }
}

export function enemyBulletsTick(sim: Sim, dt: number): void {
  const keep = [];
  for (const b of sim.ebullets) {
    b.ttl -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.ttl <= 0) continue;
    let hit = false;
    for (const p of sim.players) {
      if (!p.alive || !p.connected) continue;
      if ((p.x - b.x) ** 2 + (p.y - 36 - b.y) ** 2 < 20 * 20) {
        if (p.invuln <= 0) sim.hurtPlayer(p, b.dmg);
        hit = true;
        break;
      }
    }
    if (!hit) keep.push(b);
  }
  sim.ebullets = keep;
}
