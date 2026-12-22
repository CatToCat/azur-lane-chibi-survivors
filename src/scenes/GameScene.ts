import Phaser from 'phaser';
import { sfx, startBgm, stopBgm, type Sfx } from '../game/audio';
import { rewardMultiplier } from '../game/difficulty';
import { activeDifficulty, formatTime, getSave, patch, playerName, recordRun, saveSnapshot } from '../game/save';
import { t, tk, type StringKey } from '../game/strings';
import { getTechBonus } from '../game/tech';
import { C, FONT, VIEW_H, VIEW_W } from '../game/types';
import type { StageId } from '../game/stages';
import { currentRoom, setCurrentRoom } from '../net/room';
import { Session, type SessionMode } from '../net/session';
import type { ViewPlayer, ViewState } from '../net/snapshot';
import { EVOLUTION_PAIR, PASSIVE_ICON, WEAPON_ICON, type Card, type PassiveId, type WeaponId } from '../sim/content';
import { Sim } from '../sim/sim';
import type { RunConfig, SimEvent } from '../sim/types';
import { Hud } from './hud';
import { WorldRenderer } from './render';
import { PLAYER_HEX } from './RosterGrid';
import { button } from './ui';

interface GameData {
  mode: SessionMode;
  shipId?: string;
  stageId?: StageId;
  resume?: boolean;
  cfg?: RunConfig;
}

const OVERLAY_DEPTH = 2000;

export class GameScene extends Phaser.Scene {
  private session!: Session;
  private world!: WorldRenderer;
  private hud!: Hud;
  private view: ViewState | null = null;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private joy = { active: false, id: -1, sx: 0, sy: 0, vx: 0, vy: 0 };
  private joyBase!: Phaser.GameObjects.Arc;
  private joyThumb!: Phaser.GameObjects.Arc;
  private cardOverlay?: Phaser.GameObjects.Container;
  private cardKey = '';
  private cardTimer?: Phaser.GameObjects.Text;
  private pauseOverlay?: Phaser.GameObjects.Container;
  private pausedByText?: Phaser.GameObjects.Text;
  private endOverlay?: Phaser.GameObjects.Container;
  private scoreboard?: Phaser.GameObjects.Container;
  private camTarget!: Phaser.GameObjects.Zone;
  private pauseOpen = false;
  private ended = false;
  private snapTimer = 0;
  private waitTimer = 0;
  private predicted: { x: number; y: number } | null = null;

  constructor() {
    super('Game');
  }

  init(data: GameData): void {
    this.view = null;
    this.cardOverlay = undefined;
    this.cardKey = '';
    this.pauseOverlay = undefined;
    this.endOverlay = undefined;
    this.scoreboard = undefined;
    this.pauseOpen = false;
    this.ended = false;
    this.snapTimer = 0;
    this.waitTimer = 0;
    this.predicted = null;
    this.joy = { active: false, id: -1, sx: 0, sy: 0, vx: 0, vy: 0 };

    const room = currentRoom();
    if (data.mode === 'solo' || !room) {
      let sim: Sim | undefined;
      const snap = getSave().run;
      if (data.resume && snap) sim = Sim.restore(snap.sim) ?? undefined;
      const cfg: RunConfig = sim?.cfg ?? {
        seed: (Math.random() * 2 ** 31) | 0,
        stageId: data.stageId ?? 'solomon',
        difficulty: activeDifficulty(),
        players: [{ slot: 0, peerId: 'local', name: playerName(), shipId: data.shipId ?? 'laffey', tech: getTechBonus() }],
      };
      this.session = new Session('solo', cfg, null, sim);
    } else {
      this.session = new Session(data.mode, data.cfg!, room);
      this.session.onRemoteCtl = (msg) => {
        if (msg.t === 'lobbyReturn') this.scene.start('Lobby');
      };
      room.handlers.onClosed = (reason) => {
        if (!this.ended) this.scene.start('Menu', { error: reason });
      };
    }
  }

  create(): void {
    const cfg = this.session.cfg;
    const obstacles = this.session.sim?.obstacles ?? new Sim({ ...cfg, players: [] }).obstacles;
    this.world = new WorldRenderer(this, cfg.stageId, obstacles);
    this.hud = new Hud(this, () => this.togglePause(), () => this.session.ult());
    this.camTarget = this.add.zone(0, 0, 1, 1);
    this.cameras.main.setBounds(0, 0, 3200, 2400);
    this.cameras.main.startFollow(this.camTarget, false, 0.25, 0.25);
    this.cameras.main.setBackgroundColor(C.bg);
    this.cameras.main.fadeIn(300, 5, 8, 15);

    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,ONE,TWO,THREE,FOUR,ESC,P,SPACE,R,TAB,E') as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.input.keyboard!.addCapture('TAB,SPACE');
    this.setupTouch();
    startBgm();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => stopBgm());

    if (this.session.mode === 'client') {
      this.waitText = this.add
        .text(VIEW_W / 2, VIEW_H / 2, t('connecting'), { fontFamily: FONT, fontSize: '18px', color: C.cyanSoft })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(OVERLAY_DEPTH);
    }
  }

  private waitText?: Phaser.GameObjects.Text;

  // ---------------------------------------------------------------------------
  // input
  // ---------------------------------------------------------------------------

  private readInput(): { mx: number; my: number } {
    if (this.joy.active) return { mx: this.joy.vx, my: this.joy.vy };
    const k = this.keys;
    let mx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let my = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    const pad = this.input.gamepad?.getPad(0);
    if (pad && (Math.abs(pad.leftStick.x) > 0.2 || Math.abs(pad.leftStick.y) > 0.2)) {
      mx = pad.leftStick.x;
      my = pad.leftStick.y;
    }
    const len = Math.hypot(mx, my);
    return len > 1 ? { mx: mx / len, my: my / len } : { mx, my };
  }

  private setupTouch(): void {
    this.joyBase = this.add.circle(0, 0, 52, 0x071526, 0.5).setStrokeStyle(2, C.cyan, 0.8).setScrollFactor(0).setDepth(2400).setVisible(false);
    this.joyThumb = this.add.circle(0, 0, 22, C.cyan, 0.7).setScrollFactor(0).setDepth(2401).setVisible(false);
    this.input.addPointer(2);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch || this.joy.active || this.cardOverlay || this.pauseOverlay || this.endOverlay) return;
      if (p.x > VIEW_W * 0.7 && p.y > VIEW_H * 0.7) return; // ult button area
      this.joy = { active: true, id: p.id, sx: p.x, sy: p.y, vx: 0, vy: 0 };
      this.joyBase.setPosition(p.x, p.y).setVisible(true);
      this.joyThumb.setPosition(p.x, p.y).setVisible(true);
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (!this.joy.active || p.id !== this.joy.id) return;
      const dx = p.x - this.joy.sx;
      const dy = p.y - this.joy.sy;
      const d = Math.hypot(dx, dy);
      if (d < 4) return;
      const c = Math.min(d, 48);
      this.joyThumb.setPosition(this.joy.sx + (dx / d) * c, this.joy.sy + (dy / d) * c);
      const mag = Math.min(1, d / 48);
      this.joy.vx = (dx / d) * mag;
      this.joy.vy = (dy / d) * mag;
    });
    const end = (p: Phaser.Input.Pointer) => {
      if (p.id !== this.joy.id) return;
      this.joy.active = false;
      this.joy.vx = this.joy.vy = 0;
      this.joyBase.setVisible(false);
      this.joyThumb.setVisible(false);
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, end);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, end);
  }

  // ---------------------------------------------------------------------------
  // loop
  // ---------------------------------------------------------------------------

  update(_time: number, delta: number): void {
    const k = this.keys;
    if (Phaser.Input.Keyboard.JustDown(k.ESC) || Phaser.Input.Keyboard.JustDown(k.P)) this.togglePause();
    if (Phaser.Input.Keyboard.JustDown(k.SPACE) || Phaser.Input.Keyboard.JustDown(k.E)) this.session.ult();
    const pad = this.input.gamepad?.getPad(0);
    if (pad?.A && this.view && !this.cardOverlay) this.session.ult();

    const input = this.pauseOpen || this.cardOverlay ? { mx: 0, my: 0 } : this.readInput();
    const { view, events } = this.session.update(delta, input);
    if (!view) {
      this.waitTimer += delta;
      if (this.waitTimer > 15000 && this.waitText) this.waitText.setText(t('err.timeout'));
      return;
    }
    this.waitText?.destroy();
    this.waitText = undefined;
    this.view = view;

    const me = view.players.find((p) => p.slot === this.session.mySlot);
    this.updatePrediction(me, input, delta);
    const focus = this.predicted ?? me ?? view.players[0];
    if (focus) this.camTarget.setPosition(focus.x, focus.y - 40);

    this.world.render(view, this.session.mySlot, this.predicted);
    const cam = this.cameras.main;
    this.hud.update(view, me, cam.worldView.x, cam.worldView.y);
    this.handleEvents(events);
    this.syncCards(me, view);
    this.syncPause(view);
    this.syncScoreboard(view, k.TAB.isDown);
    if (view.outcome && !this.ended) this.showEnd(view);

    if (this.session.mode === 'solo' && !view.outcome) {
      this.snapTimer += delta;
      if (this.snapTimer > 5000) {
        this.snapTimer = 0;
        this.writeSnapshot();
      }
    }
  }

  /** Client-side prediction: move our own ship locally, ease toward the host. */
  private updatePrediction(me: ViewPlayer | undefined, input: { mx: number; my: number }, delta: number): void {
    if (this.session.mode !== 'client' || !me) {
      this.predicted = null;
      return;
    }
    if (!this.predicted || !me.alive || this.view?.picking || this.view?.paused) {
      this.predicted = { x: me.x, y: me.y };
      return;
    }
    const speed = me.speed;
    const dt = delta / 1000;
    this.predicted.x += input.mx * speed * dt;
    this.predicted.y += input.my * speed * dt;
    const err = Math.hypot(me.x - this.predicted.x, me.y - this.predicted.y);
    const pull = err > 160 ? 1 : Math.min(1, dt * 6);
    this.predicted.x += (me.x - this.predicted.x) * pull;
    this.predicted.y += (me.y - this.predicted.y) * pull;
  }

  private handleEvents(events: SimEvent[]): void {
    const reduced = getSave().settings.reducedFlash;
    const mine = this.session.mySlot;
    for (const ev of events) {
      switch (ev.e) {
        case 'blast':
          this.world.blast(ev.x, ev.y, ev.r, ev.c);
          break;
        case 'dmg':
          this.world.damageNumber(ev.x, ev.y, ev.v, ev.crit);
          break;
        case 'kill':
          this.world.sparksAt(ev.x, ev.y, ev.big ? 30 : 6);
          break;
        case 'bolt':
          this.world.bolt(ev.x, ev.y);
          break;
        case 'sfx':
          if (ev.slot === undefined || ev.slot === mine || !ev.n.startsWith('shoot')) sfx(ev.n as Sfx);
          break;
        case 'banner':
          this.hud.bannerKey(ev.k, ev.v);
          break;
        case 'shake':
          if ((ev.slot === undefined || ev.slot === mine) && getSave().settings.shake) this.cameras.main.shake(ev.d, ev.i);
          break;
        case 'flash':
          if (!reduced && (ev.slot === undefined || ev.slot === mine)) {
            this.cameras.main.flash(120, (ev.c >> 16) & 255, (ev.c >> 8) & 255, ev.c & 255, false);
          }
          break;
        case 'hurt':
          if (ev.slot === mine && !reduced) this.cameras.main.flash(80, 120, 10, 20, false);
          break;
        case 'pickup':
          if (ev.slot === mine) {
            const key = ev.k === 'heal' ? 'pickupHeal' : ev.k === 'magnet' ? 'pickupMagnet' : ev.k === 'bomb' ? 'pickupBomb' : 'chestOpened';
            this.hud.banner(t(key));
          }
          if (ev.k === 'bomb' && !reduced) this.cameras.main.flash(200, 255, 240, 200, false);
          break;
        case 'ult': {
          sfx('explosion');
          const p = this.view?.players.find((x) => x.slot === ev.slot);
          this.hud.banner(`${p && this.view!.players.length > 1 ? p.name + ': ' : ''}${t('ultimateActivated')}`);
          if (ev.slot === mine && !reduced) this.cameras.main.flash(160, 255, 255, 255, false);
          break;
        }
        case 'down': {
          const p = this.view?.players.find((x) => x.slot === ev.slot);
          if (p && this.view!.players.length > 1) this.hud.banner(`${p.name} ${t('downed')}`);
          break;
        }
        case 'revive':
          if (ev.slot === mine) this.hud.banner('♥');
          break;
        case 'level':
          break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // level-up cards
  // ---------------------------------------------------------------------------

  private syncCards(me: ViewPlayer | undefined, view: ViewState): void {
    const cards = me?.cards ?? null;
    const key = cards ? JSON.stringify(cards) + me!.rerolls : '';
    if (key !== this.cardKey) {
      this.cardKey = key;
      this.cardOverlay?.destroy();
      this.cardOverlay = undefined;
      if (cards && me) this.openCards(me, cards);
    }
    if (this.cardOverlay && this.cardTimer && me) {
      this.cardTimer.setText(me.cardsT > 0 ? t('autoPickIn', { s: Math.ceil(me.cardsT) }) : '');
    }
    // waiting for teammates
    const waiting = !cards && view.picking ? view.players.filter((p) => p.cards).length : 0;
    if (waiting > 0 && !this.waitingBanner) {
      this.waitingBanner = this.add
        .text(VIEW_W / 2, VIEW_H / 2, '', { fontFamily: FONT, fontSize: '16px', color: C.cyanSoft })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(OVERLAY_DEPTH);
    }
    if (this.waitingBanner) {
      if (waiting > 0) {
        const names = view.players.filter((p) => p.cards).map((p) => p.name).join(', ');
        this.waitingBanner.setText(t('waitingOthers', { n: names }));
      } else {
        this.waitingBanner.destroy();
        this.waitingBanner = undefined;
      }
    }

    if (this.cardOverlay && cards) {
      const k = this.keys;
      const picks = [k.ONE, k.TWO, k.THREE, k.FOUR];
      picks.forEach((key, i) => {
        if (Phaser.Input.Keyboard.JustDown(key) && cards[i]) this.session.pick(i);
      });
      if (Phaser.Input.Keyboard.JustDown(k.R) && me!.rerolls > 0) this.session.reroll();
    }
  }

  private waitingBanner?: Phaser.GameObjects.Text;

  private cardText(c: Card, me: ViewPlayer): { name: string; desc: string; tag: string; icon: string; evo: boolean } {
    if (c.kind === 'heal') return { name: t('card.heal'), desc: t('card.healDesc'), tag: '', icon: '🔧', evo: false };
    if (c.kind === 'gold') return { name: t('card.gold'), desc: t('card.goldDesc'), tag: '', icon: '💰', evo: false };
    if (c.kind === 'weapon') {
      const id = c.id as WeaponId;
      const pair = EVOLUTION_PAIR[id];
      const desc = c.level === 1 ? tk(`wpnDesc.${id}`) : tk(`wpnUp.${Math.min(5, c.level)}`);
      const hasPair = me.passives.some(([p]) => p === pair);
      return {
        name: tk(`wpn.${id}`),
        desc: `${desc}\n\n${t('evoHint', { item: `${PASSIVE_ICON[pair]} ${tk(`pas.${pair}`)}` })}${hasPair ? ' ✔' : ''}`,
        tag: c.level === 1 ? t('newWeapon') : t('levelTag', { n: c.level }),
        icon: WEAPON_ICON[id],
        evo: false,
      };
    }
    const id = c.id as PassiveId;
    return {
      name: tk(`pas.${id}`),
      desc: tk(`pasDesc.${id}`),
      tag: c.level === 1 ? t('newItem') : t('levelTag', { n: c.level }),
      icon: PASSIVE_ICON[id],
      evo: false,
    };
  }

  private openCards(me: ViewPlayer, cards: Card[]): void {
    const o = this.add.container(0, 0).setScrollFactor(0).setDepth(OVERLAY_DEPTH);
    this.cardOverlay = o;
    o.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x03060c, 0.72).setOrigin(0).setInteractive());
    o.add(
      this.add
        .text(VIEW_W / 2, 104, t('level', { level: this.view?.level ?? 1 }), { fontFamily: FONT, fontSize: '30px', fontStyle: 'bold', color: '#eaf7ff' })
        .setOrigin(0.5)
        .setShadow(0, 0, '#4fd1ff', 14, false, true)
    );
    o.add(this.add.text(VIEW_W / 2, 138, t('chooseUpgrade'), { fontFamily: FONT, fontSize: '13px', color: C.dim }).setOrigin(0.5));

    const cw = 236;
    const gap = 20;
    const total = cards.length * cw + (cards.length - 1) * gap;
    const left = (VIEW_W - total) / 2;
    cards.forEach((c, i) => {
      const info = this.cardText(c, me);
      const cx = left + i * (cw + gap) + cw / 2;
      const cy = VIEW_H / 2 + 20;
      const card = this.add.container(cx, cy);
      const isNew = c.level === 1;
      const border = isNew ? 0xffd479 : C.line;
      const bg = this.add.rectangle(0, 0, cw, 220, C.panel, 0.97).setStrokeStyle(2, border).setInteractive({ useHandCursor: true });
      card.add([
        bg,
        this.add.text(0, -78, info.icon, { fontSize: '30px' }).setOrigin(0.5),
        this.add.text(0, -42, info.name, { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: C.cyanSoft }).setOrigin(0.5),
        this.add.text(0, -20, info.tag, { fontFamily: FONT, fontSize: '11px', fontStyle: 'bold', color: isNew ? C.gold : C.dim }).setOrigin(0.5),
        this.add
          .text(0, 30, info.desc, { fontFamily: FONT, fontSize: '13px', color: '#bcd7ea', align: 'center', wordWrap: { width: cw - 30 } })
          .setOrigin(0.5),
        this.add.text(0, 96, `[${i + 1}]`, { fontFamily: FONT, fontSize: '11px', color: C.dim }).setOrigin(0.5),
      ]);
      bg.on('pointerover', () => {
        bg.setStrokeStyle(2, C.cyan).setFillStyle(C.panelHi, 1);
        card.setScale(1.04);
      });
      bg.on('pointerout', () => {
        bg.setStrokeStyle(2, border).setFillStyle(C.panel, 0.97);
        card.setScale(1);
      });
      bg.on('pointerdown', () => this.session.pick(i));
      o.add(card);
      card.setAlpha(0).setY(cy + 20);
      this.tweens.add({ targets: card, alpha: 1, y: cy, duration: 180, delay: i * 50, ease: 'Back.easeOut' });
    });

    if (me.rerolls > 0) {
      const b = button(this, VIEW_W / 2, VIEW_H - 70, `${t('rerollBtn', { left: me.rerolls })}  [R]`, () => this.session.reroll(), {
        w: 200,
        h: 30,
        size: 12,
        color: C.gold,
        accent: 0xffd479,
      });
      b.box.setScrollFactor(0);
      b.label.setScrollFactor(0);
      o.add([b.box, b.label]);
    }
    this.cardTimer = this.add.text(VIEW_W / 2, VIEW_H - 40, '', { fontFamily: FONT, fontSize: '12px', color: C.dim }).setOrigin(0.5);
    o.add(this.cardTimer);
    o.add(this.add.text(VIEW_W / 2, VIEW_H - 24, t('pickHint'), { fontFamily: FONT, fontSize: '11px', color: C.dim }).setOrigin(0.5));
    o.setScrollFactor(0, 0, true);
  }

  // ---------------------------------------------------------------------------
  // pause
  // ---------------------------------------------------------------------------

  private togglePause(): void {
    if (this.ended || !this.view) return;
    if (this.cardOverlay && !this.pauseOpen) return;
    this.pauseOpen = !this.pauseOpen;
    sfx('ui');
    this.session.setPaused(this.pauseOpen, playerName());
    if (!this.pauseOpen) {
      this.pauseOverlay?.destroy();
      this.pauseOverlay = undefined;
    } else {
      this.openPause();
      if (this.session.mode === 'solo') this.writeSnapshot();
    }
  }

  private syncPause(view: ViewState): void {
    // remote pause (someone else paused an online run)
    const remote = view.paused && !this.pauseOpen;
    if (remote && !this.pausedByText) {
      this.pausedByText = this.add
        .text(VIEW_W / 2, VIEW_H / 2, '', { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: '#eaf7ff' })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(OVERLAY_DEPTH + 1);
    }
    if (this.pausedByText) {
      if (remote) this.pausedByText.setText(`⏸ ${t('pausedBy', { name: this.session.pausedBy || '…' })}`);
      else {
        this.pausedByText.destroy();
        this.pausedByText = undefined;
      }
    }
  }

  private openPause(): void {
    const o = this.add.container(0, 0).setScrollFactor(0).setDepth(OVERLAY_DEPTH + 500);
    this.pauseOverlay = o;
    o.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x03060c, 0.76).setOrigin(0).setInteractive());
    o.add(this.add.rectangle(VIEW_W / 2, VIEW_H / 2, 400, 330, C.panel, 0.96).setStrokeStyle(2, C.cyan));
    o.add(
      this.add
        .text(VIEW_W / 2, VIEW_H / 2 - 128, t('pausedTitle'), { fontFamily: FONT, fontSize: '28px', fontStyle: 'bold', color: '#eaf7ff' })
        .setOrigin(0.5)
    );
    const v = this.view!;
    const kills = v.players.reduce((a, p) => a + p.kills, 0);
    o.add(
      this.add
        .text(VIEW_W / 2, VIEW_H / 2 - 92, t('runStats', { time: formatTime(v.time), kills, level: v.level }), { fontFamily: FONT, fontSize: '13px', color: C.dim })
        .setOrigin(0.5)
    );
    if (this.session.isOnline()) {
      o.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 70, t('coopPauseNote'), { fontFamily: FONT, fontSize: '11px', color: C.gold }).setOrigin(0.5));
    }
    const me = v.players.find((p) => p.slot === this.session.mySlot);
    if (me) {
      const lines = me.weapons.map(([id, lv, evo]) => `${WEAPON_ICON[id]} ${evo ? tk(`evo.${id}`) : tk(`wpn.${id}`) + ' ' + t('levelTag', { n: lv })}`);
      lines.push(...me.passives.map(([id, lv]) => `${PASSIVE_ICON[id]} ${tk(`pas.${id}`)} ${t('levelTag', { n: lv })}`));
      o.add(
        this.add
          .text(VIEW_W / 2 + 220, VIEW_H / 2 - 150, lines.join('\n'), { fontFamily: FONT, fontSize: '12px', color: '#cfe8ff', lineSpacing: 4 })
          .setOrigin(0, 0)
      );
    }

    const items: [string, () => void][] = [
      [t('resume'), () => this.togglePause()],
      [t('menuSettings'), () => this.toggleSettingQuick()],
    ];
    if (this.session.mode === 'solo') {
      items.push([t('saveAndExit'), () => {
        this.writeSnapshot();
        this.scene.start('Menu');
      }]);
    }
    items.push([t('quitRun'), () => this.quit()]);
    items.forEach(([label, fn], i) => {
      const b = button(this, VIEW_W / 2, VIEW_H / 2 - 30 + i * 50, label, fn, { w: 280, h: 40 });
      b.box.setScrollFactor(0);
      b.label.setScrollFactor(0);
      o.add([b.box, b.label]);
    });
    o.setScrollFactor(0, 0, true);
  }

  /** Lightweight in-run toggle so players don't lose an online run to change settings. */
  private toggleSettingQuick(): void {
    patch((d) => (d.settings.damageNumbers = !d.settings.damageNumbers));
    this.hud.banner(`${t('damageNumbers')}: ${getSave().settings.damageNumbers ? t('on') : t('off')}`);
  }

  private quit(): void {
    if (this.session.mode === 'solo') {
      const v = this.view!;
      const me = v.players[0];
      recordRun({ shipId: me.shipId, time: v.time, kills: me.kills, level: v.level, isBestTime: false, reward: rewardMultiplier(this.session.cfg.difficulty) });
      this.scene.start('Menu');
    } else if (this.session.mode === 'host') {
      this.session.room?.returnToLobby();
      this.scene.start('Lobby');
    } else {
      setCurrentRoom(null);
      this.scene.start('Menu');
    }
  }

  // ---------------------------------------------------------------------------
  // scoreboard & end
  // ---------------------------------------------------------------------------

  private syncScoreboard(view: ViewState, show: boolean): void {
    if (!show) {
      this.scoreboard?.destroy();
      this.scoreboard = undefined;
      return;
    }
    this.scoreboard?.destroy();
    this.scoreboard = this.buildBoard(view, VIEW_H / 2 - 20, t('scoreboard'));
  }

  private buildBoard(view: ViewState, y: number, heading: string): Phaser.GameObjects.Container {
    const o = this.add.container(0, 0).setScrollFactor(0).setDepth(OVERLAY_DEPTH + 300);
    const h = 70 + view.players.length * 30;
    o.add(this.add.rectangle(VIEW_W / 2, y, 560, h, C.panel, 0.94).setStrokeStyle(1, C.cyan));
    const top = y - h / 2;
    o.add(this.add.text(VIEW_W / 2, top + 20, heading, { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: '#eaf7ff' }).setOrigin(0.5));
    const cols = [VIEW_W / 2 - 250, VIEW_W / 2 - 40, VIEW_W / 2 + 70, VIEW_W / 2 + 180];
    [t('playerNameLabel'), t('resultKills'), t('resultDamage'), ''].forEach((h2, i) =>
      o.add(this.add.text(cols[i], top + 42, h2, { fontFamily: FONT, fontSize: '11px', color: C.dim }))
    );
    [...view.players]
      .sort((a, b) => b.dealt - a.dealt)
      .forEach((p, i) => {
        const yy = top + 62 + i * 30;
        const build = p.weapons.map(([id, lv, evo]) => `${WEAPON_ICON[id]}${evo ? '★' : lv}`).join(' ');
        o.add([
          this.add.text(cols[0], yy, p.name, { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: PLAYER_HEX[p.slot] }),
          this.add.text(cols[1], yy, `${p.kills}`, { fontFamily: FONT, fontSize: '13px', color: '#eaf7ff' }),
          this.add.text(cols[2], yy, `${p.dealt}`, { fontFamily: FONT, fontSize: '13px', color: '#eaf7ff' }),
          this.add.text(cols[3], yy, build, { fontFamily: FONT, fontSize: '12px', color: '#eaf7ff' }),
        ]);
      });
    o.setScrollFactor(0, 0, true);
    return o;
  }

  private showEnd(view: ViewState): void {
    this.ended = true;
    this.cardOverlay?.destroy();
    this.cardOverlay = undefined;
    this.pauseOverlay?.destroy();
    const win = view.outcome === 'victory';
    stopBgm();

    const me = view.players.find((p) => p.slot === this.session.mySlot) ?? view.players[0];
    const res = recordRun({
      shipId: me.shipId,
      time: view.time,
      kills: me.kills,
      level: view.level,
      isBestTime: false,
      reward: rewardMultiplier(this.session.cfg.difficulty) * (view.players.length > 1 ? 1.15 : 1),
      victory: win,
      coop: this.session.isOnline(),
    });

    const o = this.add.container(0, 0).setScrollFactor(0).setDepth(OVERLAY_DEPTH + 800);
    this.endOverlay = o;
    o.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x03060c, 0.84).setOrigin(0).setInteractive());
    o.add(
      this.add
        .text(VIEW_W / 2, 70, win ? t('victory') : t('defeat'), { fontFamily: FONT, fontSize: '40px', fontStyle: 'bold', color: win ? C.gold : '#ff8b96' })
        .setOrigin(0.5)
        .setShadow(0, 0, win ? '#ff9a3c' : '#ff3b4d', 18, false, true)
    );
    const sub = `${win ? t('victorySub') + '   ·   ' : ''}${t('runStats', { time: formatTime(view.time), kills: me.kills, level: view.level })}`;
    o.add(this.add.text(VIEW_W / 2, 112, sub, { fontFamily: FONT, fontSize: '15px', color: '#cfe8ff' }).setOrigin(0.5));
    o.add(this.add.text(VIEW_W / 2, 138, t('resultEarned', { pts: res.earned ?? 0 }) + (res.isBestTime ? `   ·   ${t('newRecord')}` : ''), { fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: C.gold }).setOrigin(0.5));
    o.add(this.buildBoard(view, 260, t(view.players.length > 1 ? 'resultTitleCoop' : 'scoreboard')));

    const add = (x: number, label: string, fn: () => void, active = false) => {
      const b = button(this, x, VIEW_H - 70, label, fn, { w: 220, h: 44, size: 16, active });
      b.box.setScrollFactor(0);
      b.label.setScrollFactor(0);
      o.add([b.box, b.label]);
    };
    if (this.session.mode === 'solo') {
      const p = this.session.cfg.players[0];
      add(VIEW_W / 2 - 120, t('retry'), () => this.scene.restart({ mode: 'solo', shipId: p.shipId, stageId: this.session.cfg.stageId }), true);
      add(VIEW_W / 2 + 120, t('backToMenu'), () => this.scene.start('Menu'));
      this.input.keyboard?.once('keydown-R', () => this.scene.restart({ mode: 'solo', shipId: p.shipId, stageId: this.session.cfg.stageId }));
    } else if (this.session.mode === 'host') {
      add(VIEW_W / 2 - 120, t('backToLobby'), () => {
        this.session.room?.returnToLobby();
        this.scene.start('Lobby');
      }, true);
      add(VIEW_W / 2 + 120, t('leaveRoom'), () => {
        setCurrentRoom(null);
        this.scene.start('Menu');
      });
    } else {
      o.add(this.add.text(VIEW_W / 2, VIEW_H - 110, t('waitingHost'), { fontFamily: FONT, fontSize: '12px', color: C.dim }).setOrigin(0.5));
      add(VIEW_W / 2, t('leaveRoom'), () => {
        setCurrentRoom(null);
        this.scene.start('Menu');
      });
    }
    o.setScrollFactor(0, 0, true);
  }

  private writeSnapshot(): void {
    const sim = this.session.sim;
    if (!sim || sim.outcome || this.session.mode !== 'solo') return;
    saveSnapshot({
      starterId: sim.players[0].shipId,
      savedAt: Date.now(),
      elapsed: sim.time,
      level: sim.level,
      sim: sim.serialize(),
    });
  }
}

// keep the type-only key import used for dynamic lookups
export type _K = StringKey;
