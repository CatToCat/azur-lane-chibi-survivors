import Phaser from 'phaser';
import { setAudioEnabled, sfx, unlockAudio } from '../game/audio';
import { formatTime, getSave, patch, resetSave } from '../game/save';
import { initLocale, t, type Locale } from '../game/strings';
import { C, FONT, RENDER_SCALE, VIEW_H, VIEW_W } from '../game/types';

const PANEL = { x: 170, y: 106, w: 620, h: 340 };
const ROW = { label: 200, controlRight: 760, y0: 148, step: 70 };
const START_Y = 486;

export class SettingsScene extends Phaser.Scene {
  private resetArmed = false;
  private resetTimer?: Phaser.Time.TimerEvent;
  private resetLabel!: Phaser.GameObjects.Text;

  constructor() {
    super('Settings');
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE);
    // Zoom keeps the scroll position fixed, so re-centre the view on the design
    // area (0,0)-(VIEW_W,VIEW_H) instead of the top-left of the larger canvas.
    this.cameras.main.centerOn(VIEW_W / 2, VIEW_H / 2);
    this.resetArmed = false;
    this.drawBackdrop();
    this.drawPanel();
    this.drawLanguageRow();
    this.drawSoundRow();
    this.drawShakeRow();
    this.drawProgressRow();
    this.drawStartButton();
  }

  // -------------------------------------------------------------------------

  private drawPanel(): void {
    this.add
      .text(VIEW_W / 2, 62, t('settingsTitle'), {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#eaf7ff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, '#4fd1ff', 14, false, true);

    this.add
      .rectangle(PANEL.x, PANEL.y, PANEL.w, PANEL.h, C.panel, 0.8)
      .setOrigin(0, 0)
      .setStrokeStyle(1, C.line, 0.9);
  }

  private rowLabel(index: number, text: string): Phaser.GameObjects.Text {
    return this.add
      .text(ROW.label, ROW.y0 + index * ROW.step, text, {
        fontFamily: FONT,
        fontSize: '16px',
        color: C.text,
      })
      .setOrigin(0, 0.5);
  }

  private segment(
    index: number,
    options: { id: string; label: string }[],
    activeId: string,
    onPick: (id: string) => void
  ): void {
    const w = 84;
    const gap = 6;
    const total = options.length * w + (options.length - 1) * gap;
    const left = ROW.controlRight - total;
    const y = ROW.y0 + index * ROW.step;

    options.forEach((opt, i) => {
      const active = opt.id === activeId;
      const x = left + i * (w + gap) + w / 2;

      const box = this.add
        .rectangle(x, y, w, 38, active ? C.panelHi : 0x0a1626, active ? 1 : 0.9)
        .setStrokeStyle(active ? 2 : 1, active ? C.cyan : C.line)
        .setInteractive({ useHandCursor: true });

      this.add
        .text(x, y, opt.label, {
          fontFamily: FONT,
          fontSize: '14px',
          color: active ? '#eaf7ff' : C.dim,
        })
        .setOrigin(0.5);

      box.on('pointerover', () => {
        if (!active) box.setStrokeStyle(1, C.cyan, 0.6);
      });
      box.on('pointerout', () => {
        if (!active) box.setStrokeStyle(1, C.line);
      });
      box.on('pointerdown', () => onPick(opt.id));
    });
  }

  private drawLanguageRow(): void {
    this.rowLabel(0, t('language'));

    this.segment(
      0,
      [
        { id: 'auto', label: t('localeAuto') },
        { id: 'en', label: 'English' },
        { id: 'zh', label: '中文' },
      ],
      getSave().settings.locale as Locale | 'auto',
      (id) => {
        patch((data) => {
          data.settings.locale = id as 'auto' | 'en' | 'zh';
        });
        initLocale(id as 'auto' | 'en' | 'zh');
        this.scene.restart();
      }
    );
  }

  private drawSoundRow(): void {
    this.rowLabel(1, t('sound'));
    const on = getSave().settings.sound;

    this.segment(
      1,
      [
        { id: 'on', label: t('on') },
        { id: 'off', label: t('off') },
      ],
      on ? 'on' : 'off',
      (id) => {
        const enabled = id === 'on';
        if (enabled) unlockAudio();
        patch((data) => {
          data.settings.sound = enabled;
        });
        setAudioEnabled(enabled);
        if (enabled) sfx('ui');
        this.scene.restart();
      }
    );
  }

  private drawShakeRow(): void {
    this.rowLabel(2, t('shake'));
    const on = getSave().settings.shake;

    this.segment(
      2,
      [
        { id: 'on', label: t('on') },
        { id: 'off', label: t('off') },
      ],
      on ? 'on' : 'off',
      (id) => {
        patch((data) => {
          data.settings.shake = id === 'on';
        });
        sfx('ui');
        this.scene.restart();
      }
    );
  }

  private drawProgressRow(): void {
    const save = getSave();
    this.rowLabel(3, t('progress'));

    this.add
      .text(
        ROW.label,
        ROW.y0 + 3 * ROW.step + 22,
        t('progressValue', {
          runs: save.totals.runs,
          best: formatTime(save.totals.bestTime),
          kills: save.totals.bestKills,
        }),
        { fontFamily: FONT, fontSize: '13px', color: C.dim }
      )
      .setOrigin(0, 0.5);

    const w = 150;
    const x = ROW.controlRight - w / 2;
    const y = ROW.y0 + 3 * ROW.step;

    const box = this.add
      .rectangle(x, y, w, 38, 0x0a1626, 0.9)
      .setStrokeStyle(1, C.line)
      .setInteractive({ useHandCursor: true });

    this.resetLabel = this.add
      .text(x, y, t('resetSave'), { fontFamily: FONT, fontSize: '14px', color: C.dim })
      .setOrigin(0.5);

    box.on('pointerover', () => box.setStrokeStyle(1, C.danger, 0.8));
    box.on('pointerout', () => {
      if (!this.resetArmed) box.setStrokeStyle(1, C.line);
    });
    box.on('pointerdown', () => this.handleReset());
  }

  private handleReset(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.resetLabel.setText(t('resetConfirm')).setColor('#ff8b96');
      this.resetTimer?.remove();
      this.resetTimer = this.time.delayedCall(3200, () => {
        this.resetArmed = false;
        this.resetLabel.setText(t('resetSave')).setColor(C.dim);
      });
      return;
    }

    this.resetTimer?.remove();
    resetSave();
    this.scene.restart();
  }

  private drawStartButton(): void {
    const btn = this.add
      .rectangle(VIEW_W / 2, START_Y, 260, 52, C.panelHi)
      .setStrokeStyle(2, C.cyan)
      .setInteractive({ useHandCursor: true });
    const label = this.add
      .text(VIEW_W / 2, START_Y, t('start'), {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#eaf7ff',
      })
      .setOrigin(0.5);

    btn.on('pointerover', () => {
      btn.setFillStyle(0x1d4666);
      label.setColor('#ffffff');
    });
    btn.on('pointerout', () => {
      btn.setFillStyle(C.panelHi);
      label.setColor('#eaf7ff');
    });
    btn.on('pointerdown', () => {
      sfx('ui');
      this.leave();
    });

    // keyboard: Enter / Space also starts
    this.input.keyboard?.once('keydown-ENTER', () => this.leave());
    this.input.keyboard?.once('keydown-SPACE', () => this.leave());
  }

  private leave(): void {
    this.cameras.main.fadeOut(180, 5, 8, 15);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Start');
    });
  }

  private drawBackdrop(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x071021, 0x071021, 0x03060c, 0x03060c, 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    g.lineStyle(1, C.line, 0.35);
    for (let x = 0; x <= VIEW_W; x += 48) g.lineBetween(x, 0, x, VIEW_H);
    for (let y = 0; y <= VIEW_H; y += 48) g.lineBetween(0, y, VIEW_W, y);

    g.lineStyle(1, C.cyan, 0.12);
    g.strokeCircle(VIEW_W / 2, VIEW_H / 2, 260);

    const glow = this.add.graphics();
    glow.fillStyle(C.cyan, 0.05);
    glow.fillCircle(VIEW_W / 2, 280, 280);
  }
}
