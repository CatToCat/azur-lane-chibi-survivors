import Phaser from 'phaser';
import { formatTime, getSave, patch, resetSave } from '../game/save';
import { initLocale, t, type Locale } from '../game/strings';
import { C, FONT } from '../game/types';

const PANEL = { x: 170, y: 148, w: 620, h: 268 };
const ROW = { label: 200, controlRight: 760, y0: 196, step: 66 };

export class SettingsScene extends Phaser.Scene {
  private resetArmed = false;
  private resetTimer?: Phaser.Time.TimerEvent;
  private resetLabel!: Phaser.GameObjects.Text;

  constructor() {
    super('Settings');
  }

  create(): void {
    this.resetArmed = false;
    this.drawBackdrop();
    this.drawPanel();
    this.drawLanguageRow();
    this.drawShakeRow();
    this.drawProgressRow();
    this.drawStartButton();
  }

  // -------------------------------------------------------------------------

  private drawPanel(): void {
    const { width } = this.scale;

    this.add
      .text(width / 2, 70, t('settingsTitle'), {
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

    const pref = getSave().settings.locale;
    const active: Locale | 'auto' = pref;

    this.segment(
      0,
      [
        { id: 'auto', label: t('localeAuto') },
        { id: 'en', label: 'English' },
        { id: 'zh', label: '中文' },
      ],
      active,
      (id) => {
        patch((data) => {
          data.settings.locale = id as 'auto' | 'en' | 'zh';
        });
        initLocale(id as 'auto' | 'en' | 'zh');
        this.scene.restart();
      }
    );
  }

  private drawShakeRow(): void {
    this.rowLabel(1, t('shake'));
    const on = getSave().settings.shake;

    this.segment(
      1,
      [
        { id: 'on', label: t('on') },
        { id: 'off', label: t('off') },
      ],
      on ? 'on' : 'off',
      (id) => {
        patch((data) => {
          data.settings.shake = id === 'on';
        });
        this.scene.restart();
      }
    );
  }

  private drawProgressRow(): void {
    const save = getSave();
    this.rowLabel(2, t('progress'));

    this.add
      .text(
        ROW.label,
        ROW.y0 + 2 * ROW.step + 22,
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
    const y = ROW.y0 + 2 * ROW.step;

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
    const { width, height } = this.scale;

    const btn = this.add
      .rectangle(width / 2, height - 60, 260, 54, C.panelHi)
      .setStrokeStyle(2, C.cyan)
      .setInteractive({ useHandCursor: true });
    const label = this.add
      .text(width / 2, height - 60, t('start'), {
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
      this.cameras.main.fadeOut(180, 5, 8, 15);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start('Start');
      });
    });

    // keyboard: Enter / Space also starts
    this.input.keyboard?.once('keydown-ENTER', () => this.scene.start('Start'));
    this.input.keyboard?.once('keydown-SPACE', () => this.scene.start('Start'));

    this.add
      .text(width / 2, height - 22, 'Enter', { fontFamily: FONT, fontSize: '11px', color: C.dim })
      .setOrigin(0.5)
      .setAlpha(0.6);
  }

  private drawBackdrop(): void {
    const { width, height } = this.scale;
    const g = this.add.graphics();
    g.fillGradientStyle(0x071021, 0x071021, 0x03060c, 0x03060c, 1);
    g.fillRect(0, 0, width, height);

    g.lineStyle(1, C.line, 0.35);
    for (let x = 0; x <= width; x += 48) g.lineBetween(x, 0, x, height);
    for (let y = 0; y <= height; y += 48) g.lineBetween(0, y, width, y);

    g.lineStyle(1, C.cyan, 0.12);
    g.strokeCircle(width / 2, height / 2, 260);

    const glow = this.add.graphics();
    glow.fillStyle(C.cyan, 0.05);
    glow.fillCircle(width / 2, 300, 280);
  }
}
