import Phaser from 'phaser';
import { initAudio, unlockAudio } from './game/audio';
import { getSave } from './game/save';
import { initLocale } from './game/strings';
import { RENDER_SCALE, VIEW_H, VIEW_W } from './game/types';
import { GameScene } from './scenes/GameScene';
import { SettingsScene } from './scenes/SettingsScene';
import { StartScene } from './scenes/StartScene';

initLocale(getSave().settings.locale);
initAudio(getSave().settings.sound);

// Every Text object renders its glyphs into an internal canvas. At the default
// resolution of 1 the letters turn blurry once the camera zooms, so bump it to
// match the internal render scale.
const textFactory = Phaser.GameObjects.GameObjectFactory.prototype as unknown as {
  text: (
    x: number,
    y: number,
    content: string,
    style?: Phaser.Types.GameObjects.Text.TextStyle
  ) => Phaser.GameObjects.Text;
};
const baseText = textFactory.text;
textFactory.text = function (x, y, content, style) {
  return baseText.call(this, x, y, content, style).setResolution(RENDER_SCALE);
};

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#05080f',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    // Backing-store size; the camera zooms by RENDER_SCALE so gameplay still
    // lays out on a 960x540 grid.
    width: VIEW_W * RENDER_SCALE,
    height: VIEW_H * RENDER_SCALE,
  },
  physics: {
    default: 'arcade',
    arcade: { debug: false },
  },
  scene: [SettingsScene, StartScene, GameScene],
};

const game = new Phaser.Game(config);

// Browsers only allow audio after a user gesture; resume on the first one.
const unlock = () => {
  unlockAudio();
  window.removeEventListener('pointerdown', unlock);
  window.removeEventListener('keydown', unlock);
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

// dev helper: lets the smoke test / console drive scenes directly
(window as unknown as { __game: Phaser.Game }).__game = game;
