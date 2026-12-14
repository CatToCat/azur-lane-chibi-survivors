import Phaser from 'phaser';
import manifest from '../data/chibis.json';
import { sfx, startBgm, stopBgm } from '../game/audio';
import {
  formatTime,
  getSave,
  recordRun,
  saveSnapshot,
} from '../game/save';
import { t, type StringKey } from '../game/strings';
import { getShipProfile, HULL_INFO, type ShipProfile } from '../game/ships';
import { getTechBonus } from '../game/tech';
import { MODIFIER_INFO, SCRIPTED_EVENTS, type EliteModifier, type WaveEvent } from '../game/waves';
import { getStage, type StageId } from '../game/stages';
import { C, FONT, VIEW_H, VIEW_W, type Chibi, type Stats } from '../game/types';

const CHIBIS = manifest as Chibi[];
const WORLD_W = 2600;
const WORLD_H = 1900;
const MAX_ENEMIES = 130;

type Sprite = Phaser.Physics.Arcade.Sprite;
type Group = Phaser.Physics.Arcade.Group;

interface UpgradeDef {
  id: string;
  max: number;
  /** repeatable cards have no cap and show a plain stack counter */
  repeatable?: boolean;
  /** ultimate weapon evolution card with gold border */
  evolution?: boolean;
  apply: () => void;
}

const ARCHETYPES = {
  small: { h: 66, hp: 8, speed: 106, dmg: 5, xp: 1 },
  normal: { h: 88, hp: 18, speed: 78, dmg: 7, xp: 1 },
  tank: { h: 112, hp: 48, speed: 50, dmg: 10, xp: 3 },
} as const;

type ArchKey = keyof typeof ARCHETYPES;

export class GameScene extends Phaser.Scene {
  // --- runtime state -------------------------------------------------------
  private starter!: Chibi;
  private stageId: StageId = 'solomon';
  private nextEmpAt = 16;
  private nextRippleAt = 0;
  private shipProfile!: ShipProfile;
  private stats!: Stats;
  private hp = 100;
  private level = 1;
  private xp = 0;
  private xpNeed = 6;
  private kills = 0;
  private elapsed = 0;
  private paused = false;
  private dead = false;
  private nextBossAt = 45;
  private invulnUntil = 0;
  private taken = new Map<string, number>();

  // --- objects -------------------------------------------------------------
  private player!: Sprite;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private playerRing!: Phaser.GameObjects.Image;
  private bullets!: Group;
  private sirenBullets!: Group;
  private enemies!: Group;
  private gems!: Group;
  private triggeredEvents = new Set<number>();
  private hitStopActive = false;
  private aegisReady = true;
  private aegisTimer = 0;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private rain!: Phaser.GameObjects.Particles.ParticleEmitter;
  private stormActive = false;
  private nextLightningAt = 0;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  // --- hud -----------------------------------------------------------------
  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;
  private xpFill!: Phaser.GameObjects.Rectangle;
  private timerText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private hullText!: Phaser.GameObjects.Text;
  private killText!: Phaser.GameObjects.Text;
  private lastHud = { hp: -1, level: -1, kills: -1 };
  private overlay?: Phaser.GameObjects.Container;
  private pendingOptions: UpgradeDef[] = [];
  private isPauseMenuOpen = false;
  private toastContainer?: Phaser.GameObjects.Container;
  private rerollsLeft = 0;
  private ultCd = 32;
  private ultTimer = 25; // almost ready at start
  private ultBtn!: Phaser.GameObjects.Rectangle;
  private ultLabel!: Phaser.GameObjects.Text;
  private joyBase?: Phaser.GameObjects.Arc;
  private joyThumb?: Phaser.GameObjects.Arc;
  private joyActive = false;
  private joyVector = new Phaser.Math.Vector2(0, 0);

  private fireTimer = 0;
  private spawnTimer = 0;
  private spawnInterval = 0.85;
  private snapTimer = 0;
  private bestBefore = 0;

  constructor() {
    super('Game');
  }

  init(data: { starterId?: string; stageId?: StageId; resume?: boolean }): void {
    this.stageId = data.stageId ?? 'solomon';
    this.nextEmpAt = 16;
    const snapshot = data.resume ? getSave().run : null;

    this.starter =
      CHIBIS.find((c) => c.id === (snapshot?.starterId ?? data.starterId)) ?? CHIBIS[0];
    this.paused = false;
    this.dead = false;
    this.invulnUntil = 0;
    this.isPauseMenuOpen = false;
    this.toastContainer = undefined;
    this.stormActive = false;
    this.nextLightningAt = 0;
    this.triggeredEvents = new Set<number>();
    this.hitStopActive = false;
    this.aegisReady = true;
    this.aegisTimer = 0;
    this.fireTimer = 0;
    this.spawnTimer = 0;
    this.spawnInterval = 0.85;
    this.snapTimer = 0;
    this.lastHud = { hp: -1, level: -1, kills: -1 };
    this.overlay = undefined;
    this.pendingOptions = [];
    this.pendingLevelUps = 0;

    this.shipProfile = getShipProfile(this.starter.id);
    const wpn = this.shipProfile.weapon;
    const tech = getTechBonus();

    this.stats = {
      damage: Math.round(wpn.damage * tech.dmgMult),
      rate: wpn.rate,
      shots: wpn.shots,
      speed: Math.round(this.shipProfile.speed * tech.speedMult),
      maxHp: Math.round(this.shipProfile.maxHp * tech.hpMult),
      magnet: Math.round(130 * tech.magnetMult),
      pierce: wpn.pierce,
      crit: 0.05,
      regen: 0,
      splashRadius: wpn.splashRadius ?? 0,
      homing: !!wpn.homing,
      evasion: 0,
      xpBonus: 1.0,
      hasAegis: false,
      isEvolved: false,
    };

    this.rerollsLeft = tech.rerolls;
    this.ultTimer = 25;
    this.hp = this.stats.maxHp;
    this.level = 1;
    this.xp = 0;
    this.xpNeed = 6;
    this.kills = 0;
    this.elapsed = 0;
    this.nextBossAt = 45;
    this.taken = new Map();

    if (snapshot) {
      this.stats = { ...snapshot.stats };
      this.hp = Math.min(snapshot.hp, snapshot.stats.maxHp);
      this.level = snapshot.level;
      this.xp = snapshot.xp;
      this.xpNeed = snapshot.xpNeed;
      this.kills = snapshot.kills;
      this.elapsed = snapshot.elapsed;
      this.nextBossAt = Math.floor(snapshot.elapsed / 45) * 45 + 45;
      this.taken = new Map(Object.entries(snapshot.taken));
    }
  }

  create(): void {
    this.makeTextures();
    this.buildWorld();
    this.buildPlayer();
    this.buildGroups();
    this.buildHud();
    this.bindCollisions();

    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,LEFT,DOWN,RIGHT,R,ONE,TWO,THREE,ESC,P,SPACE'
    ) as Record<string, Phaser.Input.Keyboard.Key>;

    // Keep shadow & ally ring locked to player position AFTER physics steps,
    // eliminating the 1-frame displacement lag when moving.
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, () => {
      if (this.player && this.playerShadow && this.playerRing) {
        this.playerShadow.setPosition(this.player.x, this.player.y - 4);
        this.playerRing.setPosition(this.player.x, this.player.y - 2);
      }
    });

    this.cameras.main.fadeIn(300, 5, 8, 15);
    startBgm();

    this.setupTouchControls();

    // Persist immediately so "Continue" is available even if the tab is closed
    // before the first autosave tick.
    this.writeSnapshot();
  }

  // =========================================================================
  // setup
  // =========================================================================

  private makeTextures(): void {
    if (this.textures.exists('px_bullet')) return;

    const g = this.add.graphics();

    // bullet: soft cyan orb
    g.fillStyle(C.cyan, 0.25);
    g.fillCircle(9, 9, 9);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(9, 9, 5);
    g.generateTexture('px_bullet', 18, 18);
    g.clear();

    // xp gem
    g.fillStyle(C.xp, 0.25);
    g.fillCircle(8, 8, 8);
    g.fillStyle(C.xp, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(8, 1),
        new Phaser.Math.Vector2(14, 8),
        new Phaser.Math.Vector2(8, 15),
        new Phaser.Math.Vector2(2, 8),
      ],
      true
    );
    g.generateTexture('px_gem', 16, 16);
    g.clear();

    // water ripple for chibi footsteps
    g.lineStyle(1.5, 0x4fd1ff, 0.5);
    g.strokeEllipse(16, 8, 30, 14);
    g.generateTexture('px_ripple', 32, 16);
    g.clear();

    // spark
    g.fillStyle(0xffffff, 1);
    g.fillCircle(3, 3, 3);
    g.generateTexture('px_spark', 6, 6);
    g.clear();

    // torpedo (cyan/blue pill with nose and bubble fins)
    g.fillStyle(0x00e1ff, 1);
    g.fillRoundedRect(0, 2, 22, 8, 4);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(18, 6, 3);
    g.fillStyle(0x0088cc, 0.8);
    g.fillRect(2, 0, 4, 12);
    g.generateTexture('px_torpedo', 24, 12);
    g.clear();

    // heavy shell (battleship golden explosive armor-piercer)
    g.fillStyle(0xffb338, 1);
    g.fillRoundedRect(0, 2, 22, 10, 4);
    g.fillStyle(0xfff0aa, 1);
    g.fillCircle(18, 7, 3);
    g.fillStyle(0xff5522, 0.9);
    g.fillRect(2, 1, 4, 12);
    g.generateTexture('px_shell', 24, 14);
    g.clear();

    // carrier aircraft (mini fighter plane silhouette)
    g.fillStyle(0xb28cff, 1);
    // fuselage
    g.fillRect(4, 8, 16, 6);
    // wings
    g.fillRect(10, 0, 5, 22);
    // tail
    g.fillRect(4, 4, 3, 14);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(19, 11, 2);
    g.generateTexture('px_plane', 24, 22);
    g.clear();

    // siren hostile projectile (glowing red-purple orb)
    g.fillStyle(0xff1f6d, 0.35);
    g.fillCircle(8, 8, 8);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(8, 8, 4);
    g.fillStyle(0xff0044, 1);
    g.fillCircle(8, 8, 2);
    g.generateTexture('px_siren_bullet', 16, 16);
    g.clear();

    // elite shield barrier
    g.lineStyle(3, 0x4fd1ff, 0.95);
    g.strokeCircle(28, 28, 25);
    g.fillStyle(0x4fd1ff, 0.18);
    g.fillCircle(28, 28, 25);
    g.generateTexture('px_shield', 56, 56);
    g.clear();
    // explosive splash blast ring
    g.lineStyle(4, 0xff8b3d, 0.9);
    g.strokeCircle(40, 40, 36);
    g.fillStyle(0xffe279, 0.35);
    g.fillCircle(40, 40, 28);
    g.generateTexture('px_blast', 80, 80);
    g.clear();


    // Mirror Sea floor tile (cyan/magenta digital grid)
    g.fillStyle(0x061424, 1);
    g.fillRect(0, 0, 64, 64);
    g.lineStyle(1, 0x1f466b, 0.65);
    g.strokeRect(0, 0, 64, 64);
    g.lineStyle(1, 0xff1f6d, 0.4);
    g.strokeCircle(32, 32, 14);
    g.generateTexture('px_floor_mirror', 64, 64);
    g.clear();

    // Arctic Convoy floor tile (glacial blue with ice frost)
    g.fillStyle(0x0c2238, 1);
    g.fillRect(0, 0, 64, 64);
    g.lineStyle(1, 0x5cbbe8, 0.45);
    g.strokeRect(0, 0, 64, 64);
    g.lineStyle(1, 0x8fe3ff, 0.3);
    g.lineBetween(0, 0, 32, 32);
    g.lineBetween(32, 32, 64, 12);
    g.generateTexture('px_floor_arctic', 64, 64);
    g.clear();

    // Iceberg obstacle (arctic stage)
    g.fillStyle(0x8fe3ff, 0.85);
    g.fillPoints([
      new Phaser.Math.Vector2(24, 4),
      new Phaser.Math.Vector2(44, 16),
      new Phaser.Math.Vector2(40, 42),
      new Phaser.Math.Vector2(8, 38),
      new Phaser.Math.Vector2(4, 18),
    ], true);
    g.generateTexture('px_iceberg', 48, 48);
    g.clear();
    // arena floor grid tile (64x64) - rendered as a TileSprite for silky-smooth
    // hardware scrolling without the line-flicker of raw Graphics lines.
    g.fillStyle(0x071120, 1);
    g.fillRect(0, 0, 64, 64);
    g.lineStyle(1, 0x123350, 0.65);
    g.strokeRect(0, 0, 64, 64);
    g.generateTexture('px_floor_tile', 64, 64);
    g.clear();

    // hostile marker ring (under enemy feet)
    g.lineStyle(3, 0xff5d6c, 0.85);
    g.strokeEllipse(24, 10, 44, 18);
    g.generateTexture('px_ring', 48, 20);
    g.clear();

    g.lineStyle(3, 0x4fd1ff, 0.9);
    g.strokeEllipse(30, 12, 56, 22);
    g.generateTexture('px_ring_ally', 60, 24);
    g.clear();

    // boss aura
    g.fillStyle(0xff4b60, 0.16);
    g.fillCircle(64, 64, 62);
    g.fillStyle(0xff4b60, 0.1);
    g.fillCircle(64, 64, 44);
    g.generateTexture('px_aura', 128, 128);
    g.destroy();
  }

  private buildWorld(): void {
    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
    // Atmospheric rain particles that activate during storm phase (t > 90s)
    this.rain = this.add.particles(0, 0, 'px_spark', {
      x: { min: 0, max: WORLD_W },
      y: 0,
      lifespan: 1100,
      speedY: { min: 380, max: 540 },
      speedX: { min: -110, max: -70 },
      scaleY: { start: 2.2, end: 0.4 },
      scaleX: 0.3,
      alpha: { start: 0.35, end: 0 },
      quantity: 2,
      emitting: false,
    }) as Phaser.GameObjects.Particles.ParticleEmitter;
    this.rain.setDepth(18);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.setBackgroundColor(C.bg);

    // Smooth hardware-tiled grid floor
    const stg = getStage(this.stageId);
    this.add
      .tileSprite(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, stg.floorTexture)
      .setDepth(0);

    // Stage hazards
    if (this.stageId === 'arctic') {
      const rnd = new Phaser.Math.RandomDataGenerator(['ice']);
      for (let i = 0; i < 14; i++) {
        const ix = rnd.between(120, WORLD_W - 120);
        const iy = rnd.between(120, WORLD_H - 120);
        const ice = this.physics.add.staticImage(ix, iy, 'px_iceberg').setDepth(8);
        this.physics.add.collider(this.enemies, ice);
        this.physics.add.collider(this.bullets, ice, (bObj) => {
          (bObj as Sprite).disableBody(true, true);
        });
      }
    }

    const ground = this.add.graphics().setDepth(1);

    // arena border glow
    ground.lineStyle(3, C.cyan, 0.35);
    ground.strokeRect(2, 2, WORLD_W - 4, WORLD_H - 4);

    // deco: a few ocean-ish light pools
    ground.fillStyle(0x0d2a44, 0.28);
    const rnd = new Phaser.Math.RandomDataGenerator(['azl']);
    for (let i = 0; i < 26; i++) {
      ground.fillCircle(rnd.between(0, WORLD_W), rnd.between(0, WORLD_H), rnd.between(60, 160));
    }
  }

  private buildPlayer(): void {
    const x = WORLD_W / 2;
    const y = WORLD_H / 2;

    this.playerShadow = this.add
      .ellipse(x, y, 62, 18, 0x000000, 0.35)
      .setDepth(9);

    this.playerRing = this.add.image(x, y - 2, 'px_ring_ally').setDepth(9).setAlpha(0.75);

    this.player = this.physics.add
      .sprite(x, y, this.starter.id)
      .setOrigin(0.5, 1)
      .setDepth(20);

    const scale = 96 / this.player.height;
    this.player.setScale(scale);
    this.feetBody(this.player, 26, 16);

    // Idle breathing & gentle water buoyancy sway
    this.tweens.add({
      targets: this.player,
      scaleY: scale * 0.96,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setCollideWorldBounds(true);

    // Lock the camera directly to the player (lerp 1, roundPixels false).
    // The player stays dead-center in the screen, eliminating all camera jitter,
    // rubber-banding and motion sickness.
    this.cameras.main.startFollow(this.player, false, 1, 1);
  }

  private buildGroups(): void {
    this.bullets = this.physics.add.group({
      classType: Phaser.Physics.Arcade.Image,
      maxSize: 220,
      allowGravity: false,
    });
    this.sirenBullets = this.physics.add.group({
      classType: Phaser.Physics.Arcade.Image,
      maxSize: 120,
      allowGravity: false,
    });
    this.enemies = this.physics.add.group({ allowGravity: false });
    this.gems = this.physics.add.group({ allowGravity: false });

    this.sparks = this.add.particles(0, 0, 'px_spark', {
      speed: { min: 60, max: 190 },
      lifespan: 320,
      scale: { start: 0.8, end: 0 },
      alpha: { start: 1, end: 0 },
      quantity: 0,
      emitting: false,
      blendMode: 'ADD',
    }) as Phaser.GameObjects.Particles.ParticleEmitter;
    this.sparks.setDepth(30);
  }

  private bindCollisions(): void {
    this.physics.add.overlap(this.bullets, this.enemies, (bObj, eObj) => {
      this.onBulletHit(bObj as Sprite, eObj as Sprite);
    });

    this.physics.add.overlap(this.player, this.gems, (_p, gObj) => {
      this.collectGem(gObj as Sprite);
    });

    this.physics.add.overlap(this.player, this.enemies, (_p, eObj) => {
      this.onContact(eObj as Sprite);
    });

    this.physics.add.overlap(this.player, this.sirenBullets, (_p, bObj) => {
      const b = bObj as Sprite;
      if (!b.active) return;
      b.disableBody(true, true);
      this.onContactDamage(12);
    });
  }

  private buildHud(): void {
    const width = VIEW_W;
    const height = VIEW_H;
    const ui = this.add.container(0, 0).setScrollFactor(0).setDepth(1000);

    const panel = this.add
      .rectangle(16, 12, 290, 72, C.panel, 0.8)
      .setOrigin(0, 0)
      .setStrokeStyle(1, C.line, 0.9);

    this.levelText = this.add.text(26, 17, '', {
      fontFamily: FONT,
      fontSize: '13px',
      color: C.cyanSoft,
    });

    const info = HULL_INFO[this.shipProfile.hull];
    const wpnKey = ('wpn' + this.shipProfile.weapon.type.charAt(0).toUpperCase() + this.shipProfile.weapon.type.slice(1)) as any;
    const hullKey = ('hull' + this.shipProfile.hull) as any;

    this.hullText = this.add.text(
      26,
      32,
      `${t(hullKey)}  [${t(wpnKey)}]`,
      { fontFamily: FONT, fontSize: '11px', fontStyle: 'bold', color: info.hex }
    );

    const hpBg = this.add.rectangle(26, 54, 206, 12, 0x0a2233).setOrigin(0, 0.5);
    this.hpFill = this.add.rectangle(26, 54, 206, 12, C.danger).setOrigin(0, 0.5);
    this.hpText = this.add
      .text(26, 64, '', { fontFamily: FONT, fontSize: '11px', color: C.dim })
      .setOrigin(0, 0);

    this.timerText = this.add
      .text(width / 2, 22, '00:00', {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#eaf7ff',
      })
      .setOrigin(0.5, 0)
      .setShadow(0, 0, '#4fd1ff', 12, false, true);

    this.killText = this.add
      .text(width - 184, 24, '', { fontFamily: FONT, fontSize: '14px', color: C.gold })
      .setOrigin(1, 0);

    // Save button
    const saveBtn = this.add
      .rectangle(width - 122, 33, 72, 28, C.panel, 0.85)
      .setStrokeStyle(1, C.line)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    const saveLabel = this.add
      .text(width - 122, 33, `💾 ${t('hudSave')}`, { fontFamily: FONT, fontSize: '12px', color: C.cyanSoft })
      .setOrigin(0.5);
    saveBtn.on('pointerover', () => {
      saveBtn.setStrokeStyle(1, C.cyan);
      saveBtn.setFillStyle(C.panelHi, 1);
    });
    saveBtn.on('pointerout', () => {
      saveBtn.setStrokeStyle(1, C.line);
      saveBtn.setFillStyle(C.panel, 0.85);
    });
    saveBtn.on('pointerdown', () => {
      sfx('ui');
      this.writeSnapshot();
      this.showToast(t('savedToast'));
    });

    // Pause button
    const pauseBtn = this.add
      .rectangle(width - 44, 33, 72, 28, C.panel, 0.85)
      .setStrokeStyle(1, C.line)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    const pauseLabel = this.add
      .text(width - 44, 33, `⏸ ${t('hudPause')}`, { fontFamily: FONT, fontSize: '12px', color: '#eaf7ff' })
      .setOrigin(0.5);
    pauseBtn.on('pointerover', () => {
      pauseBtn.setStrokeStyle(1, C.cyan);
      pauseBtn.setFillStyle(C.panelHi, 1);
    });
    pauseBtn.on('pointerout', () => {
      pauseBtn.setStrokeStyle(1, C.line);
      pauseBtn.setFillStyle(C.panel, 0.85);
    });
    pauseBtn.on('pointerdown', () => {
      sfx('ui');
      this.openPauseMenu();
    });

    const xpBg = this.add.rectangle(24, height - 18, width - 48, 8, 0x0a2233).setOrigin(0, 0.5);
    this.xpFill = this.add.rectangle(24, height - 18, 0, 8, C.xp).setOrigin(0, 0.5);

    // Ultimate skill button (bottom-right above XP bar)
    const ultBtn = this.add
      .rectangle(width - 70, height - 52, 108, 36, C.panel, 0.9)
      .setStrokeStyle(1.5, C.line)
      .setInteractive({ useHandCursor: true });
    this.ultBtn = ultBtn;

    const ultLabel = this.add
      .text(width - 70, height - 52, '⚡ 80%', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: C.dim })
      .setOrigin(0.5);
    this.ultLabel = ultLabel;

    ultBtn.on('pointerdown', () => {
      this.triggerUltimate();
    });

    ui.add([ultBtn, ultLabel]);
    ui.add([
      panel,
      this.levelText,
      this.hullText,
      hpBg,
      this.hpFill,
      this.hpText,
      this.timerText,
      this.killText,
      saveBtn,
      saveLabel,
      pauseBtn,
      pauseLabel,
      xpBg,
      this.xpFill,
    ]);
    ui.setScrollFactor(0, 0, true);
  }

  private feetBody(sprite: Sprite, wPx: number, hPx: number): void {
    const s = sprite.scaleX || 1;
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(wPx / s, hPx / s);
    body.setOffset((sprite.width - wPx / s) / 2, sprite.height - hPx / s);
    body.setAllowGravity(false);
  }

  // =========================================================================
  // main loop
  // =========================================================================

  update(_time: number, delta: number): void {
    if (this.input.keyboard?.checkDown(this.keys.R, 200) && (this.dead || this.paused)) {
      this.scene.restart({ starterId: this.starter.id });
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC) || Phaser.Input.Keyboard.JustDown(this.keys.P)) {
      if (!this.dead) {
        if (this.isPauseMenuOpen) {
          this.closePauseMenu();
        } else if (!this.paused) {
          this.openPauseMenu();
        }
      }
      return;
    }
    if (this.paused && this.pendingOptions.length > 0) {
      const k = this.keys;
      if (Phaser.Input.Keyboard.JustDown(k.ONE)) this.chooseUpgrade(this.pendingOptions[0]);
      else if (Phaser.Input.Keyboard.JustDown(k.TWO)) this.chooseUpgrade(this.pendingOptions[1]);
      else if (Phaser.Input.Keyboard.JustDown(k.THREE)) this.chooseUpgrade(this.pendingOptions[2]);
      return;
    }
    if (this.dead || this.paused) return;

    const dt = Math.min(delta, 50) / 1000;
    this.elapsed += dt;

    this.movePlayer();
    this.tickFire(dt);
    this.tickSpawner(dt);
    this.tickEnemies();
    this.tickBullets(dt);
    this.tickSirenBullets(dt);
    this.tickBossPatterns(dt);
    this.tickGems();
    this.tickRegen(dt);
    if (this.stats.hasAegis && !this.aegisReady) {
      this.aegisTimer += dt;
      if (this.aegisTimer >= 25) {
        this.aegisReady = true;
        this.aegisTimer = 0;
        this.showToast('AEGIS READY');
      }
    }
    this.tickHud();

    // Mirror Sea periodic EMP hazard pulse
    if (this.stageId === 'mirror' && this.elapsed >= this.nextEmpAt) {
      this.nextEmpAt = this.elapsed + 18;
      this.triggerEmpPulse();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) {
      this.triggerUltimate();
    }

    if (!this.dead && !this.paused) {
      if (this.ultTimer < this.ultCd) {
        this.ultTimer += dt;
        const pct = Math.min(100, Math.floor((this.ultTimer / this.ultCd) * 100));
        if (this.ultTimer >= this.ultCd) {
          this.ultLabel.setText('⚡ READY').setColor(C.gold);
          this.ultBtn.setStrokeStyle(2, 0xffd479);
          sfx('levelup');
          this.showToast(t('ultimateReady'));
        } else {
          this.ultLabel.setText(`⚡ ${pct}%`).setColor(C.dim);
          this.ultBtn.setStrokeStyle(1, C.line);
        }
      }
    }

    // Dynamic storm transition at 90s
    if (this.elapsed >= 90 && !this.stormActive) {
      this.stormActive = true;
      this.rain.start();
      this.showBanner(t('stormWarning'));
      this.nextLightningAt = this.elapsed + 18;
    }

    if (this.stormActive && this.elapsed >= this.nextLightningAt) {
      this.nextLightningAt = this.elapsed + Phaser.Math.Between(18, 28);
      this.cameras.main.flash(70, 180, 210, 255, false);
      sfx('shoot_shell');
    }

    this.snapTimer += dt;
    if (this.snapTimer >= 5) {
      this.snapTimer = 0;
      this.writeSnapshot();
    }
  }

  private movePlayer(): void {
    let vx = 0;
    let vy = 0;

    if (this.joyActive && this.joyVector.lengthSq() > 0.01) {
      vx = this.joyVector.x;
      vy = this.joyVector.y;
    } else {
      const k = this.keys;
      const kx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
      const ky = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        const norm = new Phaser.Math.Vector2(kx, ky).normalize();
        vx = norm.x;
        vy = norm.y;
      }
    }

    this.playerBody.setVelocity(vx * this.stats.speed, vy * this.stats.speed);

    if (vx !== 0) this.player.setFlipX(vx < 0);

    // chibi bob while walking (visual only: squash the shadow, never the body)
    const walking = vx !== 0 || vy !== 0;
    const bob = walking ? Math.sin(this.time.now / 90) * 0.08 : 0;
    this.playerShadow.setScale(1 - bob, 1 - bob);

    if (walking) {
      this.player.setRotation(vx * 0.08);
      if (this.time.now > this.nextRippleAt) {
        this.nextRippleAt = this.time.now + 180;
        this.spawnWaterRipple(this.player.x, this.player.y - 4);
      }
    } else {
      this.player.setRotation(0);
    }
  }

  private tickFire(dt: number): void {
    this.fireTimer -= dt * 1000;
    if (this.fireTimer > 0) return;

    const wpn = this.shipProfile.weapon;
    const target = this.nearestEnemy(wpn.range);
    if (!target) {
      this.fireTimer = 80;
      return;
    }
    this.fireTimer = this.stats.rate;

    const base = Phaser.Math.Angle.Between(this.player.x, this.player.y - 40, target.x, target.y - 20);
    const spread = wpn.spread;

    for (let i = 0; i < this.stats.shots; i++) {
      const offset = (i - (this.stats.shots - 1) / 2) * spread;
      this.spawnBullet(base + offset, wpn.type);
    }
    this.player.setFlipX(target.x < this.player.x);
    this.playAttackRecoil(base);

    // Audio cue per weapon archetype
    switch (wpn.type) {
      case 'torpedo':
        sfx('shoot_torpedo');
        break;
      case 'salvo':
        sfx('shoot_shell');
        this.shake(90, 0.006);
        break;
      case 'planes':
        sfx('shoot_plane');
        break;
      case 'rapid':
      default:
        sfx('shoot');
        break;
    }
  }

  private spawnBullet(angle: number, type: string): void {
    let texture = 'px_bullet';
    let ttl = 0.95;
    let scale = 1.3;
    let blend = Phaser.BlendModes.ADD;

    if (type === 'torpedo') {
      texture = 'px_torpedo';
      ttl = 1.2;
      scale = 1.25;
      blend = Phaser.BlendModes.NORMAL;
    } else if (type === 'salvo') {
      texture = 'px_shell';
      ttl = 1.1;
      scale = 1.35;
      blend = Phaser.BlendModes.NORMAL;
    } else if (type === 'planes') {
      texture = 'px_plane';
      ttl = 2.4;
      scale = 1.15;
      blend = Phaser.BlendModes.NORMAL;
    }

    const b = this.bullets.get(this.player.x, this.player.y - 44, texture) as Sprite | null;
    if (!b) return;
    b.setTexture(texture);
    b.enableBody(true, this.player.x, this.player.y - 44, true, true);
    b.setDepth(25).setBlendMode(blend).setScale(scale);

    const bBody = b.body as Phaser.Physics.Arcade.Body;
    bBody.setAllowGravity(false);

    const spd = this.shipProfile.weapon.speed;
    bBody.setVelocity(Math.cos(angle) * spd, Math.sin(angle) * spd);

    b.setData('ttl', ttl);
    b.setData('hits', 0);
    b.setData('type', type);
    b.setData('speed', spd);
    b.setData('homing', this.stats.homing);
    b.setData('splashRadius', this.stats.splashRadius);
    b.setRotation(angle);
  }

  private nearestEnemy(range: number): Sprite | null {
    let best: Sprite | null = null;
    let bestD = range * range;
    for (const obj of this.enemies.getChildren()) {
      const e = obj as Sprite;
      if (!e.active) continue;
      const d = Phaser.Math.Distance.Squared(this.player.x, this.player.y - 40, e.x, e.y - 20);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private tickSpawner(dt: number): void {
    // Check scripted wave director events
    for (const evt of SCRIPTED_EVENTS) {
      if (this.elapsed >= evt.at && !this.triggeredEvents.has(evt.at)) {
        this.triggeredEvents.add(evt.at);
        this.handleWaveEvent(evt);
      }
    }

    // Periodic boss fallback after 4 minutes
    if (this.elapsed >= this.nextBossAt && this.elapsed > 240) {
      this.spawnBoss();
      this.nextBossAt += 60;
    }

    this.spawnInterval = Math.max(0.22, 0.78 - this.elapsed * 0.0045);
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = this.spawnInterval;

    if (this.enemies.countActive(true) >= MAX_ENEMIES) return;

    const t = this.elapsed;
    const rnd = Math.random();
    let key: ArchKey = 'normal';
    if (t < 25) key = rnd < 0.8 ? 'small' : 'normal';
    else if (t < 80) key = rnd < 0.45 ? 'small' : rnd < 0.85 ? 'normal' : 'tank';
    else key = rnd < 0.3 ? 'small' : rnd < 0.7 ? 'normal' : 'tank';

    const batch = t > 60 && Math.random() < 0.35 ? 2 : 1;
    for (let i = 0; i < batch; i++) this.spawnEnemy(key);
  }

  private handleWaveEvent(evt: WaveEvent): void {
    if (evt.type === 'boss') {
      this.showBanner(t('bossWarning'));
      this.spawnBoss(evt.modifier);
    } else if (evt.type === 'swarm') {
      this.showBanner(t('swarmWarning'));
      sfx('boss');
      const count = evt.count || 24;
      for (let i = 0; i < count; i++) {
        this.time.delayedCall(i * 120, () => {
          if (!this.dead && !this.paused) this.spawnEnemy('small');
        });
      }
    } else if (evt.type === 'elite') {
      const mod = evt.modifier || 'swift';
      const info = MODIFIER_INFO[mod];
      this.showBanner(t('eliteWarning', { name: info.name }));
      this.spawnElite(mod);
    } else if (evt.type === 'pincer') {
      this.showBanner(evt.label || 'PINCER ATTACK');
      const count = evt.count || 24;
      for (let i = 0; i < count; i++) {
        this.time.delayedCall(i * 140, () => {
          if (!this.dead && !this.paused) this.spawnEnemy(i % 2 === 0 ? 'normal' : 'tank');
        });
      }
    }
  }

  private spawnElite(mod: EliteModifier): void {
    const p = this.spawnPoint();
    const pool = CHIBIS.filter((c) => c.id !== this.starter.id);
    const c = pool[Math.floor(Math.random() * pool.length)];

    const e = this.enemies.create(p.x, p.y, c.id) as Sprite;
    if (!e) return;

    e.setOrigin(0.5, 1).setDepth(11);
    e.setScale(96 / e.height);
    this.feetBody(e, 26, 16);

    const baseHp = 90 * (1 + this.elapsed / 60);
    const info = MODIFIER_INFO[mod];

    e.setData('hp', baseHp);
    e.setData('maxHp', baseHp);
    e.setData('speed', (mod === 'swift' ? 140 : 85) * (1 + this.elapsed / 450));
    e.setData('dmg', 12);
    e.setData('xp', 5);
    e.setData('flashUntil', 0);
    e.setData('isElite', true);
    e.setData('modifier', mod);

    if (mod === 'shielded') {
      e.setData('shieldHp', baseHp * 0.6);
      const shield = this.add.image(p.x, p.y - 44, 'px_shield').setDepth(12).setAlpha(0.85);
      e.setData('shieldImg', shield);
    }

    const ring = this.add
      .image(p.x, p.y - 2, 'px_ring')
      .setDepth(9)
      .setAlpha(0.9)
      .setScale(1.4)
      .setTint(info.color);
    e.setData('ring', ring);
  }

  private spawnPoint(): Phaser.Math.Vector2 {
    const radius = Math.max(VIEW_W, VIEW_H) * 0.74;
    const a = Math.random() * Math.PI * 2;
    return new Phaser.Math.Vector2(
      Phaser.Math.Clamp(this.player.x + Math.cos(a) * radius, 40, WORLD_W - 40),
      Phaser.Math.Clamp(this.player.y + Math.sin(a) * radius, 40, WORLD_H - 40)
    );
  }

  private spawnEnemy(key: ArchKey): void {
    const a = ARCHETYPES[key];
    const p = this.spawnPoint();
    const pool = CHIBIS.filter((c) => c.id !== this.starter.id);
    const c = pool[Math.floor(Math.random() * pool.length)];

    const e = this.enemies.create(p.x, p.y, c.id) as Sprite;
    if (!e) return;
    e.setOrigin(0.5, 1).setDepth(10);
    e.setScale(a.h / e.height);
    this.feetBody(e, 20, 12);

    const hpScale = 1 + this.elapsed / 55;
    e.setData('hp', a.hp * hpScale);
    e.setData('maxHp', a.hp * hpScale);
    e.setData('speed', a.speed * (1 + this.elapsed / 400));
    e.setData('dmg', a.dmg);
    e.setData('xp', a.xp);
    e.setData('flashUntil', 0);
    const ring = this.add
      .image(p.x, p.y - 2, 'px_ring')
      .setDepth(9)
      .setAlpha(0.5)
      .setScale(a.h / 70);
    e.setData('ring', ring);
    body(e).setVelocity(0, 0);
  }

  private spawnBoss(mod?: EliteModifier): void {
    sfx('boss');
    const pool = CHIBIS.filter((c) => c.id !== this.starter.id);
    const c = pool[Math.floor(Math.random() * pool.length)];
    const p = this.spawnPoint();

    const boss = this.enemies.create(p.x, p.y, c.id) as Sprite;
    boss.setOrigin(0.5, 1).setDepth(15);
    boss.setScale(176 / boss.height);
    this.feetBody(boss, 46, 20);

    const hp = 360 + this.elapsed * 7.5;
    boss.setData('hp', hp);
    boss.setData('maxHp', hp);
    boss.setData('speed', 52);
    boss.setData('dmg', 22);
    boss.setData('xp', 25);
    boss.setData('boss', true);
    boss.setData('flashUntil', 0);
    boss.setData('enraged', false);
    boss.setData('nextBarrage', this.time.now + 3800);
    if (mod) boss.setData('modifier', mod);

    const ring = this.add
      .image(p.x, p.y - 2, 'px_ring')
      .setDepth(9)
      .setAlpha(0.95)
      .setScale(2.7)
      .setTint(0xff2244);
    boss.setData('ring', ring);

    const aura = this.add.image(p.x, p.y - 88, 'px_aura').setDepth(11);
    boss.setData('aura', aura);

    this.tweens.add({
      targets: aura,
      scale: 1.35,
      alpha: 0.8,
      duration: 650,
      yoyo: true,
      repeat: -1,
    });
  }

  private tickBossPatterns(_dt: number): void {
    const now = this.time.now;
    for (const obj of this.enemies.getChildren()) {
      const e = obj as Sprite;
      if (!e.active || !e.getData('boss')) continue;

      const hp = e.getData('hp') as number;
      const maxHp = e.getData('maxHp') as number;
      const enraged = !!e.getData('enraged');

      // Phase 2: Enrage at 50% HP
      if (hp <= maxHp * 0.5 && !enraged) {
        e.setData('enraged', true);
        e.setData('speed', (e.getData('speed') as number) * 1.35);
        this.shake(200, 0.015);
        sfx('boss');
        this.showBanner(t('enrageWarning'));
        this.cameras.main.flash(180, 220, 30, 50, false);
      }

      // Telegraphed Siren bullet barrage
      const nextBarrage = (e.getData('nextBarrage') as number) || 0;
      if (now >= nextBarrage) {
        const cd = enraged ? 3200 : 4800;
        e.setData('nextBarrage', now + cd);
        this.fireBossBarrage(e, enraged ? 12 : 8);
      }
    }
  }

  private fireBossBarrage(boss: Sprite, count: number): void {
    sfx('shoot_shell');
    const startAngle = Phaser.Math.Angle.Between(boss.x, boss.y - 60, this.player.x, this.player.y - 40);
    const step = (Math.PI * 2) / count;

    for (let i = 0; i < count; i++) {
      const a = startAngle + i * step;
      const b = this.sirenBullets.get(boss.x, boss.y - 60, 'px_siren_bullet') as Sprite | null;
      if (!b) continue;
      b.setTexture('px_siren_bullet');
      b.enableBody(true, boss.x, boss.y - 60, true, true);
      b.setDepth(24).setScale(1.2);
      const bBody = b.body as Phaser.Physics.Arcade.Body;
      bBody.setAllowGravity(false);
      bBody.setVelocity(Math.cos(a) * 230, Math.sin(a) * 230);
      b.setData('ttl', 3.2);
    }
  }

  private tickSirenBullets(dt: number): void {
    for (const obj of this.sirenBullets.getChildren()) {
      const b = obj as Sprite;
      if (!b.active) continue;
      const ttl = (b.getData('ttl') as number) - dt;
      if (ttl <= 0) {
        b.disableBody(true, true);
      } else {
        b.setData('ttl', ttl);
      }
    }
  }

  private tickEnemies(): void {
    const now = this.time.now;
    for (const obj of this.enemies.getChildren()) {
      const e = obj as Sprite;
      if (!e.active) continue;

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const speed = e.getData('speed') as number;
      const len = Math.hypot(dx, dy) || 1;
      const v = body(e);
      v.setVelocity((dx / len) * speed, (dy / len) * speed);
      if (Math.abs(dx) > 4) e.setFlipX(dx < 0);

      if ((e.getData('flashUntil') as number) > 0 && (e.getData('flashUntil') as number) < now) {
        e.setData('flashUntil', 0);
        e.clearTint();
        e.setTintMode(Phaser.TintModes.MULTIPLY);
      }

      const aura = e.getData('aura') as Phaser.GameObjects.Image | undefined;
      if (aura) aura.setPosition(e.x, e.y - 60);
      const ring = e.getData('ring') as Phaser.GameObjects.Image | undefined;
      if (ring) ring.setPosition(e.x, e.y - 2);
    }
  }

  private tickBullets(dt: number): void {
    for (const obj of this.bullets.getChildren()) {
      const b = obj as Sprite;
      if (!b.active) continue;
      const ttl = (b.getData('ttl') as number) - dt;
      if (ttl <= 0) {
        b.disableBody(true, true);
        continue;
      }
      b.setData('ttl', ttl);
      const v = b.body as Phaser.Physics.Arcade.Body;
      if (v.x < 0 || v.x > WORLD_W || v.y < 0 || v.y > WORLD_H) b.disableBody(true, true);
    }
  }

  private tickGems(): void {
    const px = this.player.x;
    const py = this.player.y - 30;
    const r2 = this.stats.magnet * this.stats.magnet;

    for (const obj of this.gems.getChildren()) {
      const g = obj as Sprite;
      if (!g.active) continue;
      const d = Phaser.Math.Distance.Squared(px, py, g.x, g.y);
      if (d < r2) {
        this.physics.moveTo(g, px, py, 620);
      }
    }
  }

  private tickRegen(dt: number): void {
    if (this.stats.regen <= 0) return;
    this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.regen * dt);
  }

  private tickHud(): void {
    const hpPct = Phaser.Math.Clamp(this.hp / this.stats.maxHp, 0, 1);
    this.hpFill.width = 206 * hpPct;
    this.hpFill.setFillStyle(hpPct < 0.34 ? 0xff3b4d : C.danger);

    if (this.lastHud.hp !== Math.round(this.hp)) {
      this.lastHud.hp = Math.round(this.hp);
      this.hpText.setText(`${Math.ceil(this.hp)}/${this.stats.maxHp}`);
    }
    if (this.lastHud.level !== this.level) {
      this.lastHud.level = this.level;
      this.levelText.setText(
        t('hudStats', {
          level: this.level,
          dmg: Math.round(this.stats.damage),
          rate: (1000 / this.stats.rate).toFixed(1),
        })
      );
    }
    if (this.lastHud.kills !== this.kills) {
      this.lastHud.kills = this.kills;
      this.killText.setText(t('hudKills', { kills: this.kills }));
    }

    const mm = Math.floor(this.elapsed / 60).toString().padStart(2, '0');
    const ss = Math.floor(this.elapsed % 60).toString().padStart(2, '0');
    this.timerText.setText(`${mm}:${ss}`);

    const need = this.xpNeed;
    this.xpFill.width = (VIEW_W - 48) * Phaser.Math.Clamp(this.xp / need, 0, 1);
  }

  // =========================================================================
  // combat
  // =========================================================================

  private onBulletHit(b: Sprite, e: Sprite): void {
    if (!b.active || !e.active) return;

    const hits = (b.getData('hits') as number) ?? 0;
    const crit = Math.random() < this.stats.crit;
    const dmg = this.stats.damage * (crit ? 2 : 1);
    const splash = (b.getData('splashRadius') as number) ?? 0;

    if (splash > 0) {
      this.explodeAt(b.x, b.y, splash, dmg);
    } else {
      this.damageEnemy(e, dmg);
      this.sparks.emitParticleAt(b.x, b.y, crit ? 8 : 4);
      sfx('hit');
    }

    if (hits >= this.stats.pierce) {
      b.disableBody(true, true);
    } else {
      b.setData('hits', hits + 1);
    }
  }

  /** Battleship explosive blast: damages all targets in radius with falloff. */
  private explodeAt(x: number, y: number, radius: number, maxDmg: number): void {
    sfx('explosion');
    this.shake(120, 0.008);

    // Shockwave sprite
    const blast = this.add.image(x, y, 'px_blast').setDepth(26).setScale(0.2);
    this.tweens.add({
      targets: blast,
      scale: (radius * 2) / 80,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => blast.destroy(),
    });

    this.sparks.emitParticleAt(x, y, 16);

    const r2 = radius * radius;
    for (const obj of this.enemies.getChildren()) {
      const e = obj as Sprite;
      if (!e.active) continue;
      const d2 = Phaser.Math.Distance.Squared(x, y, e.x, e.y - 20);
      if (d2 <= r2) {
        const falloff = 1 - Math.sqrt(d2) / radius * 0.45;
        this.damageEnemy(e, Math.max(1, maxDmg * falloff));
      }
    }
  }

  private damageEnemy(e: Sprite, rawDmg: number): void {
    // Shielded elite reduces incoming damage by 50% until barrier breaks
    let dmg = rawDmg;
    const shieldHp = e.getData('shieldHp') as number | undefined;
    if (shieldHp !== undefined && shieldHp > 0) {
      const remaining = shieldHp - rawDmg;
      dmg = rawDmg * 0.5;
      if (remaining <= 0) {
        e.setData('shieldHp', 0);
        const shieldImg = e.getData('shieldImg') as Phaser.GameObjects.Image | undefined;
        shieldImg?.destroy();
        sfx('explosion');
        this.sparks.emitParticleAt(e.x, e.y - 30, 20);
      } else {
        e.setData('shieldHp', remaining);
      }
    }

    const hp = (e.getData('hp') as number) - dmg;
    e.setData('hp', hp);
    e.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    e.setData('flashUntil', this.time.now + 70);

    // Spawn floating damage numbers
    const isCrit = rawDmg > this.stats.damage * 1.5;
    this.spawnDamageNumber(e.x, e.y - 36, Math.round(dmg), isCrit);

    if (hp > 0) return;

    const xp = (e.getData('xp') as number) ?? 1;
    const boss = !!e.getData('boss');
    const mod = e.getData('modifier') as EliteModifier | undefined;

    const aura = e.getData('aura') as Phaser.GameObjects.Image | undefined;
    aura?.destroy();
    const ring = e.getData('ring') as Phaser.GameObjects.Image | undefined;
    ring?.destroy();
    const shieldImg = e.getData('shieldImg') as Phaser.GameObjects.Image | undefined;
    shieldImg?.destroy();

    this.kills += 1;
    this.sparks.emitParticleAt(e.x, e.y - 20, boss ? 40 : 8);
    sfx('kill');

    // Modifier death triggers
    if (mod === 'splitting') {
      for (let i = 0; i < 3; i++) {
        const ox = e.x + (i - 1) * 22;
        const oy = e.y + Phaser.Math.Between(-15, 15);
        this.spawnEnemyAt('small', ox, oy);
      }
    } else if (mod === 'explosive') {
      this.explodeAt(e.x, e.y, 110, 35);
    }

    for (let i = 0; i < xp; i++) {
      const gx = e.x + Phaser.Math.Between(-14, 14);
      const gy = e.y + Phaser.Math.Between(-8, 8);
      const gem = this.gems.get(gx, gy, 'px_gem') as Sprite | null;
      if (!gem) break;
      gem.enableBody(true, gx, gy, true, true);
      gem.setDepth(5).setScale(boss ? 1.7 : 1.15);
      body(gem).setAllowGravity(false);
      body(gem).setVelocity(Phaser.Math.Between(-40, 40), Phaser.Math.Between(-40, 40));
      body(gem).setDrag(300, 300);
      gem.setData('value', 1);
    }

    if (boss) {
      this.shake(260, 0.02);
      this.showBanner(t('bossDown'));
      sfx('explosion');
      sfx('boss');

      // 60ms hit-stop micro-freeze for impact feel
      if (!this.hitStopActive) {
        this.hitStopActive = true;
        this.physics.pause();
        this.cameras.main.flash(90, 255, 255, 255, false);
        this.time.delayedCall(70, () => {
          if (!this.paused && !this.dead) this.physics.resume();
          this.hitStopActive = false;
    this.aegisReady = true;
    this.aegisTimer = 0;
        });
      }
    }

    e.disableBody(true, true);
  }

  /** Spawn floating rising damage indicator */
  private spawnDamageNumber(x: number, y: number, amount: number, isCrit: boolean): void {
    const rx = x + Phaser.Math.Between(-12, 12);
    const ry = y + Phaser.Math.Between(-8, 8);

    const txt = this.add
      .text(rx, ry, isCrit ? `${amount}!` : `${amount}`, {
        fontFamily: FONT,
        fontSize: isCrit ? '15px' : '11px',
        fontStyle: isCrit ? 'bold' : 'normal',
        color: isCrit ? C.gold : '#eaf7ff',
      })
      .setOrigin(0.5)
      .setDepth(35)
      .setShadow(0, 0, isCrit ? '#ff9a3c' : '#000000', 8, false, true);

    this.tweens.add({
      targets: txt,
      y: ry - (isCrit ? 36 : 24),
      alpha: 0,
      duration: isCrit ? 650 : 450,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private spawnEnemyAt(key: ArchKey, x: number, y: number): void {
    const a = ARCHETYPES[key];
    const pool = CHIBIS.filter((c) => c.id !== this.starter.id);
    const c = pool[Math.floor(Math.random() * pool.length)];

    const e = this.enemies.create(x, y, c.id) as Sprite;
    if (!e) return;
    e.setOrigin(0.5, 1).setDepth(10);
    e.setScale(a.h / e.height);
    this.feetBody(e, 20, 12);

    const hpScale = 1 + this.elapsed / 55;
    e.setData('hp', a.hp * hpScale);
    e.setData('maxHp', a.hp * hpScale);
    e.setData('speed', a.speed * (1 + this.elapsed / 400));
    e.setData('dmg', a.dmg);
    e.setData('xp', a.xp);
    e.setData('flashUntil', 0);
    const ring = this.add
      .image(x, y - 2, 'px_ring')
      .setDepth(9)
      .setAlpha(0.5)
      .setScale(a.h / 70);
    e.setData('ring', ring);
    body(e).setVelocity(0, 0);
  }

  private onContact(e: Sprite): void {
    this.onContactDamage(e.getData('dmg') as number);
  }

  private onContactDamage(dmg: number): void {
    if (this.time.now < this.invulnUntil || this.dead) return;

    // Emergency Evasion roll
    if (this.stats.evasion > 0 && Math.random() < this.stats.evasion) {
      this.spawnDamageNumber(this.player.x, this.player.y - 40, 0, false);
      sfx('shoot');
      return;
    }

    // Aegis barrier block
    if (this.stats.hasAegis && this.aegisReady) {
      this.aegisReady = false;
      this.aegisTimer = 0;
      this.invulnUntil = this.time.now + 600;
      this.shake(90, 0.006);
      sfx('explosion');
      this.showToast('AEGIS ABSORBED HIT');
      return;
    }

    this.hp -= dmg;
    this.invulnUntil = this.time.now + 850;
    this.shake(120, 0.008);
    this.cameras.main.flash(90, 120, 10, 20, false);
    sfx('hurt');

    this.tweens.add({
      targets: this.player,
      alpha: 0.35,
      duration: 90,
      yoyo: true,
      repeat: 3,
      onComplete: () => this.player.setAlpha(1),
    });

    if (this.hp <= 0) {
      this.hp = 0;
      this.gameOver();
    }
  }

  private collectGem(g: Sprite): void {
    if (!g.active) return;
    this.xp += Math.round(((g.getData('value') as number) ?? 1) * this.stats.xpBonus);
    g.disableBody(true, true);
    sfx('pickup');
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.level += 1;
      this.xpNeed = Math.floor(6 + (this.level - 1) * 3.5);
      this.pendingLevelUps += 1;
    }
    if (this.pendingLevelUps > 0 && !this.paused) this.openUpgrade();
  }

  private pendingLevelUps = 0;




  /** Virtual floating joystick for mobile / touch devices */
  private setupTouchControls(): void {
    this.joyBase = this.add
      .circle(0, 0, 52, 0x071526, 0.6)
      .setStrokeStyle(2, C.cyan, 0.8)
      .setScrollFactor(0)
      .setDepth(2400)
      .setVisible(false);

    this.joyThumb = this.add
      .circle(0, 0, 22, C.cyan, 0.75)
      .setScrollFactor(0)
      .setDepth(2401)
      .setVisible(false);

    let joyStartX = 0;
    let joyStartY = 0;

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (this.paused || this.dead) return;
      // Left 60% of screen below top bar is joystick area
      if (p.x < VIEW_W * 0.62 && p.y > 90 && p.y < VIEW_H - 30) {
        this.joyActive = true;
        joyStartX = p.x;
        joyStartY = p.y;
        this.joyBase?.setPosition(p.x, p.y).setVisible(true);
        this.joyThumb?.setPosition(p.x, p.y).setVisible(true);
        this.joyVector.set(0, 0);
      }
    });

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (!this.joyActive || this.paused || this.dead) return;
      const dx = p.x - joyStartX;
      const dy = p.y - joyStartY;
      const dist = Math.hypot(dx, dy);
      const maxDist = 48;

      if (dist > 0) {
        const nx = dx / dist;
        const ny = dy / dist;
        const clampedDist = Math.min(dist, maxDist);
        this.joyThumb?.setPosition(joyStartX + nx * clampedDist, joyStartY + ny * clampedDist);
        this.joyVector.set(nx, ny);
      }
    });

    const endJoy = () => {
      if (!this.joyActive) return;
      this.joyActive = false;
      this.joyBase?.setVisible(false);
      this.joyThumb?.setVisible(false);
      this.joyVector.set(0, 0);
    };

    this.input.on(Phaser.Input.Events.POINTER_UP, endJoy);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopBgm();
      endJoy();
    });
  }


  /** Chibi attack recoil spring */
  private playAttackRecoil(angle: number): void {
    const recoilDist = 7;
    const rx = -Math.cos(angle) * recoilDist;
    const ry = -Math.sin(angle) * recoilDist;

    this.tweens.add({
      targets: this.player,
      x: this.player.x + rx,
      y: this.player.y + ry,
      duration: 45,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** Footstep water ripple */
  private spawnWaterRipple(x: number, y: number): void {
    const rip = this.add.image(x, y, 'px_ripple').setDepth(9).setScale(0.6).setAlpha(0.65);
    this.tweens.add({
      targets: rip,
      scaleX: 1.6,
      scaleY: 1.3,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => rip.destroy(),
    });
  }

  /** Mirror Sea EMP field discharge */
  private triggerEmpPulse(): void {
    sfx('explosion');
    this.cameras.main.flash(120, 79, 209, 255, false);
    this.shake(160, 0.01);
    this.showBanner('SIREN EMP DISCHARGE');

    const wave = this.add.circle(this.player.x, this.player.y, 20, 0x4fd1ff, 0.4).setDepth(22);
    this.tweens.add({
      targets: wave,
      radius: 360,
      alpha: 0,
      duration: 650,
      ease: 'Cubic.easeOut',
      onComplete: () => wave.destroy(),
    });

    // Stuns/damages enemies caught in the EMP
    for (const obj of this.enemies.getChildren()) {
      const e = obj as Sprite;
      if (!e.active) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.x, e.y);
      if (d < 360) {
        this.damageEnemy(e, 28);
      }
    }
  }

  // =========================================================================
  // ultimate skill
  // =========================================================================

  private triggerUltimate(): void {
    if (this.paused || this.dead || this.ultTimer < this.ultCd) return;
    this.ultTimer = 0;
    sfx('explosion');
    sfx('boss');
    this.cameras.main.flash(180, 255, 255, 255, false);
    this.shake(300, 0.02);
    this.showBanner(t('ultimateActivated'));

    const hull = this.shipProfile.hull;
    if (hull === 'DD') {
      // 5 waves of radial torpedoes + speed burst
      this.stats.speed *= 1.6;
      for (let wave = 0; wave < 5; wave++) {
        this.time.delayedCall(wave * 260, () => {
          if (this.dead) return;
          sfx('shoot_torpedo');
          const count = 8;
          for (let i = 0; i < count; i++) {
            const angle = (i * Math.PI * 2) / count + wave * 0.2;
            this.spawnBullet(angle, 'torpedo');
          }
        });
      }
      this.time.delayedCall(2200, () => {
        this.stats.speed /= 1.6;
      });
    } else if (hull === 'CL') {
      // 24 laser AP shells sweeping arc
      const target = this.nearestEnemy(600) || { x: this.player.x + 200, y: this.player.y };
      const baseAngle = Phaser.Math.Angle.Between(this.player.x, this.player.y - 40, target.x, target.y);
      for (let i = 0; i < 24; i++) {
        this.time.delayedCall(i * 45, () => {
          if (this.dead) return;
          sfx('shoot');
          const offset = ((i % 8) - 3.5) * 0.12;
          this.spawnBullet(baseAngle + offset, 'rapid');
        });
      }
    } else if (hull === 'BB') {
      // 3 apocalyptic orbital blasts across the screen
      for (let i = 0; i < 3; i++) {
        this.time.delayedCall(i * 320, () => {
          if (this.dead) return;
          const target = this.nearestEnemy(600);
          const bx = target ? target.x : this.player.x + Phaser.Math.Between(-200, 200);
          const by = target ? target.y : this.player.y + Phaser.Math.Between(-200, 200);
          this.explodeAt(bx, by, 165, this.stats.damage * 3.5);
        });
      }
    } else if (hull === 'CV') {
      // Carpet bombing: 8 bombers across screen + 4s invulnerability
      this.invulnUntil = this.time.now + 4000;
      this.player.setTint(0xffd479);
      for (let i = 0; i < 8; i++) {
        this.time.delayedCall(i * 200, () => {
          if (this.dead) return;
          sfx('shoot_plane');
          const angle = Math.random() * Math.PI * 2;
          this.spawnBullet(angle, 'planes');
        });
      }
      this.time.delayedCall(4000, () => {
        this.player.clearTint();
      });
    }
  }

  // =========================================================================
  // pause menu & toast
  // =========================================================================

  private openPauseMenu(): void {
    if (this.paused || this.dead) return;
    this.paused = true;
    this.isPauseMenuOpen = true;
    this.physics.pause();
    this.writeSnapshot();

    const width = VIEW_W;
    const height = VIEW_H;

    const overlay = this.add.container(0, 0).setScrollFactor(0).setDepth(2600);
    this.overlay = overlay;

    const dim = this.add
      .rectangle(0, 0, width, height, 0x03060c, 0.76)
      .setOrigin(0)
      .setScrollFactor(0)
      .setInteractive();
    overlay.add(dim);

    const panelW = 380;
    const panelH = 310;
    const panel = this.add
      .rectangle(width / 2, height / 2, panelW, panelH, C.panel, 0.96)
      .setStrokeStyle(2, C.cyan)
      .setScrollFactor(0);
    overlay.add(panel);

    const title = this.add
      .text(width / 2, height / 2 - 110, t('pausedTitle'), {
        fontFamily: FONT,
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#eaf7ff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setShadow(0, 0, '#4fd1ff', 14, false, true);

    const sub = this.add
      .text(width / 2, height / 2 - 76, t('runStats', { time: formatTime(this.elapsed), kills: this.kills, level: this.level }), {
        fontFamily: FONT,
        fontSize: '13px',
        color: C.dim,
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    overlay.add([title, sub]);

    const makeBtn = (y: number, labelText: string, onClick: (btnText: Phaser.GameObjects.Text) => void) => {
      const box = this.add
        .rectangle(width / 2, y, 280, 42, C.panelHi, 0.9)
        .setStrokeStyle(1, C.line)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      const txt = this.add
        .text(width / 2, y, labelText, { fontFamily: FONT, fontSize: '15px', color: '#eaf7ff' })
        .setOrigin(0.5)
        .setScrollFactor(0);

      box.on('pointerover', () => {
        box.setStrokeStyle(1, C.cyan);
        box.setFillStyle(0x1d4666, 1);
        txt.setColor('#ffffff');
      });
      box.on('pointerout', () => {
        box.setStrokeStyle(1, C.line);
        box.setFillStyle(C.panelHi, 0.9);
        txt.setColor('#eaf7ff');
      });
      box.on('pointerdown', () => onClick(txt));
      overlay.add([box, txt]);
    };

    // Button 1: Resume
    makeBtn(height / 2 - 24, t('resume'), () => {
      sfx('ui');
      this.closePauseMenu();
    });

    // Button 2: Save Progress
    makeBtn(height / 2 + 30, t('saveProgress'), (btnText) => {
      sfx('ui');
      this.writeSnapshot();
      btnText.setText(`✓  ${t('savedToast')}`).setColor(C.gold);
      this.showToast(t('savedToast'));
    });

    // Button 3: Save & Exit to Roster
    makeBtn(height / 2 + 84, t('saveAndExit'), () => {
      sfx('ui');
      this.writeSnapshot();
      this.cameras.main.fadeOut(200, 5, 8, 15);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start('Start');
      });
    });

    overlay.setScrollFactor(0, 0, true);
    overlay.setAlpha(0);
    this.tweens.add({ targets: overlay, alpha: 1, duration: 140 });
  }

  private closePauseMenu(): void {
    if (!this.isPauseMenuOpen || !this.overlay) return;
    this.isPauseMenuOpen = false;
    this.overlay.destroy();
    this.overlay = undefined;
    this.physics.resume();
    this.paused = false;
  }

  /** Subtle floating confirmation pill on the HUD. */
  private showToast(message: string): void {
    this.toastContainer?.destroy();

    const width = VIEW_W;
    const toast = this.add.container(width / 2, 84).setScrollFactor(0).setDepth(3500);
    this.toastContainer = toast;

    const bg = this.add
      .rectangle(0, 0, 220, 32, C.panel, 0.95)
      .setStrokeStyle(1, C.cyan)
      .setScrollFactor(0);
    const txt = this.add
      .text(0, 0, `✓  ${message}`, { fontFamily: FONT, fontSize: '13px', color: '#eaf7ff' })
      .setOrigin(0.5)
      .setScrollFactor(0);
    toast.add([bg, txt]);

    toast.setAlpha(0);
    this.tweens.add({
      targets: toast,
      alpha: 1,
      y: 76,
      duration: 160,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(1200, () => {
          this.tweens.add({
            targets: toast,
            alpha: 0,
            y: 64,
            duration: 220,
            onComplete: () => toast.destroy(),
          });
        });
      },
    });
  }
  // =========================================================================
  // upgrade panel
  // =========================================================================

  private upgradePool(): UpgradeDef[] {
    const pick = (id: string) => this.taken.get(id) ?? 0;
    const hull = this.shipProfile.hull;

    const list: UpgradeDef[] = [
      // --- Universal Passives ---
      {
        id: 'dmg',
        max: 5,
        apply: () => {
          this.stats.damage *= 1.25;
        },
      },
      {
        id: 'rate',
        max: 5,
        apply: () => {
          this.stats.rate = Math.max(120, this.stats.rate * 0.82);
        },
      },
      {
        id: 'shots',
        max: 3,
        apply: () => {
          this.stats.shots += 1;
        },
      },
      {
        id: 'speed',
        max: 4,
        apply: () => {
          this.stats.speed *= 1.12;
        },
      },
      {
        id: 'hp',
        max: 5,
        apply: () => {
          this.stats.maxHp += 30;
          this.hp = Math.min(this.stats.maxHp, this.hp + 30);
        },
      },
      {
        id: 'magnet',
        max: 3,
        apply: () => {
          this.stats.magnet *= 1.6;
        },
      },
      {
        id: 'pierce',
        max: 3,
        apply: () => {
          this.stats.pierce += 1;
        },
      },
      {
        id: 'crit',
        max: 4,
        apply: () => {
          this.stats.crit = Math.min(0.75, this.stats.crit + 0.1);
        },
      },
      {
        id: 'regen',
        max: 4,
        apply: () => {
          this.stats.regen += 0.8;
        },
      },
      {
        id: 'evasion',
        max: 3,
        apply: () => {
          this.stats.evasion = Math.min(0.45, this.stats.evasion + 0.15);
        },
      },
      {
        id: 'clover',
        max: 2,
        apply: () => {
          this.stats.xpBonus += 0.35;
        },
      },
      {
        id: 'shield',
        max: 1,
        apply: () => {
          this.stats.hasAegis = true;
          this.aegisReady = true;
        },
      },
    ];

    // --- Hull Class Specific Passives ---
    if (hull === 'DD') {
      list.push({
        id: 'oxytorp',
        max: 3,
        apply: () => {
          this.stats.damage *= 1.4;
          this.shipProfile.weapon.speed *= 1.25;
        },
      });
      // DD Evolution: 5 Rainbow Torpedoes
      if (pick('oxytorp') >= 1 && pick('shots') >= 1) {
        list.push({
          id: 'evo_torp',
          max: 1,
          evolution: true,
          apply: () => {
            this.stats.isEvolved = true;
            this.stats.shots = 5;
            this.stats.damage *= 1.7;
            this.stats.pierce += 2;
          },
        });
      }
    } else if (hull === 'CL') {
      list.push({
        id: 'highangle',
        max: 3,
        apply: () => {
          this.stats.pierce += 2;
          this.stats.rate = Math.max(100, this.stats.rate * 0.8);
        },
      });
      // CL Evolution: High-frequency beam array
      if (pick('highangle') >= 1 && pick('rate') >= 2) {
        list.push({
          id: 'evo_rapid',
          max: 1,
          evolution: true,
          apply: () => {
            this.stats.isEvolved = true;
            this.stats.rate = 120;
            this.stats.pierce += 5;
            this.stats.damage *= 1.5;
          },
        });
      }
    } else if (hull === 'BB') {
      list.push({
        id: 'heavyshell',
        max: 3,
        apply: () => {
          this.stats.splashRadius += 35;
          this.stats.damage *= 1.35;
        },
      });
      // BB Evolution: Cataclysm Battery (Massive blast)
      if (pick('heavyshell') >= 1 && pick('dmg') >= 2) {
        list.push({
          id: 'evo_salvo',
          max: 1,
          evolution: true,
          apply: () => {
            this.stats.isEvolved = true;
            this.stats.splashRadius = 140;
            this.stats.damage *= 2.2;
            this.stats.shots += 1;
          },
        });
      }
    } else if (hull === 'CV') {
      list.push({
        id: 'airwing',
        max: 3,
        apply: () => {
          this.stats.shots += 2;
          this.shipProfile.weapon.speed *= 1.25;
        },
      });
      // CV Evolution: Hellcat Combined Strike Wing
      if (pick('airwing') >= 1 && pick('shots') >= 1) {
        list.push({
          id: 'evo_planes',
          max: 1,
          evolution: true,
          apply: () => {
            this.stats.isEvolved = true;
            this.stats.shots += 2;
            this.stats.damage *= 1.6;
            this.stats.rate = Math.max(500, this.stats.rate * 0.7);
          },
        });
      }
    }

    return list.filter((u) => pick(u.id) < u.max);
  }

  /** Repeatable cards that never run out, used once the normal pool is maxed. */
  private fallbackPool(): UpgradeDef[] {
    return [
      {
        id: 'repair',
        max: 0,
        repeatable: true,
        apply: () => {
          this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.4);
        },
      },
      {
        id: 'overload',
        max: 0,
        repeatable: true,
        apply: () => {
          this.stats.damage *= 1.1;
        },
      },
      {
        id: 'overdrive',
        max: 0,
        repeatable: true,
        apply: () => {
          this.stats.speed *= 1.06;
        },
      },
    ];
  }

  /** Always yields three cards, even when every capped upgrade is maxed out. */
  private rollOptions(): UpgradeDef[] {
    const options = Phaser.Utils.Array.Shuffle(this.upgradePool()).slice(0, 3);
    if (options.length < 3) {
      for (const fallback of this.fallbackPool()) {
        if (options.length >= 3) break;
        options.push(fallback);
      }
    }
    return options;
  }

  private openUpgrade(): void {
    this.paused = true;
    this.physics.pause();
    this.writeSnapshot();

    const options = this.rollOptions();
    const width = VIEW_W;
    const height = VIEW_H;

    const overlay = this.add.container(0, 0).setScrollFactor(0).setDepth(2000);
    this.overlay = overlay;
    this.pendingOptions = options;

    const dim = this.add
      .rectangle(0, 0, width, height, 0x03060c, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setInteractive();
    overlay.add(dim);

    overlay.add(
      this.add
        .text(width / 2, 132, t('level', { level: this.level }), {
          fontFamily: FONT,
          fontSize: '30px',
          fontStyle: 'bold',
          color: '#eaf7ff',
        })
        .setOrigin(0.5)
        .setShadow(0, 0, '#4fd1ff', 14, false, true)
    );
    overlay.add(
      this.add
        .text(width / 2, 166, t('chooseUpgrade'), { fontFamily: FONT, fontSize: '13px', color: C.dim })
        .setOrigin(0.5)
    );

    const cardW = 236;
    const gap = 22;
    const totalW = options.length * cardW + (options.length - 1) * gap;
    const left = (width - totalW) / 2;

    options.forEach((u, i) => {
      const cx = left + i * (cardW + gap) + cardW / 2;
      const cy = height / 2 + 30;

      const card = this.add.container(cx, cy).setScrollFactor(0);
      const isEvo = !!u.evolution;
      const borderCol = isEvo ? 0xffd479 : C.line;
      const titleCol = isEvo ? C.gold : C.cyanSoft;

      const bg = this.add
        .rectangle(0, 0, cardW, 168, isEvo ? 0x1f1a10 : C.panel, 0.97)
        .setStrokeStyle(isEvo ? 3 : 2, borderCol)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });

      const title = this.add
        .text(0, -48, t(`upg.${u.id}.name` as StringKey), {
          fontFamily: FONT,
          fontSize: isEvo ? '17px' : '20px',
          fontStyle: isEvo ? 'bold' : 'normal',
          color: titleCol,
        })
        .setOrigin(0.5);
      const desc = this.add
        .text(0, 4, t(`upg.${u.id}.desc` as StringKey), {
          fontFamily: FONT,
          fontSize: '14px',
          color: '#bcd7ea',
          align: 'center',
          wordWrap: { width: cardW - 40 },
        })
        .setOrigin(0.5);
      const stack = this.add
        .text(
          0,
          58,
          u.repeatable
            ? t('picked', { taken: this.taken.get(u.id) ?? 0 })
            : t('taken', { taken: this.taken.get(u.id) ?? 0, max: u.max }),
          {
          fontFamily: FONT,
          fontSize: '11px',
          color: C.dim,
        })
        .setOrigin(0.5);

      card.add([bg, title, desc, stack]);
      overlay.add(card);

      bg.on('pointerover', () => {
        bg.setStrokeStyle(isEvo ? 3 : 2, isEvo ? 0xffea78 : C.cyan);
        bg.setFillStyle(isEvo ? 0x362c14 : C.panelHi, 1);
        card.setScale(1.04);
      });
      bg.on('pointerout', () => {
        bg.setStrokeStyle(isEvo ? 3 : 2, borderCol);
        bg.setFillStyle(isEvo ? 0x1f1a10 : C.panel, 0.97);
        card.setScale(1);
      });
      bg.on('pointerdown', () => this.chooseUpgrade(u));
    });

    if (this.rerollsLeft > 0) {
      const rerollBtn = this.add
        .rectangle(width / 2, height - 76, 170, 30, C.panelHi, 0.95)
        .setStrokeStyle(1, 0xffd479)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      const rerollTxt = this.add
        .text(width / 2, height - 76, t('rerollBtn', { left: this.rerollsLeft }), {
          fontFamily: FONT,
          fontSize: '12px',
          color: C.gold,
        })
        .setOrigin(0.5)
        .setScrollFactor(0);

      rerollBtn.on('pointerdown', () => {
        this.rerollsLeft -= 1;
        sfx('ui');
        this.overlay?.destroy();
        this.openUpgrade();
      });
      overlay.add([rerollBtn, rerollTxt]);
    }

    overlay.add(
      this.add
        .text(width / 2, height - 40, t('pickHint'), {
          fontFamily: FONT,
          fontSize: '12px',
          color: C.dim,
        })
        .setOrigin(0.5)
    );

    overlay.setScrollFactor(0, 0, true);
    overlay.setAlpha(0);
    this.tweens.add({ targets: overlay, alpha: 1, duration: 160 });

    sfx('levelup');
  }

  private chooseUpgrade(u: UpgradeDef): void {
    if (!this.paused || !this.overlay) return;

    sfx('ui');
    u.apply();
    this.taken.set(u.id, (this.taken.get(u.id) ?? 0) + 1);
    this.pendingLevelUps -= 1;

    this.overlay.destroy();
    this.overlay = undefined;

    if (this.pendingLevelUps > 0) {
      this.time.delayedCall(80, () => {
        if (!this.dead) this.openUpgrade();
      });
      return;
    }

    this.pendingOptions = [];
    this.physics.resume();
    this.paused = false;
  }

  // =========================================================================
  // game over
  // =========================================================================

  private gameOver(): void {
    if (this.dead) return;
    this.dead = true;
    stopBgm();
    this.physics.pause();
    this.cameras.main.flash(260, 120, 10, 20);

    const result = recordRun({
      shipId: this.starter.id,
      time: this.elapsed,
      kills: this.kills,
      level: this.level,
      isBestTime: false,
    });
    this.bestBefore = result.isBestTime ? result.time : this.bestBefore;
    sfx('defeat');

    const width = VIEW_W;
    const height = VIEW_H;
    const overlay = this.add.container(0, 0).setScrollFactor(0).setDepth(3000);
    const dim = this.add
      .rectangle(0, 0, width, height, 0x03060c, 0.82)
      .setOrigin(0)
      .setScrollFactor(0)
      .setInteractive();
    overlay.add(dim);

    overlay.add(
      this.add
        .text(width / 2, height / 2 - 92, t('defeat'), {
          fontFamily: FONT,
          fontSize: '38px',
          fontStyle: 'bold',
          color: '#ff8b96',
        })
        .setOrigin(0.5)
    );

    overlay.add(
      this.add
        .text(
          width / 2,
          height / 2 - 24,
          t('runStats', {
            time: formatTime(this.elapsed),
            kills: this.kills,
            level: this.level,
          }),
          { fontFamily: FONT, fontSize: '17px', color: '#cfe8ff' }
        )
        .setOrigin(0.5)
    );

    if (result.isBestTime) {
      overlay.add(
        this.add
          .text(width / 2, height / 2 - 54, t('newRecord'), {
            fontFamily: FONT,
            fontSize: '15px',
            fontStyle: 'bold',
            color: C.gold,
          })
          .setOrigin(0.5)
      );
    }

    const btn = this.add
      .rectangle(width / 2, height / 2 + 60, 220, 52, C.panelHi)
      .setStrokeStyle(2, C.cyan)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    const btnText = this.add
      .text(width / 2, height / 2 + 60, t('retry'), {
        fontFamily: FONT,
        fontSize: '18px',
        color: '#eaf7ff',
      })
      .setOrigin(0.5);
    btn.on('pointerover', () => btn.setFillStyle(0x1d4666));
    btn.on('pointerout', () => btn.setFillStyle(C.panelHi));
    btn.on('pointerdown', () => {
      sfx('ui');
      this.scene.restart({ starterId: this.starter.id });
    });

    const back = this.add
      .text(width / 2, height / 2 + 124, t('backToRoster'), {
        fontFamily: FONT,
        fontSize: '13px',
        color: C.dim,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => {
      sfx('ui');
      this.scene.start('Start');
    });

    overlay.add([btn, btnText, back]);
    overlay.setScrollFactor(0, 0, true);
  }

  /** Screen shake, respecting the user's setting. */
  private shake(duration: number, intensity: number): void {
    if (getSave().settings.shake) this.cameras.main.shake(duration, intensity);
  }

  /** Persist the current run so the roster screen can offer "Continue". */
  private writeSnapshot(): void {
    if (this.dead) return;
    saveSnapshot({
      starterId: this.starter.id,
      savedAt: Date.now(),
      elapsed: this.elapsed,
      kills: this.kills,
      level: this.level,
      xp: this.xp,
      xpNeed: this.xpNeed,
      hp: this.hp,
      stats: { ...this.stats },
      taken: Object.fromEntries(this.taken),
    });
  }

  private showBanner(text: string): void {
    const banner = this.add
      .text(VIEW_W / 2, 150, text, {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffd479',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(1500)
      .setShadow(0, 0, '#ff9a3c', 16, false, true);

    this.tweens.add({
      targets: banner,
      y: 120,
      alpha: 0,
      duration: 1400,
      ease: 'Cubic.easeOut',
      onComplete: () => banner.destroy(),
    });
  }
}

function body(s: Sprite): Phaser.Physics.Arcade.Body {
  return s.body as Phaser.Physics.Arcade.Body;
}
