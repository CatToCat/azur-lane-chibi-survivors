import Phaser from 'phaser';
import manifest from '../data/chibis.json';
import { t } from '../game/strings';
import { C, FONT, type Chibi } from '../game/types';

const CHIBIS = manifest as Chibi[];

export class StartScene extends Phaser.Scene {
  private selected = CHIBIS[0];
  private highlight?: Phaser.GameObjects.Rectangle;
  private hoverLabel!: Phaser.GameObjects.Text;
  private missing = 0;

  constructor() {
    super('Start');
  }

  preload(): void {
    for (const c of CHIBIS) this.load.image(c.id, c.file);
    this.load.on('loaderror', (file: { key: string }) => {
      this.missing += 1;
      console.warn('[assets] missing chibi sprite:', file.key, '— run `npm run fetch:chibi`');
    });
  }

  create(): void {
    this.missing = 0;
    this.drawBackdrop();
    this.drawTitle();

    if (!this.textures.exists(CHIBIS[0]?.id ?? '')) {
      this.drawAssetMissing();
      return;
    }

    const { width, height } = this.scale;
    const cols = 8;
    const cellW = 106;
    const cellH = 88;
    const startX = (width - cols * cellW) / 2 + cellW / 2;
    const startY = 172;

    this.highlight = this.add
      .rectangle(0, 0, cellW - 10, cellH - 4, C.panelHi, 0.55)
      .setStrokeStyle(2, C.cyan, 0.9)
      .setVisible(false);

    CHIBIS.forEach((c, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * cellW;
      const y = startY + row * cellH;

      const img = this.add
        .image(x, y + cellH / 2 - 4, c.id)
        .setOrigin(0.5, 1)
        .setScale(Math.min(76 / c.h, 88 / c.w))
        .setInteractive({ useHandCursor: true });

      const baseScale = img.scale;

      img.on('pointerover', () => {
        this.selected = c;
        this.highlight!.setPosition(x, y + cellH / 2 - 2).setVisible(true);
        this.hoverLabel.setText(c.name);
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
      img.on('pointerdown', () => this.sortie(c));
    });

    this.highlight.setPosition(startX, startY + cellH / 2 - 2);
    this.highlight.setVisible(true);

    this.hoverLabel = this.add
      .text(width / 2, 500, this.selected.name, {
        fontFamily: FONT,
        fontSize: '22px',
        color: C.text,
      })
      .setOrigin(0.5);

    const hint = this.add
      .text(width / 2, height - 18, t('rosterHint'), {
        fontFamily: FONT,
        fontSize: '13px',
        color: C.dim,
      })
      .setOrigin(0.5);

    this.tweens.add({ targets: hint, alpha: 0.35, duration: 1400, yoyo: true, repeat: -1 });
  }

  private sortie(c: Chibi): void {
    this.cameras.main.fadeOut(220, 5, 8, 15);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Game', { starterId: c.id });
    });
  }

  private drawAssetMissing(): void {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, height / 2 - 46, t('assetMissingTitle'), {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffd479',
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
    const { width, height } = this.scale;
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
    const { width } = this.scale;
    this.add
      .text(width / 2, 48, t('title'), {
        fontFamily: FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#eaf7ff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, '#4fd1ff', 18, false, true);

    this.add
      .text(width / 2, 84, t('subtitle'), {
        fontFamily: FONT,
        fontSize: '12px',
        color: C.dim,
        letterSpacing: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 130, t('rosterLabel'), {
        fontFamily: FONT,
        fontSize: '13px',
        color: C.cyanSoft,
      })
      .setOrigin(0.5);
  }
}
