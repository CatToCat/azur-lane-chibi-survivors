import Phaser from 'phaser';
import { getSave } from './game/save';
import { initLocale } from './game/strings';
import { GameScene } from './scenes/GameScene';
import { SettingsScene } from './scenes/SettingsScene';
import { StartScene } from './scenes/StartScene';

initLocale(getSave().settings.locale);

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#05080f',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 540,
  },
  physics: {
    default: 'arcade',
    arcade: { debug: false },
  },
  scene: [SettingsScene, StartScene, GameScene],
};

const game = new Phaser.Game(config);

// dev helper: lets the smoke test / console drive scenes directly
(window as unknown as { __game: Phaser.Game }).__game = game;
