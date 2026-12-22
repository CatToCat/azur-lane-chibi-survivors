import Phaser from 'phaser';
import { getSave } from '../game/save';
import { MODIFIER_INFO, type EliteModifier } from '../game/waves';
import { getStage, type StageId } from '../game/stages';
import { FONT } from '../game/types';
import { MOD_BIT, passiveEffects, weaponParams } from '../sim/content';
import { WORLD_H, WORLD_W, type Obstacle } from '../sim/types';
import { enemyHeight, type ViewEnemy, type ViewPlayer, type ViewState } from '../net/snapshot';
import { chibiList } from './BootScene';
import { PLAYER_COLORS, PLAYER_HEX } from './RosterGrid';

const PROJ_TEX: Record<string, string> = {
  bullet: 'px_bullet',
  torpedo: 'px_torpedo',
  shell: 'px_shell',
  plane: 'px_plane',
  missile: 'px_missile',
  laser: 'px_laser',
  rainbow: 'px_rainbow',
};
const PICKUP_TEX: Record<string, string> = {
  gem: 'px_gem',
  gemMid: 'px_gem_mid',
  gemBig: 'px_gem_big',
  heal: 'px_heal',
  magnet: 'px_magnet',
  bomb: 'px_bomb',
  chest: 'px_chest',
  coin: 'px_coin',
};

interface EnemyGfx {
  spr: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Image;
  aura?: Phaser.GameObjects.Image;
  shield?: Phaser.GameObjects.Image;
  lastX: number;
  baseScale: number;
  seen: number;
}

interface PlayerGfx {
  spr: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  ring: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  aa: Phaser.GameObjects.Image;
  drones: Phaser.GameObjects.Image[];
  baseScale: number;
  nextRipple: number;
}

const MOD_ORDER: EliteModifier[] = ['swift', 'shielded', 'splitting', 'explosive'];

function firstMod(bits: number): EliteModifier | null {
  for (const m of MOD_ORDER) if (bits & MOD_BIT[m]) return m;
  return null;
}

/** Turns a ViewState into pooled Phaser game objects. */
export class WorldRenderer {
  private enemies = new Map<number, EnemyGfx>();
  private players = new Map<number, PlayerGfx>();
  private projPool: Phaser.GameObjects.Image[] = [];
  private ebPool: Phaser.GameObjects.Image[] = [];
  private pickups = new Map<number, Phaser.GameObjects.Image>();
  private zones = new Map<number, Phaser.GameObjects.Image>();
  private bars: Phaser.GameObjects.Graphics;
  private sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private rain: Phaser.GameObjects.Particles.ParticleEmitter;
  private frame = 0;
  private dmgActive = 0;
  private chibiIds: string[];

  constructor(private scene: Phaser.Scene, stageId: StageId, obstacles: Obstacle[]) {
    this.chibiIds = chibiList().map((c) => c.id).filter((id) => scene.textures.exists(id));
    const stg = getStage(stageId);
    scene.add.tileSprite(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, stg.floorTexture).setDepth(0);
    const ground = scene.add.graphics().setDepth(1);
    ground.lineStyle(3, stg.accentColor, 0.45);
    ground.strokeRect(2, 2, WORLD_W - 4, WORLD_H - 4);
    ground.fillStyle(0x0d2a44, 0.28);
    const rnd = new Phaser.Math.RandomDataGenerator(['azl']);
    for (let i = 0; i < 40; i++) ground.fillCircle(rnd.between(0, WORLD_W), rnd.between(0, WORLD_H), rnd.between(60, 170));
    for (const o of obstacles) {
      scene.add.image(o.x, o.y, 'px_iceberg').setScale((o.r * 2.2) / 48).setDepth(8 + o.y / 10);
    }

    this.bars = scene.add.graphics().setDepth(400);
    this.sparks = scene.add.particles(0, 0, 'px_spark', {
      speed: { min: 60, max: 200 },
      lifespan: 320,
      scale: { start: 0.8, end: 0 },
      alpha: { start: 1, end: 0 },
      emitting: false,
      blendMode: 'ADD',
    }) as Phaser.GameObjects.Particles.ParticleEmitter;
    this.sparks.setDepth(320);
    this.rain = scene.add.particles(0, 0, 'px_spark', {
      x: { min: -200, max: 1200 },
      y: -20,
      lifespan: 1100,
      speedY: { min: 380, max: 540 },
      speedX: { min: -110, max: -70 },
      scaleY: { start: 2.2, end: 0.4 },
      scaleX: 0.3,
      alpha: { start: 0.35, end: 0 },
      quantity: 2,
      emitting: false,
    }) as Phaser.GameObjects.Particles.ParticleEmitter;
    this.rain.setDepth(500).setScrollFactor(0);
  }

  private depthFor(y: number): number {
    return 10 + y / 10;
  }

  // ---------------------------------------------------------------------------

  render(v: ViewState, mySlot: number, myPos: { x: number; y: number } | null): void {
    this.frame++;
    const now = this.scene.time.now;
    this.bars.clear();
    this.renderZones(v);
    this.renderPickups(v, now);
    this.renderEnemies(v, now);
    this.renderPlayers(v, mySlot, myPos, now);
    this.renderProjectiles(v);
    if (v.storm && !this.rain.emitting) this.rain.start();
    if (!v.storm && this.rain.emitting) this.rain.stop();
  }

  private renderZones(v: ViewState): void {
    const seen = new Set<number>();
    for (const z of v.zones) {
      seen.add(z.id);
      let img = this.zones.get(z.id);
      if (!img) {
        img = this.scene.add.image(z.x, z.y, z.owner === -2 ? 'px_warn' : 'px_zone').setDepth(4);
        this.zones.set(z.id, img);
      }
      const pulse = z.owner === -2 ? 1 + Math.sin(this.frame * 0.6) * 0.04 : 1;
      img.setPosition(z.x, z.y).setScale(((z.r * 2) / 128) * pulse, ((z.r * 2) / 128) * 0.7 * pulse);
      img.setAlpha(z.owner === -2 ? 0.6 + Math.sin(this.frame * 0.5) * 0.3 : Math.min(1, z.ttl * 2));
    }
    for (const [id, img] of this.zones) {
      if (!seen.has(id)) {
        img.destroy();
        this.zones.delete(id);
      }
    }
  }

  private renderPickups(v: ViewState, now: number): void {
    const seen = new Set<number>();
    for (const g of v.pickups) {
      seen.add(g.id);
      let img = this.pickups.get(g.id);
      if (!img) {
        img = this.scene.add.image(g.x, g.y, PICKUP_TEX[g.kind]).setDepth(5);
        if (g.kind.startsWith('gem')) img.setScale(1.1);
        this.pickups.set(g.id, img);
      } else if (img.texture.key !== PICKUP_TEX[g.kind]) img.setTexture(PICKUP_TEX[g.kind]);
      const bob = g.kind === 'chest' || g.kind === 'heal' || g.kind === 'magnet' || g.kind === 'bomb' ? Math.sin(now / 250 + g.id) * 3 : 0;
      img.setPosition(g.x, g.y + bob);
    }
    for (const [id, img] of this.pickups) {
      if (!seen.has(id)) {
        img.destroy();
        this.pickups.delete(id);
      }
    }
  }

  private renderEnemies(v: ViewState, now: number): void {
    const f = this.frame;
    for (const e of v.enemies) {
      let g = this.enemies.get(e.id);
      if (!g) g = this.createEnemy(e);
      g.seen = f;
      const dx = e.x - g.lastX;
      if (Math.abs(dx) > 0.3) g.spr.setFlipX(dx < 0);
      g.lastX = e.x;
      const shake = e.windup ? Math.sin(now / 20) * 3 : 0;
      const bob = Math.sin(now / 160 + e.id) * 0.04;
      g.spr.setPosition(e.x + shake, e.y).setDepth(this.depthFor(e.y));
      g.spr.setScale(g.baseScale * (1 + bob * 0.5), g.baseScale * (1 - bob * 0.5));
      if (e.flash) g.spr.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      else if (e.enraged) g.spr.setTint(0xff8080).setTintMode(Phaser.TintModes.MULTIPLY);
      else g.spr.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      g.ring.setPosition(e.x, e.y - 2);
      g.aura?.setPosition(e.x, e.y - enemyHeight(e.kind) * 0.5);
      if (g.shield) {
        g.shield.setPosition(e.x, e.y - enemyHeight(e.kind) * 0.45).setVisible(e.shield);
      }
      if (e.kind === 'elite' || e.kind === 'boss' || e.kind === 'final' || (e.kind === 'tank' && e.hp < 1)) {
        const w = e.kind === 'final' ? 120 : e.kind === 'boss' ? 90 : 50;
        const y = e.y - enemyHeight(e.kind) - 6;
        this.bars.fillStyle(0x000000, 0.6).fillRect(e.x - w / 2 - 1, y - 1, w + 2, 6);
        this.bars.fillStyle(e.kind === 'tank' ? 0xff9a3c : 0xff3b4d, 1).fillRect(e.x - w / 2, y, w * e.hp, 4);
      }
    }
    for (const [id, g] of this.enemies) {
      if (g.seen !== f) {
        g.spr.destroy();
        g.ring.destroy();
        g.aura?.destroy();
        g.shield?.destroy();
        this.enemies.delete(id);
      }
    }
  }

  private createEnemy(e: ViewEnemy): EnemyGfx {
    const key = this.chibiIds[e.sprite % this.chibiIds.length];
    const spr = this.scene.add.image(e.x, e.y, key).setOrigin(0.5, 1);
    const baseScale = enemyHeight(e.kind) / spr.height;
    spr.setScale(baseScale);
    const mod = firstMod(e.mod);
    const ringTex = e.kind === 'ranged' ? 'px_ring_ranged' : e.kind === 'charger' ? 'px_ring_charger' : 'px_ring';
    const ring = this.scene.add
      .image(e.x, e.y - 2, ringTex)
      .setDepth(6)
      .setScale(enemyHeight(e.kind) / 70)
      .setAlpha(e.kind === 'small' || e.kind === 'normal' ? 0.5 : 0.9);
    if (mod) ring.setTint(MODIFIER_INFO[mod].color);
    if (e.kind === 'boss' || e.kind === 'final') ring.setTint(0xff2244);
    const g: EnemyGfx = { spr, ring, lastX: e.x, baseScale, seen: this.frame };
    if (e.kind === 'boss' || e.kind === 'final') {
      g.aura = this.scene.add.image(e.x, e.y, 'px_aura').setDepth(7).setScale(e.kind === 'final' ? 1.8 : 1.2);
      this.scene.tweens.add({ targets: g.aura, alpha: 0.5, duration: 650, yoyo: true, repeat: -1 });
    }
    if (e.mod & MOD_BIT.shielded) g.shield = this.scene.add.image(e.x, e.y, 'px_shield').setDepth(260).setAlpha(0.8);
    this.enemies.set(e.id, g);
    return g;
  }

  private renderPlayers(v: ViewState, mySlot: number, myPos: { x: number; y: number } | null, now: number): void {
    for (const p of v.players) {
      let g = this.players.get(p.slot);
      if (!g) g = this.createPlayer(p);
      const pos = p.slot === mySlot && myPos ? myPos : p;
      const visible = p.connected;
      g.spr.setVisible(visible);
      g.shadow.setVisible(visible);
      g.ring.setVisible(visible);
      g.name.setVisible(visible && v.players.length > 1);
      if (!visible) {
        g.aa.setVisible(false);
        for (const d of g.drones) d.setVisible(false);
        continue;
      }

      const walking = p.moving && p.alive;
      const bob = walking ? Math.sin(now / 90) * 0.06 : Math.sin(now / 550) * 0.02;
      g.spr.setPosition(pos.x, pos.y).setDepth(this.depthFor(pos.y) + 0.5);
      g.spr.setFlipX(p.face < 0);
      g.spr.setScale(g.baseScale, g.baseScale * (1 - Math.abs(bob)));
      g.spr.setRotation(!p.alive ? (p.face < 0 ? -1.3 : 1.3) : walking ? p.face * 0.08 : 0);
      g.spr.setAlpha(!p.alive ? 0.55 : p.invuln > 0 && Math.floor(now / 80) % 2 === 0 ? 0.45 : 1);
      if (p.ultBuff > 0) g.spr.setTint(0xffd479).setTintMode(Phaser.TintModes.MULTIPLY);
      else if (!p.alive) g.spr.setTint(0x667788).setTintMode(Phaser.TintModes.MULTIPLY);
      else g.spr.clearTint();
      g.shadow.setPosition(pos.x, pos.y - 4).setScale(1 - bob);
      g.ring.setPosition(pos.x, pos.y - 2);
      g.name.setPosition(pos.x, pos.y - 112);

      if (walking && now > g.nextRipple) {
        g.nextRipple = now + 180;
        this.ripple(pos.x, pos.y - 4);
      }

      // overhead hp bar for teammates (and self in co-op)
      if (v.players.length > 1 || p.hp < p.maxHp) {
        const w = 54;
        const y = pos.y - 104;
        this.bars.fillStyle(0x000000, 0.55).fillRect(pos.x - w / 2 - 1, y - 1, w + 2, 6);
        this.bars.fillStyle(p.alive ? 0x62e6ac : 0x555555, 1).fillRect(pos.x - w / 2, y, (w * Math.max(0, p.hp)) / p.maxHp, 4);
      }
      if (!p.alive) {
        const r = 34;
        this.bars.lineStyle(4, 0x1d3d5c, 0.8).strokeCircle(pos.x, pos.y - 50, r);
        if (p.revive > 0) {
          this.bars.lineStyle(4, 0x62e6ac, 1);
          this.bars.beginPath();
          this.bars.arc(pos.x, pos.y - 50, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.revive));
          this.bars.strokePath();
        }
        this.bars.lineStyle(2, 0x62e6ac, 0.25).strokeCircle(pos.x, pos.y - 20, 70);
      }

      // sub-weapon visuals derived from the loadout
      const fx = passiveEffects(p.passives.map(([id, level]) => ({ id, level })));
      const aa = p.weapons.find((w) => w[0] === 'aa');
      if (aa && p.alive) {
        const r = weaponParams('aa', aa[1], aa[2]).area * fx.area;
        g.aa.setVisible(true).setPosition(pos.x, pos.y - 20).setScale((r * 2) / 128, (r * 2 * 0.8) / 128);
        g.aa.setAlpha(0.7 + Math.sin(now / 200) * 0.2);
        if (aa[2]) g.aa.setTint(0xffd479);
      } else g.aa.setVisible(false);

      const dr = p.weapons.find((w) => w[0] === 'drone');
      const count = dr && p.alive ? weaponParams('drone', dr[1], dr[2]).count + fx.amount : 0;
      while (g.drones.length < count) g.drones.push(this.scene.add.image(0, 0, 'px_drone').setDepth(300));
      g.drones.forEach((d, i) => {
        if (i >= count || !dr) return d.setVisible(false);
        const wp = weaponParams('drone', dr[1], dr[2]);
        const r = wp.range * fx.area;
        const a = p.orbit * wp.speed * 0.5 + (i / count) * Math.PI * 2;
        d.setVisible(true).setPosition(pos.x + Math.cos(a) * r, pos.y - 30 + Math.sin(a) * r * 0.75);
        if (dr[2]) d.setTint(0xffd479);
      });
    }
  }

  private createPlayer(p: ViewPlayer): PlayerGfx {
    const spr = this.scene.add.image(p.x, p.y, p.shipId).setOrigin(0.5, 1);
    const baseScale = 96 / spr.height;
    spr.setScale(baseScale);
    const g: PlayerGfx = {
      spr,
      shadow: this.scene.add.ellipse(p.x, p.y, 62, 18, 0x000000, 0.35).setDepth(6),
      ring: this.scene.add.image(p.x, p.y, 'px_ring_ally').setDepth(6).setAlpha(0.85).setTint(PLAYER_COLORS[p.slot]),
      name: this.scene.add
        .text(p.x, p.y, p.name, { fontFamily: FONT, fontSize: '11px', fontStyle: 'bold', color: PLAYER_HEX[p.slot] })
        .setOrigin(0.5)
        .setDepth(401)
        .setShadow(0, 1, '#000000', 3, false, true),
      aa: this.scene.add.image(p.x, p.y, 'px_aa').setDepth(5).setVisible(false),
      drones: [],
      baseScale,
      nextRipple: 0,
    };
    this.players.set(p.slot, g);
    return g;
  }

  private renderProjectiles(v: ViewState): void {
    const n = v.projs.length;
    while (this.projPool.length < n) this.projPool.push(this.scene.add.image(0, 0, 'px_bullet').setDepth(300));
    for (let i = 0; i < this.projPool.length; i++) {
      const img = this.projPool[i];
      if (i >= n) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const b = v.projs[i];
      const tex = PROJ_TEX[b.type];
      if (img.texture.key !== tex) {
        img.setTexture(tex);
        img.setBlendMode(b.type === 'bullet' || b.type === 'laser' ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
        img.setScale(b.type === 'bullet' ? 1.2 : 1.2);
      }
      img.setVisible(true).setPosition(b.x, b.y).setRotation(Math.atan2(b.vy, b.vx));
    }
    const m = v.ebullets.length;
    while (this.ebPool.length < m) this.ebPool.push(this.scene.add.image(0, 0, 'px_siren_bullet').setDepth(305).setScale(1.25));
    for (let i = 0; i < this.ebPool.length; i++) {
      const img = this.ebPool[i];
      if (i >= m) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      img.setVisible(true).setPosition(v.ebullets[i].x, v.ebullets[i].y);
    }
  }

  // ---------------------------------------------------------------------------
  // effects
  // ---------------------------------------------------------------------------

  ripple(x: number, y: number): void {
    const rip = this.scene.add.image(x, y, 'px_ripple').setDepth(5).setScale(0.6).setAlpha(0.6);
    this.scene.tweens.add({ targets: rip, scaleX: 1.6, scaleY: 1.3, alpha: 0, duration: 520, onComplete: () => rip.destroy() });
  }

  blast(x: number, y: number, r: number, color = 0xffffff): void {
    const b = this.scene.add.image(x, y, 'px_blast').setDepth(310).setScale(0.2).setTint(color);
    this.scene.tweens.add({ targets: b, scale: (r * 2) / 80, alpha: 0, duration: 280, ease: 'Cubic.easeOut', onComplete: () => b.destroy() });
    this.sparks.emitParticleAt(x, y, r > 150 ? 24 : 10);
  }

  sparksAt(x: number, y: number, n: number): void {
    this.sparks.emitParticleAt(x, y, n);
  }

  bolt(x: number, y: number): void {
    const g = this.scene.add.graphics().setDepth(330);
    g.lineStyle(3, 0xdff6ff, 1);
    g.beginPath();
    let cx = x + Phaser.Math.Between(-30, 30);
    let cy = y - 420;
    g.moveTo(cx, cy);
    while (cy < y) {
      cy += Phaser.Math.Between(30, 60);
      cx += Phaser.Math.Between(-24, 24);
      g.lineTo(cy >= y ? x : cx, Math.min(cy, y));
    }
    g.strokePath();
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
    this.sparks.emitParticleAt(x, y, 10);
  }

  damageNumber(x: number, y: number, v: number, crit: boolean): void {
    if (!getSave().settings.damageNumbers || this.dmgActive > 70) return;
    this.dmgActive++;
    const rx = x + Phaser.Math.Between(-12, 12);
    const t = this.scene.add
      .text(rx, y, v === 0 ? 'MISS' : crit ? `${v}!` : `${v}`, {
        fontFamily: FONT,
        fontSize: crit ? '15px' : '11px',
        fontStyle: crit ? 'bold' : 'normal',
        color: v === 0 ? '#8fe3ff' : crit ? '#ffd479' : '#eaf7ff',
      })
      .setOrigin(0.5)
      .setDepth(450)
      .setShadow(0, 0, crit ? '#ff9a3c' : '#000000', 6, false, true);
    this.scene.tweens.add({
      targets: t,
      y: y - (crit ? 36 : 24),
      alpha: 0,
      duration: crit ? 650 : 450,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        t.destroy();
        this.dmgActive--;
      },
    });
  }

  playerSprite(slot: number): Phaser.GameObjects.Image | undefined {
    return this.players.get(slot)?.spr;
  }
}
