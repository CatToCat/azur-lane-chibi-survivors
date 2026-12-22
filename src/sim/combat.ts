/** Player weapons, projectiles, damage resolution and ultimates. */

import { MOD_BIT, weaponParams, type ProjType, type WeaponId } from './content';
import { spawnEnemy } from './director';
import type { Sim } from './sim';
import { WORLD_H, WORLD_W, type Enemy, type SimPlayer } from './types';

export interface Scheduled {
  at: number;
  fn: (sim: Sim) => void;
}

const MAX_PROJECTILES = 700;
const MUZZLE_Y = 44;

export function scheduledTick(sim: Sim): void {
  if (!sim.scheduled.length) return;
  const due = sim.scheduled.filter((s) => s.at <= sim.time);
  if (!due.length) return;
  sim.scheduled = sim.scheduled.filter((s) => s.at > sim.time);
  for (const s of due) s.fn(sim);
}

function nearestEnemy(sim: Sim, x: number, y: number, range: number): Enemy | null {
  let best: Enemy | null = null;
  let bd = range * range;
  sim.grid.query(x, y, range, (e) => {
    if (e.hp <= 0) return;
    const d = (e.x - x) ** 2 + (e.y - e.r - y) ** 2;
    if (d < bd) {
      bd = d;
      best = e;
    }
  });
  return best;
}

function randomEnemiesInRange(sim: Sim, x: number, y: number, range: number, n: number): Enemy[] {
  const list: Enemy[] = [];
  sim.grid.query(x, y, range, (e) => {
    if (e.hp > 0 && (e.x - x) ** 2 + (e.y - y) ** 2 < range * range) list.push(e);
  });
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(sim.rng.next() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, n);
}

function spawnProj(
  sim: Sim,
  p: SimPlayer,
  weapon: WeaponId,
  type: ProjType,
  angle: number,
  speed: number,
  ttl: number,
  dmg: number,
  pierce: number,
  area: number,
  homing = 0
): void {
  if (sim.projs.length >= MAX_PROJECTILES) return;
  sim.projs.push({
    id: sim.nextId++,
    type,
    owner: p.slot,
    weapon,
    x: p.x,
    y: p.y - MUZZLE_Y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    speed,
    ttl,
    dmg,
    pierce,
    area,
    homing,
    hits: [],
  });
}

export function fireWeapons(sim: Sim, dt: number): void {
  for (const p of sim.players) {
    if (!p.alive || !p.connected) continue;
    const fx = sim.effects(p);
    const might = fx.might * p.tech.dmgMult;
    for (const w of p.loadout.weapons) {
      const cd = (p.cd[w.id] ?? 0) - dt * 1000;
      if (cd > 0) {
        p.cd[w.id] = cd;
        continue;
      }
      const wp = weaponParams(w.id, w.level, w.evolved);
      const fired = fireOne(sim, p, w.id, w.evolved, wp, might, fx.area, fx.amount, dt);
      p.cd[w.id] = fired ? wp.cooldown * fx.cooldown : 90;
    }
  }
}

function fireOne(
  sim: Sim,
  p: SimPlayer,
  id: WeaponId,
  evolved: boolean,
  wp: ReturnType<typeof weaponParams>,
  might: number,
  area: number,
  amount: number,
  _dt: number
): boolean {
  const dmg = wp.damage * might;
  const count = wp.count + amount;
  const ox = p.x;
  const oy = p.y - MUZZLE_Y;

  switch (id) {
    case 'torpedo':
    case 'rapid':
    case 'salvo':
    case 'planes': {
      const t = nearestEnemy(sim, ox, oy, wp.range);
      if (!t) return false;
      const base = Math.atan2(t.y - t.r - oy, t.x - ox);
      p.aim = base;
      p.face = t.x < p.x ? -1 : 1;
      const type: ProjType =
        id === 'torpedo' ? (evolved ? 'rainbow' : 'torpedo') : id === 'rapid' ? (evolved ? 'laser' : 'bullet') : id === 'salvo' ? 'shell' : 'plane';
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * wp.spread;
        spawnProj(
          sim,
          p,
          id,
          type,
          base + off,
          wp.speed,
          wp.duration / 1000,
          dmg,
          wp.pierce,
          wp.area * area,
          id === 'planes' ? 4.5 : 0
        );
      }
      sim.events.push({
        e: 'sfx',
        n: id === 'torpedo' ? 'shoot_torpedo' : id === 'salvo' ? 'shoot_shell' : id === 'planes' ? 'shoot_plane' : 'shoot',
        slot: p.slot,
      });
      if (id === 'salvo') sim.events.push({ e: 'shake', d: 80, i: 0.004, slot: p.slot });
      return true;
    }
    case 'aa': {
      // Garlic-style damage aura: ticks all enemies in radius, knocks back slightly.
      const r = wp.area * area;
      sim.grid.query(p.x, p.y - 20, r, (e) => {
        if (e.hp <= 0) return;
        if ((e.x - p.x) ** 2 + (e.y - 20 - (p.y - 20)) ** 2 > (r + e.r) ** 2) return;
        damageEnemy(sim, e, dmg, p, false);
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        e.vx += (dx / d) * 90 / e.mass;
        e.vy += (dy / d) * 90 / e.mass;
      });
      return true;
    }
    case 'drone': {
      // Orbiting drones (King Bible). Damage applied on contact each cooldown tick.
      const r = wp.range * area;
      for (let i = 0; i < count; i++) {
        const a = p.orbit * wp.speed * 0.5 + (i / count) * Math.PI * 2;
        const dx = p.x + Math.cos(a) * r;
        const dy = p.y - 30 + Math.sin(a) * r * 0.75;
        sim.grid.query(dx, dy, wp.area + 30, (e) => {
          if (e.hp <= 0) return;
          if ((e.x - dx) ** 2 + (e.y - e.r - dy) ** 2 < (wp.area + e.r) ** 2) {
            damageEnemy(sim, e, dmg, p, true);
            e.vx += Math.cos(a) * 160 / e.mass;
            e.vy += Math.sin(a) * 160 / e.mass;
          }
        });
      }
      return true;
    }
    case 'depth': {
      // Santa Water: lingering damage zones on random targets.
      const targets = randomEnemiesInRange(sim, p.x, p.y, wp.range, count);
      if (!targets.length) return false;
      for (const t of targets) {
        sim.zones.push({
          id: sim.nextId++,
          owner: p.slot,
          x: t.x,
          y: t.y - 10,
          r: wp.area * area,
          ttl: wp.duration / 1000,
          dmg,
          tick: 0,
        });
      }
      sim.events.push({ e: 'sfx', n: 'shoot_torpedo', slot: p.slot });
      return true;
    }
    case 'missile': {
      if (!nearestEnemy(sim, ox, oy, wp.range)) return false;
      for (let i = 0; i < count; i++) {
        const a = p.aim + (sim.rng.next() - 0.5) * Math.PI * 1.4;
        spawnProj(sim, p, id, 'missile', a, wp.speed, wp.duration / 1000, dmg, 0, wp.area * area, 7);
      }
      sim.events.push({ e: 'sfx', n: 'shoot_plane', slot: p.slot });
      return true;
    }
    case 'lightning': {
      const targets = randomEnemiesInRange(sim, p.x, p.y, wp.range, count);
      if (!targets.length) return false;
      for (const t of targets) {
        sim.events.push({ e: 'bolt', x: t.x, y: t.y - t.r });
        explode(sim, t.x, t.y - t.r, wp.area * area, dmg, p, 0xbfe8ff, false);
      }
      sim.events.push({ e: 'sfx', n: 'hit', slot: p.slot });
      return true;
    }
  }
  return false;
}

// -----------------------------------------------------------------------------
// projectiles
// -----------------------------------------------------------------------------

export function projectilesTick(sim: Sim, dt: number): void {
  const keep = [];
  for (const b of sim.projs) {
    b.ttl -= dt;
    if (b.ttl <= 0) {
      if (b.area > 0 && b.type === 'shell') explode(sim, b.x, b.y, b.area, b.dmg, sim.player(b.owner)!, 0xffa44b);
      continue;
    }
    if (b.homing > 0) {
      const t = nearestEnemy(sim, b.x, b.y, 420);
      if (t) {
        const want = Math.atan2(t.y - t.r - b.y, t.x - b.x);
        const cur = Math.atan2(b.vy, b.vx);
        let diff = want - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn = Math.max(-b.homing * dt, Math.min(b.homing * dt, diff));
        const na = cur + turn;
        b.vx = Math.cos(na) * b.speed;
        b.vy = Math.sin(na) * b.speed;
      }
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < 0 || b.y < 0 || b.x > WORLD_W || b.y > WORLD_H) continue;
    if (sim.obstacles.length && sim.pushOutOfObstacles({ x: b.x, y: b.y }, 4)) continue;

    const owner = sim.player(b.owner);
    if (!owner) continue;
    let alive = true;
    sim.grid.query(b.x, b.y, 50, (e) => {
      if (!alive || e.hp <= 0 || b.hits.includes(e.id)) return;
      const hr = e.r + 8;
      if ((e.x - b.x) ** 2 + (e.y - e.r - b.y) ** 2 > hr * hr) return;
      b.hits.push(e.id);
      if (b.area > 0) {
        explode(sim, b.x, b.y, b.area, b.dmg, owner, b.type === 'shell' ? 0xffa44b : 0xff8b3d);
      } else {
        damageEnemy(sim, e, b.dmg, owner, true);
        const s = 120 / e.mass;
        e.vx += (b.vx / b.speed) * s;
        e.vy += (b.vy / b.speed) * s;
      }
      if (b.hits.length > b.pierce) alive = false;
    });
    if (alive) keep.push(b);
  }
  sim.projs = keep;
}

export function zonesTick(sim: Sim, dt: number): void {
  const keep = [];
  for (const z of sim.zones) {
    z.ttl -= dt;
    if (z.owner === -2) {
      // storm lightning: telegraph then strike both players and enemies
      if (z.ttl <= 0) {
        sim.events.push({ e: 'bolt', x: z.x, y: z.y });
        sim.events.push({ e: 'sfx', n: 'explosion' });
        for (const p of sim.players) if (Math.hypot(p.x - z.x, p.y - z.y) < z.r) sim.hurtPlayer(p, 18);
        for (const e of sim.enemies) if (Math.hypot(e.x - z.x, e.y - z.y) < z.r) damageEnemy(sim, e, 60 + sim.time / 3, null, false);
        continue;
      }
      keep.push(z);
      continue;
    }
    if (z.ttl <= 0) continue;
    z.tick -= dt;
    if (z.tick <= 0) {
      z.tick = 0.33;
      const owner = sim.player(z.owner) ?? null;
      sim.grid.query(z.x, z.y, z.r, (e) => {
        if (e.hp > 0 && (e.x - z.x) ** 2 + (e.y - z.y) ** 2 < (z.r + e.r) ** 2) {
          damageEnemy(sim, e, z.dmg, owner, false);
          e.frozen = Math.max(e.frozen, 0.15);
        }
      });
    }
    keep.push(z);
  }
  sim.zones = keep;
}

export function explode(
  sim: Sim,
  x: number,
  y: number,
  r: number,
  dmg: number,
  owner: SimPlayer | null,
  color: number,
  sound = true
): void {
  sim.events.push({ e: 'blast', x, y, r, c: color });
  if (sound) sim.events.push({ e: 'sfx', n: 'explosion' });
  sim.grid.query(x, y, r + 40, (e) => {
    if (e.hp <= 0) return;
    const d = Math.hypot(e.x - x, e.y - e.r - y);
    if (d > r + e.r) return;
    damageEnemy(sim, e, dmg * (1 - (Math.min(d, r) / r) * 0.45), owner, false);
  });
}

// -----------------------------------------------------------------------------
// damage & death
// -----------------------------------------------------------------------------

export function damageEnemy(sim: Sim, e: Enemy, raw: number, owner: SimPlayer | null, numbers: boolean): void {
  if (e.hp <= 0) return;
  let dmg = raw;
  let crit = false;
  if (owner) {
    crit = sim.rng.next() < sim.effects(owner).crit;
    if (crit) dmg *= 2;
  }
  if (e.shield > 0) {
    e.shield -= dmg;
    dmg *= 0.5;
    if (e.shield <= 0) {
      e.shield = 0;
      sim.events.push({ e: 'blast', x: e.x, y: e.y - e.r * 2, r: 50, c: 0x4fd1ff });
    }
  }
  e.hp -= dmg;
  e.flash = 0.07;
  if (owner) owner.dealt += dmg;
  if (numbers || crit || e.kind === 'boss' || e.kind === 'final') {
    sim.events.push({ e: 'dmg', x: e.x, y: e.y - e.r * 2.5, v: Math.round(dmg), crit });
  }
  if (e.hp <= 0) killEnemy(sim, e, owner ? owner.slot : -1);
}

export function killEnemy(sim: Sim, e: Enemy, killer: number): void {
  const idx = sim.enemies.indexOf(e);
  if (idx < 0) return;
  sim.enemies.splice(idx, 1);
  e.hp = 0;

  const k = killer >= 0 ? sim.player(killer) : null;
  if (k) k.kills += 1;
  const big = e.kind === 'boss' || e.kind === 'final' || e.kind === 'elite';
  sim.events.push({ e: 'kill', x: e.x, y: e.y - e.r, big });
  sim.events.push({ e: 'sfx', n: 'kill' });
  sim.dropGem(e.x, e.y, e.xp);

  const luck = sim.d.dropRate;
  const r = sim.rng.next();
  if (r < 0.006 * luck) sim.dropItem('heal', e.x, e.y);
  else if (r < 0.009 * luck) sim.dropItem('magnet', e.x, e.y);
  else if (r < 0.011 * luck) sim.dropItem('bomb', e.x, e.y);
  else if (r < 0.03 * luck) sim.dropItem('coin', e.x, e.y, 1 + Math.floor(sim.time / 120));

  if (e.mod & MOD_BIT.splitting) {
    for (let i = 0; i < 3; i++) spawnEnemy(sim, 'small', { x: e.x + (i - 1) * 24, y: e.y + 10 });
  }
  if (e.mod & MOD_BIT.explosive) {
    sim.events.push({ e: 'blast', x: e.x, y: e.y, r: 110, c: 0xff4f4f });
    for (const p of sim.players) if (Math.hypot(p.x - e.x, p.y - e.y) < 110) sim.hurtPlayer(p, 20);
  }

  if (e.kind === 'elite') {
    sim.dropItem('chest', e.x, e.y);
  } else if (e.kind === 'boss') {
    // one evolution chest per living player so co-op builds advance together
    const n = Math.max(1, sim.players.filter((p) => p.connected).length);
    for (let i = 0; i < n; i++) sim.dropItem('chest', e.x + (i - (n - 1) / 2) * 40, e.y);
    sim.dropItem('heal', e.x, e.y + 30);
    sim.events.push({ e: 'banner', k: 'bossDown' });
    sim.events.push({ e: 'shake', d: 260, i: 0.02 });
    sim.events.push({ e: 'flash', c: 0xffffff });
  } else if (e.kind === 'final') {
    sim.events.push({ e: 'shake', d: 500, i: 0.03 });
    sim.events.push({ e: 'flash', c: 0xffffff });
    sim.win();
  }
}

// -----------------------------------------------------------------------------
// ultimates (Space / button)
// -----------------------------------------------------------------------------

export function triggerUltimate(sim: Sim, p: SimPlayer): void {
  sim.events.push({ e: 'ult', slot: p.slot, hull: p.hull });
  sim.events.push({ e: 'sfx', n: 'boss' });
  sim.events.push({ e: 'shake', d: 300, i: 0.02, slot: p.slot });
  const might = sim.effects(p).might * p.tech.dmgMult;
  const main = p.loadout.weapons[0];
  const base = weaponParams(main.id, main.level, main.evolved).damage * might;

  if (p.hull === 'DD') {
    p.ultBuff = 2.2;
    for (let wave = 0; wave < 5; wave++) {
      sim.scheduled.push({
        at: sim.time + wave * 0.26,
        fn: (s) => {
          if (!p.alive) return;
          for (let i = 0; i < 10; i++) {
            spawnProj(s, p, 'torpedo', 'rainbow', (i / 10) * Math.PI * 2 + wave * 0.2, 480, 1.3, base * 1.4, 3, 0);
          }
        },
      });
    }
  } else if (p.hull === 'CL') {
    for (let i = 0; i < 36; i++) {
      sim.scheduled.push({
        at: sim.time + i * 0.04,
        fn: (s) => {
          if (!p.alive) return;
          const a = p.aim + (((i % 9) - 4) * 0.12);
          spawnProj(s, p, 'rapid', 'laser', a, 820, 1, base * 1.6, 6, 0);
        },
      });
    }
  } else if (p.hull === 'BB') {
    for (let i = 0; i < 4; i++) {
      sim.scheduled.push({
        at: sim.time + i * 0.3,
        fn: (s) => {
          const t = nearestEnemy(s, p.x, p.y, 650);
          const x = t ? t.x : p.x + s.rng.range(-200, 200);
          const y = t ? t.y : p.y + s.rng.range(-200, 200);
          explode(s, x, y, 170, base * 3.5, p, 0xffa44b);
        },
      });
    }
  } else {
    // CV: team-wide air cover — every ally becomes briefly invulnerable
    for (const o of sim.players) if (o.alive) o.invuln = Math.max(o.invuln, 3);
    p.ultBuff = 3;
    for (let i = 0; i < 12; i++) {
      sim.scheduled.push({
        at: sim.time + i * 0.15,
        fn: (s) => {
          if (!p.alive) return;
          spawnProj(s, p, 'planes', 'plane', s.rng.next() * Math.PI * 2, 420, 2.6, base * 1.5, 0, 60, 5);
        },
      });
    }
  }
}
