import Phaser from 'phaser';
import { sfx } from '../game/audio';
import { getShipProfile, HULL_INFO } from '../game/ships';
import { isShipUnlocked } from '../game/tech';
import { C, FONT, type Chibi } from '../game/types';
import { chibiList } from './BootScene';

export interface RosterOpts {
  x: number; // left
  y: number; // top
  cols: number;
  cellW: number;
  cellH: number;
  selected: string;
  onHover?: (c: Chibi) => void;
  onPick: (c: Chibi) => void;
}

/** Clickable grid of every chibi with hull tags and lock overlays. */
export class RosterGrid {
  private highlight: Phaser.GameObjects.Rectangle;
  private cells = new Map<string, { x: number; y: number }>();
  /** small coloured pips showing which co-op player picked which ship */
  private pips: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene, private o: RosterOpts) {
    const padX = 8;
    const padY = 6;
    this.highlight = scene.add
      .rectangle(0, 0, o.cellW - padX, o.cellH - padY, C.panelHi, 0.55)
      .setStrokeStyle(2, C.cyan, 0.95);

    chibiList().forEach((c, i) => {
      const x = o.x + (i % o.cols) * o.cellW + o.cellW / 2;
      const y = o.y + Math.floor(i / o.cols) * o.cellH + o.cellH / 2;
      this.cells.set(c.id, { x, y });
      if (!scene.textures.exists(c.id)) return;

      const img = scene.add
        .image(x, y, c.id)
        .setScale(Math.min((o.cellH - padY * 2 - 4) / c.h, (o.cellW - padX * 2 - 6) / c.w))
        .setInteractive({ useHandCursor: true });
      const unlocked = isShipUnlocked(c.id);
      if (!unlocked) {
        img.setTint(0x445566).setAlpha(0.48);
        scene.add.text(x, y - 4, '🔒', { fontSize: '12px' }).setOrigin(0.5).setAlpha(0.75);
      }
      const base = img.scale;
      img.on('pointerover', () => {
        o.onHover?.(c);
        scene.tweens.add({ targets: img, scale: base * 1.12, duration: 110, ease: 'Back.easeOut' });
      });
      img.on('pointerout', () => scene.tweens.add({ targets: img, scale: base, duration: 110 }));
      img.on('pointerdown', () => {
        if (!isShipUnlocked(c.id)) {
          sfx('hit');
          scene.cameras.main.shake(80, 0.004);
          return;
        }
        sfx('ui');
        this.select(c.id);
        o.onPick(c);
      });

      const prof = getShipProfile(c.id);
      scene.add
        .text(x + o.cellW / 2 - padX, y + o.cellH / 2 - padY, prof.hull, {
          fontFamily: FONT,
          fontSize: '9px',
          fontStyle: 'bold',
          color: HULL_INFO[prof.hull].hex,
        })
        .setOrigin(1, 1)
        .setAlpha(0.75);
    });
    this.select(o.selected);
  }

  select(id: string): void {
    const p = this.cells.get(id);
    if (p) this.highlight.setPosition(p.x, p.y).setVisible(true);
  }

  /** Show co-op teammates' choices as coloured corner pips. */
  markOthers(picks: { shipId: string; color: number }[]): void {
    for (const p of this.pips) p.destroy();
    this.pips = [];
    const count = new Map<string, number>();
    for (const pk of picks) {
      const cell = this.cells.get(pk.shipId);
      if (!cell) continue;
      const n = count.get(pk.shipId) ?? 0;
      count.set(pk.shipId, n + 1);
      const dot = this.scene.add
        .circle(cell.x - this.o.cellW / 2 + 10 + n * 9, cell.y - this.o.cellH / 2 + 9, 4, pk.color)
        .setStrokeStyle(1, 0x000000);
      this.pips.push(dot);
    }
  }
}

export const PLAYER_COLORS = [0x4fd1ff, 0xffd479, 0x62e6ac, 0xff8bd0];
export const PLAYER_HEX = ['#4fd1ff', '#ffd479', '#62e6ac', '#ff8bd0'];
