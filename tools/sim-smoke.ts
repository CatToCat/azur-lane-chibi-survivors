import { Sim } from '../src/sim/sim';
import { PRESETS } from '../src/game/difficulty';
import { buildView, encodeSnapshot, decodeSnapshot } from '../src/net/snapshot';

const tech = { hpMult: 1, speedMult: 1, dmgMult: 1, magnetMult: 1, rerolls: 0 };
const ships = ['laffey', 'belfast', 'bismarck', 'enterprise'];

function run(n: number, preset: keyof typeof PRESETS, seconds: number) {
  const sim = new Sim({
    seed: 1234,
    stageId: 'solomon',
    difficulty: { ...PRESETS[preset] },
    players: ships.slice(0, n).map((s, i) => ({ slot: i, peerId: 'p' + i, name: 'P' + i, shipId: s, tech })),
  });
  const t0 = Date.now();
  const orig = sim.hurtPlayer.bind(sim);
  const log: string[] = [];
  sim.hurtPlayer = (p, raw) => { const before = p.hp; orig(p, raw); if (p.hp < before) log.push(`${sim.time.toFixed(0)}s -${(before-p.hp).toFixed(0)} raw${raw.toFixed(0)} hp=${p.hp.toFixed(0)}/${p.maxHp} n=${sim.enemies.length}`); };
  let maxEnemies = 0, maxBytes = 0, ticks = 0;
  for (let i = 0; i < seconds * 60 && !sim.outcome; i++) {
    // bots: circle-strafe away from the nearest enemy cluster
    for (const p of sim.players) {
      // flee weighted nearby threats, drift to world centre, chase chests/gems
      let fx = 0, fy = 0;
      for (const e of sim.enemies) {
        const dx = p.x - e.x, dy = p.y - e.y; const d2 = dx*dx+dy*dy;
        if (d2 < 260*260) { const w = 1 / Math.max(400, d2); fx += dx*w; fy += dy*w; }
      }
      for (const b of sim.ebullets) {
        const dx = p.x - b.x, dy = p.y - b.y; const d2 = dx*dx+dy*dy;
        if (d2 < 120*120) { const w = 2 / Math.max(200, d2); fx += dx*w; fy += dy*w; }
      }
      const g = sim.pickups.find(g => g.kind === 'chest' || g.kind === 'heal');
      if (g) { const dx=g.x-p.x, dy=g.y-p.y, d=Math.hypot(dx,dy)||1; fx += dx/d*0.004; fy += dy/d*0.004; }
      fx += (1600 - p.x) * 0.0000025; fy += (1200 - p.y) * 0.0000025;
      const down = sim.players.find(o => !o.alive && o !== p && o.selfReviveT <= 0);
      if (down && p.alive) { const dx=down.x-p.x, dy=down.y-p.y, d=Math.hypot(dx,dy)||1; if (d>30){fx += dx/d*0.006; fy += dy/d*0.006;} }
      const l = Math.hypot(fx, fy);
      sim.setInput(p.slot, l > 1e-6 ? { mx: fx/l, my: fy/l } : { mx: 0, my: 0 });
      if (p.cards) sim.pickCard(p.slot, 0);
      if (p.ult >= 32) sim.queueUlt(p.slot);
    }
    sim.tick(1 / 60);
    if (i % 60 !== 0) sim.drainEvents();
    ticks++;
    maxEnemies = Math.max(maxEnemies, sim.enemies.length);
    if (i % 60 === 0) {
      const v = buildView(sim);
      const ev = sim.drainEvents();
      const buf = encodeSnapshot(v, ev);
      if (buf.byteLength > maxBytes && i > 600*60) console.log('  breakdown', {e: v.enemies.length, p: v.projs.length, g: v.pickups.length, b: v.ebullets.length, ev: ev.length, head: JSON.stringify({...v, enemies:0, projs:0, pickups:0, ebullets:0}).length});
      maxBytes = Math.max(maxBytes, buf.byteLength);
      decodeSnapshot(buf);
    }
  }
  const ms = (Date.now() - t0) / ticks;
  const alive = sim.players.filter((p) => p.alive).length;
  console.log(`${n}p ${preset}: t=${sim.time.toFixed(0)}s lvl=${sim.level} outcome=${sim.outcome} alive=${alive} maxEnemies=${maxEnemies} kills=${sim.players.map(p=>p.kills).join('/')} weapons=${sim.players[0].loadout.weapons.map(w=>w.id+w.level+(w.evolved?'*':'')).join(',')} snapMax=${(maxBytes/1024).toFixed(1)}KB tick=${ms.toFixed(2)}ms`);
  if (process.argv[3]) console.log(log.slice(-25).join(String.fromCharCode(10)));
  const restored = Sim.restore(sim.serialize());
  if (!restored) throw new Error('restore failed');
}

const which = process.argv[2] ?? 'all';
for (const [n, p, s] of [[1,'easy',900],[1,'normal',1000],[1,'hard',1300],[4,'normal',1000],[4,'nightmare',1900]] as const) {
  if (which === 'all' || which === `${n}${p}`) run(n, p, s);
}
