import Phaser from 'phaser';
import manifest from '../data/chibis.json';
import { sfx } from '../game/audio';
import { formatTime, getSave, shipRecord } from '../game/save';
import { getShipProfile, HULL_INFO } from '../game/ships';
import { isShipUnlocked, UNLOCK_RULES } from '../game/tech';
import { STAGES, type StageId } from '../game/stages';
import { t } from '../game/strings';
import { C, FONT, VIEW_H, VIEW_W, type Chibi } from '../game/types';

const CHIBIS = manifest as Chibi[];

export class StartScene extends Phaser.Scene {
  private selected = CHIBIS[0];
  private selectedStage: StageId = 'solomon';
  private stageButtons: { id: StageId; box: Phaser.GameObjects.Rectangle; txt: Phaser.GameObjects.Text }[] = [];
  private highlight?: Phaser.GameObjects.Rectangle;
  private hoverLabel!: Phaser.GameObjects.Text;
  private bestLabel!: Phaser.GameObjects.Text;
  private classLabel!: Phaser.GameObjects.Text;

  constructor() {
    super('Start');
  }

  preload(): void {
    for (const c of CHIBIS) this.load.image(c.id, c.file);
    this.load.on('loaderror', (file: { key: string }) => {
      console.warn('[assets] missing chibi sprite:', file.key, '— run `npm run fetch:chibi`');
    });
  }

  create(): void {
    this.drawBackdrop();
    this.drawTitle();

    if (!this.textures.exists(CHIBIS[0]?.id ?? '')) {
      this.drawAssetMissing();
      return;
    }

    const width = VIEW_W;
    const height = VIEW_H;

    // Every chibi is centred in its cell, and the highlight box is drawn around
    // that same centre — otherwise sprites of different aspect ratios drift away
    // from the frame.
    const cols = 8;
    const cellW = 106;
    const cellH = 78;
    const padX = 10;
    const padY = 8;
    const startX = (width - cols * cellW) / 2 + cellW / 2;
    const startY = 138;

    const cellCenter = (i: number): { x: number; y: number } => ({
      x: startX + (i % cols) * cellW,
      y: startY + Math.floor(i / cols) * cellH + cellH / 2,
    });

    this.highlight = this.add
      .rectangle(0, 0, cellW - padX * 2, cellH - padY * 2, C.panelHi, 0.55)
      .setStrokeStyle(2, C.cyan, 0.9)
      .setVisible(false);

    CHIBIS.forEach((c, i) => {
      const { x, y } = cellCenter(i);

      const img = this.add
        .image(x, y, c.id)
        .setScale(Math.min((cellH - padY * 2 - 5) / c.h, (cellW - padX * 2 - 8) / c.w))
        .setInteractive({ useHandCursor: true });

      const unlocked = isShipUnlocked(c.id);
      if (!unlocked) {
        img.setTint(0x445566).setAlpha(0.48);
        this.add.text(x, y - 4, '🔒', { fontSize: '13px' }).setOrigin(0.5).setAlpha(0.7);
      }

      const baseScale = img.scale;

      img.on('pointerover', () => {
        this.selected = c;
        this.highlight!.setPosition(x, y).setVisible(true);
        this.hoverLabel.setText(c.name);
        this.refreshSelectionLabel();
        this.tweens.add({
          targets: img,
          scale: baseScale * 1.12,
          duration: 120,
          ease: 'Back.easeOut',
        });
      });
      img.on('pointerout', () => {
        this.tweens.add({ targets: img, scale: baseScale, duration: 120 });
      });
      img.on('pointerdown', () => {
        if (!isShipUnlocked(c.id)) {
          sfx('hit');
          this.cameras.main.shake(80, 0.005);
          return;
        }
        sfx('ui');
        this.sortie(c);
      });

      // Small hull class tag in cell bottom-right
      const prof = getShipProfile(c.id);
      const info = HULL_INFO[prof.hull];
      this.add
        .text(x + cellW / 2 - padX - 4, y + cellH / 2 - padY - 2, prof.hull, {
          fontFamily: FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: info.hex,
        })
        .setOrigin(1, 1)
        .setAlpha(0.72);
    });

    const first = cellCenter(0);
    this.highlight.setPosition(first.x, first.y);
    this.highlight.setVisible(true);

    this.hoverLabel = this.add
      .text(width / 2, 452, this.selected.name, {
        fontFamily: FONT,
        fontSize: '21px',
        color: C.text,
      })
      .setOrigin(0.5);

    this.classLabel = this.add
      .text(width / 2, 474, '', { fontFamily: FONT, fontSize: '12px', fontStyle: 'bold', color: C.cyanSoft })
      .setOrigin(0.5);

    this.bestLabel = this.add
      .text(width / 2, 492, '', { fontFamily: FONT, fontSize: '11px', color: C.dim })
      .setOrigin(0.5);

    this.drawStageSelector();

    this.refreshSelectionLabel();

    const hint = this.add
      .text(width / 2, height - 18, t('rosterHint'), {
        fontFamily: FONT,
        fontSize: '13px',
        color: C.dim,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: hint, alpha: 0.35, duration: 1400, yoyo: true, repeat: -1 });

    this.buildTopBar();
  }

  private drawStageSelector(): void {
    const width = VIEW_W;
    const stageY = 512;
    const btnW = 126;
    const gap = 12;
    const totalW = STAGES.length * btnW + (STAGES.length - 1) * gap;
    const left = (width - totalW) / 2 + btnW / 2;

    this.stageButtons = [];

    STAGES.forEach((stg, i) => {
      const bx = left + i * (btnW + gap);
      const isCur = stg.id === this.selectedStage;

      const box = this.add
        .rectangle(bx, stageY, btnW, 26, isCur ? C.panelHi : 0x07111c, 0.95)
        .setStrokeStyle(isCur ? 1.5 : 1, isCur ? C.cyan : C.line)
        .setInteractive({ useHandCursor: true });

      const txt = this.add
        .text(bx, stageY, `${stg.icon} ${t(stg.nameKey as any)}`, {
          fontFamily: FONT,
          fontSize: '11px',
          color: isCur ? '#eaf7ff' : C.dim,
        })
        .setOrigin(0.5);

      box.on('pointerdown', () => {
        sfx('ui');
        this.selectedStage = stg.id;
        this.updateStageHighlight();
      });

      this.stageButtons.push({ id: stg.id, box, txt });
    });
  }

  private updateStageHighlight(): void {
    for (const b of this.stageButtons) {
      const active = b.id === this.selectedStage;
      b.box.setFillStyle(active ? C.panelHi : 0x07111c, 0.95);
      b.box.setStrokeStyle(active ? 1.5 : 1, active ? C.cyan : C.line);
      b.txt.setColor(active ? '#eaf7ff' : C.dim);
    }
  }

  private refreshSelectionLabel(): void {
    const prof = getShipProfile(this.selected.id);
    const info = HULL_INFO[prof.hull];
    const wpnKey = ('wpn' + prof.weapon.type.charAt(0).toUpperCase() + prof.weapon.type.slice(1)) as any;
    const hullKey = ('hull' + prof.hull) as any;
    this.classLabel
      .setText(`${t(hullKey)}  ·  ${t(wpnKey)}`)
      .setColor(info.hex);

    const unlocked = isShipUnlocked(this.selected.id);
    if (!unlocked) {
      const rule = UNLOCK_RULES[this.selected.id];
      const cond = rule ? t(rule.conditionKey as any) : t('lockedShip');
      this.bestLabel.setText(`🔒  ${cond}`).setColor('#ff5d6c');
      return;
    }

    const rec = shipRecord(this.selected.id);
    this.bestLabel.setText(
      rec.runs > 0
        ? t('bestForShip', { time: formatTime(rec.bestTime), kills: rec.bestKills })
        : ''
    ).setColor(C.dim);
  }

  private buildTopBar(): void {
    const width = VIEW_W;
    const save = getSave();

    const settings = this.add
      .text(22, 24, `⚙  ${t('settings')}`, {
        fontFamily: FONT,
        fontSize: '14px',
        color: C.cyanSoft,
      })
      .setInteractive({ useHandCursor: true });
    settings.on('pointerover', () => settings.setColor('#ffffff'));
    settings.on('pointerout', () => settings.setColor(C.cyanSoft));
    settings.on('pointerdown', () => {
      sfx('ui');
      this.scene.start('Settings');
    });

    const tech = this.add
      .text(125, 24, `🔬  ${t('techBtn')}`, {
        fontFamily: FONT,
        fontSize: '14px',
        color: C.gold,
      })
      .setInteractive({ useHandCursor: true });
    tech.on('pointerover', () => tech.setColor('#ffffff'));
    tech.on('pointerout', () => tech.setColor(C.gold));
    tech.on('pointerdown', () => {
      sfx('ui');
      this.scene.start('Tech');
    });

    if (!save.run) return;

    const label = t('continueRun', {
      time: formatTime(save.run.elapsed),
      level: save.run.level,
    });
    const btn = this.add
      .rectangle(width - 20, 20, 236, 38, C.panelHi, 0.95)
      .setOrigin(1, 0)
      .setStrokeStyle(2, C.cyan, 0.9)
      .setInteractive({ useHandCursor: true });
    const text = this.add
      .text(width - 20 - 118, 39, label, {
        fontFamily: FONT,
        fontSize: '14px',
        color: '#eaf7ff',
      })
      .setOrigin(0.5);

    btn.on('pointerover', () => {
      btn.setFillStyle(0x1d4666);
      text.setColor('#ffffff');
    });
    btn.on('pointerout', () => {
      btn.setFillStyle(C.panelHi, 0.95);
      text.setColor('#eaf7ff');
    });
    btn.on('pointerdown', () => {
      sfx('ui');
      const run = getSave().run;
      if (!run) return;
      this.cameras.main.fadeOut(200, 5, 8, 15);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start('Game', { starterId: run.starterId, resume: true });
      });
    });
  }

  private sortie(c: Chibi): void {
    this.cameras.main.fadeOut(220, 5, 8, 15);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Game', { starterId: c.id, stageId: this.selectedStage });
    });
  }

  private drawAssetMissing(): void {
    const width = VIEW_W;
    const height = VIEW_H;

    this.add
      .text(width / 2, height / 2 - 46, t('assetMissingTitle'), {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: C.gold,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height / 2 + 18, t('assetMissingBody'), {
        fontFamily: FONT,
        fontSize: '15px',
        color: C.text,
        align: 'center',
        wordWrap: { width: 620 },
        lineSpacing: 6,
      })
      .setOrigin(0.5);
  }

  private drawBackdrop(): void {
    const width = VIEW_W;
    const height = VIEW_H;
    const g = this.add.graphics();
    g.fillGradientStyle(0x071021, 0x071021, 0x03060c, 0x03060c, 1);
    g.fillRect(0, 0, width, height);

    g.lineStyle(1, C.line, 0.35);
    for (let x = 0; x <= width; x += 48) g.lineBetween(x, 0, x, height);
    for (let y = 0; y <= height; y += 48) g.lineBetween(0, y, width, y);

    g.lineStyle(1, C.cyan, 0.12);
    g.strokeCircle(width / 2, height / 2, 260);
    g.strokeCircle(width / 2, height / 2, 340);

    const glow = this.add.graphics();
    glow.fillStyle(C.cyan, 0.06);
    glow.fillCircle(width / 2, 300, 300);
  }

  private drawTitle(): void {
    const width = VIEW_W;
    this.add
      .text(width / 2, 40, t('title'), {
        fontFamily: FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#eaf7ff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, '#4fd1ff', 18, false, true);

    this.add
      .text(width / 2, 72, t('subtitle'), {
        fontFamily: FONT,
        fontSize: '12px',
        color: C.dim,
        letterSpacing: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 96, t('rosterLabel'), {
        fontFamily: FONT,
        fontSize: '13px',
        color: C.cyanSoft,
      })
      .setOrigin(0.5);
  }
}
