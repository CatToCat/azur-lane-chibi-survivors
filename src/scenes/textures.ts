import Phaser from 'phaser';
import { C } from '../game/types';

/** Procedurally generated textures shared by every scene. */
export function makeTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('px_bullet')) return;
  const g = scene.add.graphics();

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
  g.clear();
  extraTextures(g);
  g.destroy();
}

function extraTextures(g: Phaser.GameObjects.Graphics): void {
  // AP laser (CL evolution)
  g.fillStyle(0x62e6ac, 0.35);
  g.fillRoundedRect(0, 0, 34, 8, 4);
  g.fillStyle(0xeafff5, 1);
  g.fillRoundedRect(4, 2, 26, 4, 2);
  g.generateTexture('px_laser', 34, 8);
  g.clear();

  // rainbow torpedo (DD evolution)
  const cols = [0xff5d6c, 0xffd479, 0x62e6ac, 0x4fd1ff, 0xd885ff];
  cols.forEach((c, i) => {
    g.fillStyle(c, 1);
    g.fillRect(i * 5, 2, 5, 9);
  });
  g.fillStyle(0xffffff, 1);
  g.fillCircle(25, 6.5, 3.5);
  g.generateTexture('px_rainbow', 29, 13);
  g.clear();

  // missile
  g.fillStyle(0xeeeeee, 1);
  g.fillRoundedRect(2, 2, 16, 6, 3);
  g.fillStyle(0xff8b3d, 1);
  g.fillTriangle(0, 0, 4, 5, 0, 10);
  g.fillStyle(0xff3b4d, 1);
  g.fillCircle(17, 5, 2.5);
  g.generateTexture('px_missile', 20, 10);
  g.clear();

  // drone
  g.fillStyle(0x4fd1ff, 0.3);
  g.fillCircle(14, 14, 14);
  g.fillStyle(0xdff6ff, 1);
  g.fillCircle(14, 14, 7);
  g.lineStyle(2, 0x4fd1ff, 1);
  g.strokeCircle(14, 14, 10);
  g.generateTexture('px_drone', 28, 28);
  g.clear();

  // mid / big gems
  for (const [key, col, r] of [
    ['px_gem_mid', 0x5cbbff, 10],
    ['px_gem_big', 0xff5d8f, 12],
  ] as const) {
    const s = r * 2;
    g.fillStyle(col, 0.25);
    g.fillCircle(r, r, r);
    g.fillStyle(col, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(r, 1),
        new Phaser.Math.Vector2(s - 3, r),
        new Phaser.Math.Vector2(r, s - 1),
        new Phaser.Math.Vector2(3, r),
      ],
      true
    );
    g.fillStyle(0xffffff, 0.7);
    g.fillCircle(r - 2, r - 3, 2);
    g.generateTexture(key, s, s);
    g.clear();
  }

  // heal pickup (cross)
  g.fillStyle(0x62e6ac, 0.3);
  g.fillCircle(12, 12, 12);
  g.fillStyle(0xffffff, 1);
  g.fillRect(9, 4, 6, 16);
  g.fillRect(4, 9, 16, 6);
  g.generateTexture('px_heal', 24, 24);
  g.clear();

  // magnet pickup
  g.fillStyle(0x4fd1ff, 0.3);
  g.fillCircle(12, 12, 12);
  g.lineStyle(4, 0xff5d6c, 1);
  g.beginPath();
  g.arc(12, 11, 6, Math.PI, 0, false);
  g.strokePath();
  g.fillStyle(0xffffff, 1);
  g.fillRect(4, 11, 4, 6);
  g.fillRect(16, 11, 4, 6);
  g.generateTexture('px_magnet', 24, 24);
  g.clear();

  // bomb pickup
  g.fillStyle(0xffd479, 0.3);
  g.fillCircle(12, 13, 12);
  g.fillStyle(0x223344, 1);
  g.fillCircle(12, 14, 7);
  g.fillStyle(0xffd479, 1);
  g.fillRect(11, 3, 3, 5);
  g.generateTexture('px_bomb', 24, 26);
  g.clear();

  // coin
  g.fillStyle(0xffd479, 1);
  g.fillCircle(7, 7, 7);
  g.fillStyle(0xfff0aa, 1);
  g.fillCircle(6, 6, 3);
  g.generateTexture('px_coin', 14, 14);
  g.clear();

  // supply chest
  g.fillStyle(0x8a5a2b, 1);
  g.fillRoundedRect(0, 6, 32, 22, 3);
  g.fillStyle(0xb07a3e, 1);
  g.fillRoundedRect(0, 0, 32, 12, 3);
  g.fillStyle(0xffd479, 1);
  g.fillRect(13, 8, 6, 9);
  g.lineStyle(2, 0xffd479, 1);
  g.strokeRoundedRect(1, 1, 30, 26, 3);
  g.generateTexture('px_chest', 32, 28);
  g.clear();

  // depth-charge zone
  g.fillStyle(0x2aa8ff, 0.22);
  g.fillCircle(64, 64, 64);
  g.lineStyle(3, 0x8fe3ff, 0.7);
  g.strokeCircle(64, 64, 61);
  g.lineStyle(2, 0x8fe3ff, 0.35);
  g.strokeCircle(64, 64, 40);
  g.generateTexture('px_zone', 128, 128);
  g.clear();

  // lightning warning zone
  g.fillStyle(0xffe24a, 0.12);
  g.fillCircle(64, 64, 64);
  g.lineStyle(3, 0xffe24a, 0.85);
  g.strokeCircle(64, 64, 61);
  g.generateTexture('px_warn', 128, 128);
  g.clear();

  // AA aura ring
  g.lineStyle(3, 0x62e6ac, 0.55);
  g.strokeCircle(64, 64, 61);
  g.fillStyle(0x62e6ac, 0.08);
  g.fillCircle(64, 64, 61);
  g.generateTexture('px_aa', 128, 128);
  g.clear();

  // offscreen ally / boss arrow
  g.fillStyle(0xffffff, 1);
  g.fillTriangle(0, 0, 18, 9, 0, 18);
  g.generateTexture('px_arrow', 18, 18);
  g.clear();

  // tiny white pixel for generic rects
  g.fillStyle(0xffffff, 1);
  g.fillRect(0, 0, 4, 4);
  g.generateTexture('px_white', 4, 4);
  g.clear();

  // ranged-enemy marker (purple ring) and charger marker (orange)
  g.lineStyle(3, 0xc462ff, 0.9);
  g.strokeEllipse(24, 10, 44, 18);
  g.generateTexture('px_ring_ranged', 48, 20);
  g.clear();
  g.lineStyle(3, 0xff8b3d, 0.9);
  g.strokeEllipse(24, 10, 44, 18);
  g.generateTexture('px_ring_charger', 48, 20);
  g.clear();
}
