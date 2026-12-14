import Phaser from 'phaser';
import { sfx } from '../game/audio';
import {
  buyTechUpgrade,
  getTechLevel,
  getTechNodeCost,
  getTechPoints,
  resetTechTree,
  TECH_NODES,
  type TechNode,
} from '../game/tech';
import { t } from '../game/strings';
import { C, FONT, VIEW_H, VIEW_W } from '../game/types';

export class TechScene extends Phaser.Scene {
  constructor() {
    super('Tech');
  }

  create(): void {
    this.drawBackdrop();
    this.drawHeader();
    this.drawNodeCards();
    this.drawFooter();

    this.input.keyboard?.once('keydown-ESC', () => this.leave());
  }

  private drawHeader(): void {
    const width = VIEW_W;

    this.add
      .text(width / 2, 44, t('techTitle'), {
        fontFamily: FONT,
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#eaf7ff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, '#4fd1ff', 16, false, true);

    this.add
      .text(width / 2, 78, t('techPoints', { pts: getTechPoints() }), {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: C.gold,
      })
      .setOrigin(0.5);
  }

  private drawNodeCards(): void {
    const width = VIEW_W;
    const count = TECH_NODES.length;
    const cardW = 168;
    const gap = 16;
    const totalW = count * cardW + (count - 1) * gap;
    const left = (width - totalW) / 2;
    const y = 250;

    TECH_NODES.forEach((node, i) => {
      const cx = left + i * (cardW + gap) + cardW / 2;
      this.drawNode(node, cx, y, cardW);
    });
  }

  private drawNode(node: TechNode, cx: number, cy: number, w: number): void {
    const h = 260;
    const lvl = getTechLevel(node.id);
    const maxed = lvl >= node.maxLevel;
    const cost = maxed ? 0 : getTechNodeCost(node, lvl);
    const canAfford = !maxed && getTechPoints() >= cost;

    const panel = this.add
      .rectangle(cx, cy, w, h, C.panel, 0.95)
      .setStrokeStyle(1.5, maxed ? 0xffd479 : canAfford ? C.cyan : C.line);

    // Title
    this.add
      .text(cx, cy - 98, t(node.nameKey as any), {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: maxed ? C.gold : C.cyanSoft,
      })
      .setOrigin(0.5);

    // Description
    this.add
      .text(cx, cy - 48, t(node.descKey as any), {
        fontFamily: FONT,
        fontSize: '11px',
        color: '#bcd7ea',
        align: 'center',
        wordWrap: { width: w - 24 },
      })
      .setOrigin(0.5);

    // Level indicator pips
    const pipsContainer = this.add.container(cx, cy + 18);
    const pipW = 16;
    const pipGap = 4;
    const pipsTotal = node.maxLevel * pipW + (node.maxLevel - 1) * pipGap;
    const pipsLeft = -pipsTotal / 2 + pipW / 2;

    for (let i = 0; i < node.maxLevel; i++) {
      const px = pipsLeft + i * (pipW + pipGap);
      const active = i < lvl;
      pipsContainer.add(
        this.add.rectangle(px, 0, pipW, 8, active ? (maxed ? 0xffd479 : C.cyan) : 0x0a1626, 1)
      );
    }

    this.add
      .text(cx, cy + 42, `Lv.${lvl} / ${node.maxLevel}`, {
        fontFamily: FONT,
        fontSize: '11px',
        color: C.dim,
      })
      .setOrigin(0.5);

    // Upgrade Button
    const btnY = cy + 92;
    const btn = this.add
      .rectangle(cx, btnY, w - 28, 36, maxed ? 0x1f1a10 : canAfford ? C.panelHi : 0x0a1626, 0.95)
      .setStrokeStyle(1, maxed ? 0xffd479 : canAfford ? C.cyan : C.line)
      .setInteractive({ useHandCursor: canAfford });

    const btnLabel = this.add
      .text(
        cx,
        btnY,
        maxed ? t('techMaxed') : t('techUpgrade', { cost }),
        {
          fontFamily: FONT,
          fontSize: '12px',
          color: maxed ? C.gold : canAfford ? '#ffffff' : C.dim,
        }
      )
      .setOrigin(0.5);

    if (canAfford) {
      btn.on('pointerover', () => btn.setFillStyle(0x1d4666));
      btn.on('pointerout', () => btn.setFillStyle(C.panelHi));
      btn.on('pointerdown', () => {
        if (buyTechUpgrade(node.id)) {
          sfx('levelup');
          this.scene.restart();
        }
      });
    }

    void panel;
    void btnLabel;
  }

  private drawFooter(): void {
    const width = VIEW_W;
    const height = VIEW_H;

    // Back to Roster button
    const backBtn = this.add
      .rectangle(width / 2 - 110, height - 52, 190, 42, C.panelHi)
      .setStrokeStyle(1.5, C.cyan)
      .setInteractive({ useHandCursor: true });
    const backTxt = this.add
      .text(width / 2 - 110, height - 52, t('backToRoster'), {
        fontFamily: FONT,
        fontSize: '14px',
        color: '#eaf7ff',
      })
      .setOrigin(0.5);

    backBtn.on('pointerover', () => backBtn.setFillStyle(0x1d4666));
    backBtn.on('pointerout', () => backBtn.setFillStyle(C.panelHi));
    backBtn.on('pointerdown', () => this.leave());

    // Reset Tech button
    const resetBtn = this.add
      .rectangle(width / 2 + 110, height - 52, 190, 42, 0x160c10)
      .setStrokeStyle(1, C.danger)
      .setInteractive({ useHandCursor: true });
    const resetTxt = this.add
      .text(width / 2 + 110, height - 52, t('techReset'), {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#ff8b96',
      })
      .setOrigin(0.5);

    resetBtn.on('pointerover', () => resetBtn.setFillStyle(0x2a1018));
    resetBtn.on('pointerout', () => resetBtn.setFillStyle(0x160c10));
    resetBtn.on('pointerdown', () => {
      sfx('ui');
      resetTechTree();
      this.scene.restart();
    });

    void backTxt;
    void resetTxt;
  }

  private leave(): void {
    sfx('ui');
    this.cameras.main.fadeOut(180, 5, 8, 15);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Start');
    });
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
  }
}
