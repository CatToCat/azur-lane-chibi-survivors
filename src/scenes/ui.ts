import Phaser from 'phaser';
import { sfx } from '../game/audio';
import { C, FONT, VIEW_H, VIEW_W } from '../game/types';

export interface Button {
  box: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  setLabel: (s: string) => void;
  setEnabled: (on: boolean) => void;
  setActive: (on: boolean) => void;
  destroy: () => void;
}

export interface ButtonOpts {
  w?: number;
  h?: number;
  size?: number;
  color?: string;
  accent?: number;
  fill?: number;
  active?: boolean;
  bold?: boolean;
  silent?: boolean;
}

/** Rect + label button with hover/active states. */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  onClick: () => void,
  opts: ButtonOpts = {}
): Button {
  const w = opts.w ?? 200;
  const h = opts.h ?? 40;
  const accent = opts.accent ?? C.cyan;
  const baseFill = opts.fill ?? C.panelHi;
  let enabled = true;
  let active = !!opts.active;

  const box = scene.add.rectangle(x, y, w, h, baseFill, 0.92).setInteractive({ useHandCursor: true });
  const label = scene.add
    .text(x, y, text, {
      fontFamily: FONT,
      fontSize: `${opts.size ?? 15}px`,
      fontStyle: opts.bold ? 'bold' : 'normal',
      color: opts.color ?? '#eaf7ff',
    })
    .setOrigin(0.5);

  const paint = (hover: boolean) => {
    if (!enabled) {
      box.setFillStyle(0x0a1626, 0.7).setStrokeStyle(1, C.line, 0.6);
      label.setAlpha(0.45);
      return;
    }
    label.setAlpha(1);
    if (active) box.setFillStyle(0x1d4666, 1).setStrokeStyle(2, accent, 1);
    else if (hover) box.setFillStyle(0x1d4666, 1).setStrokeStyle(1.5, accent, 0.9);
    else box.setFillStyle(baseFill, 0.92).setStrokeStyle(1, C.line, 1);
  };
  paint(false);

  box.on('pointerover', () => paint(true));
  box.on('pointerout', () => paint(false));
  box.on('pointerdown', () => {
    if (!enabled) return;
    if (!opts.silent) sfx('ui');
    onClick();
  });

  return {
    box,
    label,
    setLabel: (s) => label.setText(s),
    setEnabled: (on) => {
      enabled = on;
      paint(false);
    },
    setActive: (on) => {
      active = on;
      paint(false);
    },
    destroy: () => {
      box.destroy();
      label.destroy();
    },
  };
}

export function title(scene: Phaser.Scene, y: number, text: string, size = 30): Phaser.GameObjects.Text {
  return scene.add
    .text(VIEW_W / 2, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: '#eaf7ff' })
    .setOrigin(0.5)
    .setShadow(0, 0, '#4fd1ff', 14, false, true);
}

export function txt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size = 13,
  color: string = C.text,
  origin: [number, number] = [0.5, 0.5]
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color })
    .setOrigin(origin[0], origin[1]);
}

export function backdrop(scene: Phaser.Scene): void {
  const g = scene.add.graphics();
  g.fillGradientStyle(0x071021, 0x071021, 0x03060c, 0x03060c, 1);
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.lineStyle(1, C.line, 0.35);
  for (let x = 0; x <= VIEW_W; x += 48) g.lineBetween(x, 0, x, VIEW_H);
  for (let y = 0; y <= VIEW_H; y += 48) g.lineBetween(0, y, VIEW_W, y);
  g.lineStyle(1, C.cyan, 0.12);
  g.strokeCircle(VIEW_W / 2, VIEW_H / 2, 260);
  g.strokeCircle(VIEW_W / 2, VIEW_H / 2, 340);
  const glow = scene.add.graphics();
  glow.fillStyle(C.cyan, 0.05);
  glow.fillCircle(VIEW_W / 2, 290, 300);
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.85): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(x, y, w, h, C.panel, alpha).setOrigin(0, 0).setStrokeStyle(1, C.line, 0.9);
}

export function fadeTo(scene: Phaser.Scene, key: string, data?: object): void {
  scene.cameras.main.fadeOut(180, 5, 8, 15);
  scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start(key, data));
}

/**
 * Native text input overlaid on the canvas (names, room codes, chat).
 * Positioned in design coordinates and kept in sync with canvas scaling.
 */
export function domInput(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  opts: { value?: string; placeholder?: string; maxLength?: number; upper?: boolean; onEnter?: (v: string) => void; onChange?: (v: string) => void }
): HTMLInputElement {
  const el = document.createElement('input');
  el.type = 'text';
  el.value = opts.value ?? '';
  el.placeholder = opts.placeholder ?? '';
  el.maxLength = opts.maxLength ?? 32;
  el.autocomplete = 'off';
  el.spellcheck = false;
  Object.assign(el.style, {
    position: 'fixed',
    zIndex: '10',
    background: '#0b1524',
    color: '#eaf7ff',
    border: '1px solid #1d3d5c',
    borderRadius: '4px',
    outline: 'none',
    fontFamily: FONT,
    textAlign: 'center',
    padding: '0',
    boxSizing: 'border-box',
    textTransform: opts.upper ? 'uppercase' : 'none',
    letterSpacing: opts.upper ? '0.3em' : 'normal',
  } satisfies Partial<CSSStyleDeclaration>);
  document.body.appendChild(el);

  const place = () => {
    const rect = scene.game.canvas.getBoundingClientRect();
    const sx = rect.width / VIEW_W;
    const sy = rect.height / VIEW_H;
    const h = 32;
    el.style.left = `${rect.left + (x - w / 2) * sx}px`;
    el.style.top = `${rect.top + (y - h / 2) * sy}px`;
    el.style.width = `${w * sx}px`;
    el.style.height = `${h * sy}px`;
    el.style.fontSize = `${14 * sy}px`;
  };
  place();
  scene.scale.on('resize', place);
  window.addEventListener('resize', place);

  el.addEventListener('focus', () => (el.style.borderColor = '#4fd1ff'));
  el.addEventListener('blur', () => (el.style.borderColor = '#1d3d5c'));
  el.addEventListener('input', () => opts.onChange?.(opts.upper ? el.value.toUpperCase() : el.value));
  el.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Enter') opts.onEnter?.(opts.upper ? el.value.toUpperCase() : el.value);
  });
  // Phaser keyboard captures keys at window level; stop key events leaking into the game.
  el.addEventListener('keyup', (ev) => ev.stopPropagation());

  const cleanup = () => {
    window.removeEventListener('resize', place);
    scene.scale.off('resize', place);
    el.remove();
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  return el;
}

export function toast(scene: Phaser.Scene, message: string, y = 80): void {
  const c = scene.add.container(VIEW_W / 2, y + 8).setScrollFactor(0).setDepth(3500);
  const t = scene.add.text(0, 0, message, { fontFamily: FONT, fontSize: '13px', color: '#eaf7ff' }).setOrigin(0.5);
  const bg = scene.add.rectangle(0, 0, Math.max(200, t.width + 36), 32, C.panel, 0.95).setStrokeStyle(1, C.cyan);
  c.add([bg, t]);
  c.setAlpha(0);
  scene.tweens.add({
    targets: c,
    alpha: 1,
    y,
    duration: 160,
    ease: 'Back.easeOut',
    onComplete: () =>
      scene.time.delayedCall(1400, () =>
        scene.tweens.add({ targets: c, alpha: 0, y: y - 12, duration: 220, onComplete: () => c.destroy() })
      ),
  });
}
