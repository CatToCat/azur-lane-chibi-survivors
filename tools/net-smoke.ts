// Headless end-to-end test of Room + Session over a fake PeerJS transport.
// Bundled with esbuild, aliasing `peerjs` to ./fake-peer.ts.
(globalThis as any).window = globalThis;
(globalThis as any).window.setInterval = setInterval;
(globalThis as any).window.clearInterval = clearInterval;
(globalThis as any).window.setTimeout = setTimeout;
(globalThis as any).window.clearTimeout = clearTimeout;

import { Room } from '../src/net/room';
import { Session } from '../src/net/session';
import { PRESETS } from '../src/game/difficulty';
import type { RunConfig } from '../src/sim/types';

const tech = { hpMult: 1, speedMult: 1, dmgMult: 1, magnetMult: 1, rerolls: 1 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const assert = (c: unknown, m: string) => {
  if (!c) throw new Error('FAIL ' + m);
  console.log('ok  ', m);
};

async function main() {
  const host = await Room.create({ name: 'Host', shipId: 'laffey', tech }, { stageId: 'solomon', preset: 'normal', difficulty: { ...PRESETS.normal } });
  assert(host.code.length === 5, 'room created ' + host.code);

  const clients: Room[] = [];
  for (let i = 0; i < 3; i++) clients.push(await Room.join(host.code, { name: 'C' + i, shipId: 'belfast', tech }));
  await sleep(20);
  assert(host.state!.members.length === 4, '4 members in lobby');
  assert(clients.map((c) => c.mySlot).join() === '1,2,3', 'slots assigned');

  let rejected = '';
  await Room.join(host.code, { name: 'X', shipId: 'laffey', tech }).catch((e) => (rejected = e.message));
  assert(rejected === 'full', '5th player rejected (full)');
  let missing = '';
  await Room.join('ZZZZZ', { name: 'X', shipId: 'laffey', tech }).catch((e) => (missing = e.message));
  assert(missing === 'notFound', 'unknown code -> notFound');

  clients[0].send({ t: 'member', shipId: 'bismarck', ready: true });
  clients[1].send({ t: 'member', ready: true });
  clients[2].send({ t: 'member', ready: true });
  clients[0].send({ t: 'chat', text: 'hello fleet' });
  await sleep(20);
  assert(host.state!.members.every((m) => m.ready), 'everyone ready');
  assert(clients[2].state!.members.find((m) => m.slot === 1)!.shipId === 'bismarck', 'ship change propagated');
  assert(clients[2].chat.some((l) => l.text === 'hello fleet'), 'chat relayed');

  let started: RunConfig | null = null;
  clients.forEach((c) => (c.handlers.onStart = (cfg) => (started = cfg)));
  const cfg: RunConfig = {
    seed: 42,
    stageId: 'solomon',
    difficulty: host.state!.difficulty,
    players: host.state!.members.map((m) => ({ slot: m.slot, peerId: m.peerId, name: m.name, shipId: m.shipId, tech: m.tech })),
  };
  host.startRun(cfg);
  await sleep(20);
  assert(started !== null, 'start broadcast');

  const hs = new Session('host', cfg, host);
  const cs = clients.map((c) => new Session('client', cfg, c));

  // Run ~40 s of simulated time; clients push right, host idles.
  for (let f = 0; f < 60 * 40; f++) {
    hs.update(1000 / 60, { mx: 0, my: 0 });
    for (const s of cs) {
      const r = s.update(1000 / 60, { mx: 1, my: 0 });
      const me = r.view?.players.find((p) => p.slot === s.mySlot);
      if (me?.cards) s.pick(0);
    }
    const sim = hs.sim!;
    for (const p of sim.players) if (p.slot === 0 && p.cards) hs.pick(0);
    if (f % 6 === 0) await sleep(0);
  }
  await sleep(30);
  const sim = hs.sim!;
  const moved = sim.players.filter((p) => p.slot > 0).every((p) => p.x > 1700);
  assert(moved, 'client inputs move their ships on host');
  assert(sim.level > 1, `team leveled up (lvl ${sim.level})`);
  assert(!sim.isPicking(), 'card picks from clients resolved');
  const cv = cs[0].update(16, { mx: 0, my: 0 }).view!;
  assert(cv && cv.players.length === 4 && Math.abs(cv.time - sim.time) < 1, `client view in sync (t=${cv.time.toFixed(1)} vs ${sim.time.toFixed(1)})`);
  assert(cv.enemies.length > 0, `client sees enemies (${cv.enemies.length})`);

  cs[1].ult();
  cs[2].setPaused(true, 'C1');
  await sleep(20);
  assert(sim.paused, 'client pause freezes host sim');
  cs[2].setPaused(false, 'C1');
  await sleep(20);
  assert(!sim.paused, 'unpause');

  // disconnect a client
  clients[2].shutdown();
  await sleep(30);
  assert(!sim.player(3)!.connected, 'disconnected player marked offline');
  assert(host.state!.members.length === 3, 'lobby shrinks after leave');

  let closed = '';
  clients[0].handlers.onClosed = (r) => (closed = r);
  host.shutdown();
  await sleep(30);
  assert(closed === 'hostLeft', 'clients notified when host leaves');
  console.log('ALL NET TESTS PASSED');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
