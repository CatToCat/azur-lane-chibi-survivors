import Phaser from 'phaser';
import { formatTime, getSave } from '../game/save';
import { t, tk } from '../game/strings';
import { C, FONT, VIEW_H, VIEW_W } from '../game/types';
import { PASSIVE_ICON, WEAPON_ICON } from '../sim/content';
import { WORLD_H, WORLD_W } from '../sim/types';
import type { ViewPlayer, ViewState } from '../net/snapshot';
import { HULL_INFO } from '../game/ships';
import { PLAYER_COLORS, PLAYER_HEX } from './RosterGrid';

const D = 1000;

/** Screen-space heads-up display. */
export class Hud {
  private hpFill: Phaser.GameObjects.Rectangle;
  private hpText: Phaser.GameObjects.Text;
  private xpFill: Phaser.GameObjects.Rectangle;
  private levelText: Phaser.GameObjects.Text;
  private timer: Phaser.GameObjects.Text;
  private kills: Phaser.GameObjects.Text;
  private gold: Phaser.GameObjects.Text;
  private ultBox: Phaser.GameObjects.Rectangle;
  private ultFill: Phaser.GameObjects.Rectangle;
  private ultText: Phaser.GameObjects.Text;
  private slots: Phaser.GameObjects.Text;
  private team: Phaser.GameObjects.Text[] = [];
  private teamBars: Phaser.GameObjects.Graphics;
  private bossBar: Phaser.GameObjects.Graphics;
  private bossLabel: Phaser.GameObjects.Text;
  private arrows: Phaser.GameObjects.Image[] = [];
  private minimap: Phaser.GameObjects.Graphics;
  private status: Phaser.GameObjects.Text;
  private fps: Phaser.GameObjects.Text;
  private last = { slots: '', kills: -1 };

  constructor(private scene: Phaser.Scene, onPause: () => void, onUlt: () => void) {
    const s = scene;
    const fix = <T extends Phaser.GameObjects.GameObject & { setScrollFactor: (x: number) => T; setDepth: (d: number) => T }>(o: T) =>
      o.setScrollFactor(0).setDepth(D);

    fix(s.add.rectangle(14, 10, 270, 64, C.panel, 0.82).setOrigin(0).setStrokeStyle(1, C.line, 0.9));
    this.levelText = fix(s.add.text(24, 16, '', { fontFamily: FONT, fontSize: '13px', color: C.cyanSoft }));
    fix(s.add.rectangle(24, 42, 250, 12, 0x0a2233).setOrigin(0, 0.5));
    this.hpFill = fix(s.add.rectangle(24, 42, 250, 12, C.danger).setOrigin(0, 0.5));
    this.hpText = fix(s.add.text(149, 42, '', { fontFamily: FONT, fontSize: '10px', color: '#ffffff' }).setOrigin(0.5));
    this.slots = fix(s.add.text(24, 52, '', { fontFamily: FONT, fontSize: '13px', color: '#eaf7ff' }));

    this.timer = fix(
      s.add
        .text(VIEW_W / 2, 12, '00:00', { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#eaf7ff' })
        .setOrigin(0.5, 0)
        .setShadow(0, 0, '#4fd1ff', 12, false, true)
    );
    this.kills = fix(s.add.text(VIEW_W - 100, 16, '', { fontFamily: FONT, fontSize: '14px', color: C.gold }).setOrigin(1, 0));
    this.gold = fix(s.add.text(VIEW_W - 100, 36, '', { fontFamily: FONT, fontSize: '12px', color: '#ffe9a8' }).setOrigin(1, 0));

    const pauseBtn = fix(s.add.rectangle(VIEW_W - 46, 30, 72, 30, C.panel, 0.85).setStrokeStyle(1, C.line).setInteractive({ useHandCursor: true }));
    fix(s.add.text(VIEW_W - 46, 30, `⏸ ${t('hudPause')}`, { fontFamily: FONT, fontSize: '12px', color: '#eaf7ff' }).setOrigin(0.5));
    pauseBtn.on('pointerdown', onPause);

    fix(s.add.rectangle(16, VIEW_H - 12, VIEW_W - 32, 10, 0x0a2233).setOrigin(0, 0.5).setStrokeStyle(1, C.line, 0.6));
    this.xpFill = fix(s.add.rectangle(16, VIEW_H - 12, 0, 10, C.xp).setOrigin(0, 0.5));

    this.ultBox = fix(s.add.rectangle(VIEW_W - 72, VIEW_H - 44, 112, 36, C.panel, 0.9).setStrokeStyle(1.5, C.line).setInteractive({ useHandCursor: true }));
    this.ultFill = fix(s.add.rectangle(VIEW_W - 128, VIEW_H - 44, 0, 34, 0xffd479, 0.18).setOrigin(0, 0.5));
    this.ultText = fix(s.add.text(VIEW_W - 72, VIEW_H - 44, '', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: C.dim }).setOrigin(0.5));
    this.ultBox.on('pointerdown', onUlt);

    this.teamBars = fix(s.add.graphics());
    this.bossBar = fix(s.add.graphics());
    this.bossLabel = fix(s.add.text(VIEW_W / 2, 56, '', { fontFamily: FONT, fontSize: '11px', fontStyle: 'bold', color: '#ff8b96' }).setOrigin(0.5));
    this.minimap = fix(s.add.graphics());
    this.status = fix(
      s.add
        .text(VIEW_W / 2, VIEW_H - 74, '', { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffd479', align: 'center' })
        .setOrigin(0.5)
        .setShadow(0, 0, '#000000', 6, false, true)
    );
    this.fps = fix(s.add.text(4, VIEW_H - 34, '', { fontFamily: FONT, fontSize: '10px', color: C.dim }));
  }

  update(v: ViewState, me: ViewPlayer | undefined, camX: number, camY: number): void {
    const s = this.scene;
    this.timer.setText(formatTime(v.time));
    this.xpFill.width = (VIEW_W - 32) * Phaser.Math.Clamp(v.xp / v.xpNeed, 0, 1);
    this.gold.setText(t('goldLabel', { n: v.gold }));
    const totalKills = v.players.reduce((a, p) => a + p.kills, 0);
    if (totalKills !== this.last.kills) {
      this.last.kills = totalKills;
      this.kills.setText(t('hudKills', { kills: totalKills }));
    }

    if (me) {
      const pct = Phaser.Math.Clamp(me.hp / me.maxHp, 0, 1);
      this.hpFill.width = 250 * pct;
      this.hpFill.setFillStyle(pct < 0.34 ? 0xff3b4d : C.danger);
      this.hpText.setText(`${Math.ceil(me.hp)} / ${me.maxHp}`);
      const info = HULL_INFO[me.hull];
      this.levelText.setText(`${t('hudTeamLevel', { level: v.level })}   ${t(`hull${me.hull}` as never)}${me.lives > 0 ? '   ' + t('livesLeft', { n: me.lives }) : ''}`);
      this.levelText.setColor(info.hex);
      const icons =
        me.weapons.map(([id, lv, evo]) => `${WEAPON_ICON[id]}${evo ? '★' : lv}`).join(' ') +
        (me.passives.length ? '  │  ' + me.passives.map(([id, lv]) => `${PASSIVE_ICON[id]}${lv}`).join(' ') : '');
      if (icons !== this.last.slots) {
        this.last.slots = icons;
        this.slots.setText(icons);
      }
      const ready = me.ult >= 1;
      this.ultFill.width = 110 * Math.min(1, me.ult);
      this.ultText.setText(ready ? `⚡ ${t('ultReady')}` : `⚡ ${Math.floor(me.ult * 100)}%`).setColor(ready ? C.gold : C.dim);
      this.ultBox.setStrokeStyle(ready ? 2 : 1.5, ready ? 0xffd479 : C.line);

      if (!me.alive) {
        this.status.setText(
          me.selfRevive > 0 ? t('selfReviving', { s: Math.ceil(me.selfRevive) }) : v.players.length > 1 ? t('spectating') : t('downed')
        );
      } else this.status.setText('');
    }

    // teammates panel (left, under main panel)
    this.teamBars.clear();
    const mates = v.players.filter((p) => p.slot !== me?.slot);
    while (this.team.length < mates.length) {
      this.team.push(s.add.text(0, 0, '', { fontFamily: FONT, fontSize: '11px', color: '#eaf7ff' }).setScrollFactor(0).setDepth(D));
    }
    this.team.forEach((txt, i) => {
      const p = mates[i];
      if (!p) return txt.setVisible(false);
      const y = 84 + i * 30;
      txt.setVisible(true).setPosition(18, y).setColor(PLAYER_HEX[p.slot]);
      txt.setText(`${p.name}${!p.connected ? ' (offline)' : !p.alive ? ` · ${t('downed')}` : ''}`);
      this.teamBars.fillStyle(C.panel, 0.8).fillRect(16, y + 14, 140, 6);
      this.teamBars.fillStyle(p.alive ? 0x62e6ac : 0x555555, 1).fillRect(16, y + 14, (140 * Math.max(0, p.hp)) / p.maxHp, 6);
    });

    // boss bar
    this.bossBar.clear();
    if (v.bossHp >= 0) {
      const w = 360;
      this.bossBar.fillStyle(0x000000, 0.6).fillRect(VIEW_W / 2 - w / 2 - 2, 44, w + 4, 8);
      this.bossBar.fillStyle(v.bossFinal ? 0xd885ff : 0xff3b4d, 1).fillRect(VIEW_W / 2 - w / 2, 46, w * v.bossHp, 4);
      this.bossLabel.setText(v.bossFinal ? 'SIREN ARBITER' : 'FLAGSHIP').setY(60);
    } else this.bossLabel.setText('');

    this.drawMinimap(v, me);
    this.drawArrows(v, me, camX, camY);
    if (getSave().settings.showFps) this.fps.setText(`${Math.round(s.game.loop.actualFps)} fps · ${v.enemies.length} foes`);
    else this.fps.setText('');
  }

  private drawMinimap(v: ViewState, me: ViewPlayer | undefined): void {
    const g = this.minimap;
    g.clear();
    const w = 120;
    const h = (w * WORLD_H) / WORLD_W;
    const x0 = VIEW_W - w - 12;
    const y0 = 58;
    g.fillStyle(C.panel, 0.65).fillRect(x0, y0, w, h);
    g.lineStyle(1, C.line, 0.9).strokeRect(x0, y0, w, h);
    const sx = w / WORLD_W;
    const sy = h / WORLD_H;
    g.fillStyle(0xff5d6c, 0.6);
    for (let i = 0; i < v.enemies.length; i += 2) {
      const e = v.enemies[i];
      g.fillRect(x0 + e.x * sx, y0 + e.y * sy, 1.5, 1.5);
    }
    for (const e of v.enemies) {
      if (e.kind === 'boss' || e.kind === 'final' || e.kind === 'elite') {
        g.fillStyle(e.kind === 'elite' ? 0xffd479 : 0xff2244, 1).fillCircle(x0 + e.x * sx, y0 + e.y * sy, 3);
      }
    }
    for (const pk of v.pickups) {
      if (pk.kind === 'chest') g.fillStyle(0xffd479, 1).fillRect(x0 + pk.x * sx - 2, y0 + pk.y * sy - 2, 4, 4);
    }
    for (const p of v.players) {
      if (!p.connected) continue;
      g.fillStyle(PLAYER_COLORS[p.slot], 1).fillCircle(x0 + p.x * sx, y0 + p.y * sy, p.slot === me?.slot ? 3.5 : 2.5);
    }
  }

  /** Edge-of-screen arrows pointing at off-screen allies, bosses and chests. */
  private drawArrows(v: ViewState, me: ViewPlayer | undefined, camX: number, camY: number): void {
    const targets: { x: number; y: number; c: number }[] = [];
    for (const p of v.players) if (p.connected && p.slot !== me?.slot) targets.push({ x: p.x, y: p.y - 40, c: p.alive ? PLAYER_COLORS[p.slot] : 0x62e6ac });
    for (const e of v.enemies) if (e.kind === 'boss' || e.kind === 'final') targets.push({ x: e.x, y: e.y - 60, c: 0xff2244 });
    for (const g of v.pickups) if (g.kind === 'chest') targets.push({ x: g.x, y: g.y, c: 0xffd479 });

    while (this.arrows.length < targets.length) {
      this.arrows.push(this.scene.add.image(0, 0, 'px_arrow').setScrollFactor(0).setDepth(D));
    }
    const cx = VIEW_W / 2;
    const cy = VIEW_H / 2;
    this.arrows.forEach((a, i) => {
      const tg = targets[i];
      if (!tg) return a.setVisible(false);
      const sx = tg.x - camX;
      const sy = tg.y - camY;
      if (sx > 20 && sx < VIEW_W - 20 && sy > 20 && sy < VIEW_H - 20) return a.setVisible(false);
      const ang = Math.atan2(sy - cy, sx - cx);
      const m = 30;
      const k = Math.min((cx - m) / Math.abs(Math.cos(ang) || 1e-6), (cy - m) / Math.abs(Math.sin(ang) || 1e-6));
      a.setVisible(true).setPosition(cx + Math.cos(ang) * k, cy + Math.sin(ang) * k).setRotation(ang).setTint(tg.c);
    });
  }

  banner(text: string): void {
    const b = this.scene.add
      .text(VIEW_W / 2, 140, text, { fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: '#ffd479', align: 'center' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(D + 5)
      .setShadow(0, 0, '#ff9a3c', 16, false, true);
    this.scene.tweens.add({ targets: b, y: 112, alpha: 0, duration: 1800, ease: 'Cubic.easeIn', onComplete: () => b.destroy() });
  }

  bannerKey(k: string, v?: Record<string, string | number>): void {
    const vars = { ...(v ?? {}) };
    if (typeof vars.weapon === 'string') vars.weapon = tk(`wpn.${vars.weapon}`);
    if (typeof vars.mod === 'string') vars.name = tk(`mod${vars.mod.charAt(0).toUpperCase()}${vars.mod.slice(1)}`);
    this.banner(tk(k, vars));
  }
}
