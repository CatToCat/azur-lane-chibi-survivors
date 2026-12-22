import Phaser from 'phaser';
import { formatTime, getSave, patch, playerName } from '../game/save';
import { t, tk } from '../game/strings';
import { getTechBonus, getTechPoints } from '../game/tech';
import { C, VIEW_H, VIEW_W } from '../game/types';
import { Room, setCurrentRoom } from '../net/room';
import { activeDifficulty } from '../game/save';
import { chibiList } from './BootScene';
import { backdrop, button, domInput, fadeTo, title, txt, type Button } from './ui';

/** Title screen: mode selection, commander name, continue, invite links. */
export class MenuScene extends Phaser.Scene {
  private status!: Phaser.GameObjects.Text;
  private busy = false;
  private joinRow: Phaser.GameObjects.GameObject[] = [];
  private codeInput?: HTMLInputElement;

  constructor() {
    super('Menu');
  }

  create(data: { error?: string }): void {
    this.busy = false;
    this.joinRow = [];
    this.codeInput = undefined;
    backdrop(this);
    this.cameras.main.fadeIn(200, 5, 8, 15);

    if (!this.textures.exists(chibiList()[0]?.id ?? '')) {
      title(this, VIEW_H / 2 - 46, t('assetMissingTitle'), 26).setColor(C.gold);
      txt(this, VIEW_W / 2, VIEW_H / 2 + 18, t('assetMissingBody'), 15).setWordWrapWidth(620).setAlign('center');
      return;
    }

    title(this, 74, t('title'), 44);
    txt(this, VIEW_W / 2, 110, t('subtitle'), 12, C.dim).setLetterSpacing(6);
    this.drawMascots();

    // commander name
    txt(this, VIEW_W / 2, 150, t('playerNameLabel'), 12, C.dim);
    domInput(this, VIEW_W / 2, 176, 220, {
      value: getSave().settings.playerName,
      placeholder: 'Commander',
      maxLength: 16,
      onChange: (v) => patch((d) => (d.settings.playerName = v.trim().slice(0, 16))),
    });

    const x = VIEW_W / 2;
    let y = 232;
    const save = getSave();
    if (save.run) {
      button(
        this,
        x,
        y,
        t('continueRun', { time: formatTime(save.run.elapsed), level: save.run.level }),
        () => fadeTo(this, 'Game', { mode: 'solo', resume: true }),
        { w: 300, h: 40, accent: C.cyan, active: true }
      );
      y += 50;
    }

    const entries: [string, string, () => void][] = [
      [t('menuSolo'), t('menuSoloDesc'), () => fadeTo(this, 'Start', { mode: 'solo' })],
      [t('menuHost'), t('menuHostDesc'), () => this.host()],
      [t('menuJoin'), t('menuJoinDesc'), () => this.showJoin()],
    ];
    for (const [label, desc, fn] of entries) {
      const b = button(this, x, y, label, fn, { w: 300, h: 42, size: 16, bold: true });
      b.box.on('pointerover', () => this.status.setText(desc).setColor(C.dim));
      y += 50;
    }

    const row = y + 4;
    button(this, x - 78, row, `⚙ ${t('menuSettings')}`, () => fadeTo(this, 'Settings'), { w: 144, h: 34, size: 13 });
    button(this, x + 78, row, `🔬 ${t('menuTech')}`, () => fadeTo(this, 'Tech'), { w: 144, h: 34, size: 13, color: C.gold });

    this.status = txt(this, VIEW_W / 2, VIEW_H - 54, '', 13, C.dim);
    txt(this, VIEW_W / 2, VIEW_H - 22, t('controlsHint'), 11, C.dim).setAlpha(0.7);
    txt(this, VIEW_W - 14, 14, t('techPoints', { pts: getTechPoints() }), 12, C.gold, [1, 0]);
    txt(this, 14, 14, 'v0.3.0', 11, C.dim, [0, 0]).setAlpha(0.6);

    if (data?.error) this.status.setText(t('joinFailed', { reason: tk(`err.${data.error}`) })).setColor('#ff8b96');

    // invite link: ?room=CODE
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('room');
    if (invite && !data?.error) {
      params.delete('room');
      const q = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (q ? `?${q}` : ''));
      this.join(invite);
    }
  }

  private drawMascots(): void {
    const list = chibiList();
    const picks = ['laffey', 'belfast', 'bismarck', 'enterprise'];
    const pos = [
      [150, 300],
      [230, 420],
      [VIEW_W - 230, 420],
      [VIEW_W - 150, 300],
    ];
    picks.forEach((id, i) => {
      if (!list.some((c) => c.id === id) || !this.textures.exists(id)) return;
      const img = this.add.image(pos[i][0], pos[i][1], id).setOrigin(0.5, 1);
      img.setScale(110 / img.height).setFlipX(i >= 2);
      this.tweens.add({ targets: img, y: pos[i][1] - 8, duration: 1300 + i * 170, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.add.ellipse(pos[i][0], pos[i][1], 70, 16, 0x000000, 0.35).setDepth(-1);
    });
  }

  private me() {
    const s = getSave();
    const last = s.history[0]?.ship ?? chibiList()[0].id;
    return { name: playerName(), shipId: last, tech: getTechBonus() };
  }

  private host(): void {
    if (this.busy) return;
    this.busy = true;
    this.status.setText(t('creatingRoom')).setColor(C.cyanSoft);
    const s = getSave().settings;
    Room.create(this.me(), { stageId: 'solomon', preset: s.preset, difficulty: activeDifficulty() })
      .then((room) => {
        setCurrentRoom(room);
        fadeTo(this, 'Lobby');
      })
      .catch((err) => {
        this.busy = false;
        this.status.setText(t('joinFailed', { reason: String(err?.type ?? err?.message ?? 'error') })).setColor('#ff8b96');
      });
  }

  private showJoin(): void {
    if (this.codeInput) {
      this.codeInput.focus();
      return;
    }
    const y = VIEW_H - 92;
    this.codeInput = domInput(this, VIEW_W / 2 - 50, y, 180, {
      placeholder: t('joinPrompt'),
      maxLength: 5,
      upper: true,
      onEnter: (v) => this.join(v),
    });
    this.codeInput.focus();
    const b: Button = button(this, VIEW_W / 2 + 100, y, t('joinBtn'), () => this.join(this.codeInput!.value), { w: 90, h: 32 });
    this.joinRow.push(b.box, b.label);
  }

  private join(code: string): void {
    const clean = code.trim().toUpperCase();
    if (this.busy || clean.length < 4) return;
    this.busy = true;
    this.status.setText(t('connecting')).setColor(C.cyanSoft);
    Room.join(clean, this.me())
      .then((room) => {
        setCurrentRoom(room);
        fadeTo(this, 'Lobby');
      })
      .catch((err: Error) => {
        this.busy = false;
        this.status.setText(t('joinFailed', { reason: tk(`err.${err.message}`) })).setColor('#ff8b96');
      });
  }
}
