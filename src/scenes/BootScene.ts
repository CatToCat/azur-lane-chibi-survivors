import Phaser from 'phaser';
import manifest from '../data/chibis.json';
import { t } from '../game/strings';
import { C, FONT, VIEW_H, VIEW_W, type Chibi } from '../game/types';
import { makeTextures } from './textures';

const CHIBIS = manifest as Chibi[];

/** Loads sprites once, generates textures, then routes to the menu. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const bar = this.add.rectangle(VIEW_W / 2 - 150, VIEW_H / 2, 0, 6, C.cyan).setOrigin(0, 0.5);
    this.add.rectangle(VIEW_W / 2, VIEW_H / 2, 300, 6).setStrokeStyle(1, C.line);
    this.add
      .text(VIEW_W / 2, VIEW_H / 2 - 30, t('title'), { fontFamily: FONT, fontSize: '22px', color: '#eaf7ff' })
      .setOrigin(0.5);
    this.load.on('progress', (v: number) => (bar.width = 300 * v));
    for (const c of CHIBIS) this.load.image(c.id, c.file);
    this.load.on('loaderror', (file: { key: string }) => {
      console.warn('[assets] missing chibi sprite:', file.key, '— run `npm run fetch:chibi`');
    });
  }

  create(): void {
    makeTextures(this);
    this.scene.start('Menu');
  }
}

export function chibiList(): Chibi[] {
  return CHIBIS;
}
