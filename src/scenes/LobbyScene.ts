import Phaser from 'phaser';
import { PRESET_ORDER, rewardMultiplier, type DifficultyPreset } from '../game/difficulty';
import { activeDifficulty, getSave, patch } from '../game/save';
import { getShipProfile, HULL_INFO } from '../game/ships';
import { STAGES } from '../game/stages';
import { t, tk, type StringKey } from '../game/strings';
import { getTechBonus } from '../game/tech';
import { C, VIEW_W, type Chibi } from '../game/types';
import { currentRoom, setCurrentRoom, type ChatLine, type LobbyState, type Room } from '../net/room';
import type { RunConfig } from '../sim/types';
import { chibiList } from './BootScene';
import { PLAYER_COLORS, PLAYER_HEX, RosterGrid } from './RosterGrid';
import { backdrop, button, domInput, fadeTo, panel, title, toast, txt, type Button } from './ui';

const SLOT_W = 200;
const SLOT_Y = 70;

/** Pre-run co-op lobby: slots, ship pick, ready-up, host settings, chat. */
export class LobbyScene extends Phaser.Scene {
  private room!: Room;
  private slotObjs: Phaser.GameObjects.GameObject[] = [];
  private grid!: RosterGrid;
  private startBtn?: Button;
  private readyBtn?: Button;
  private stageBtns: Button[] = [];
  private diffBtns: Button[] = [];
  private infoText!: Phaser.GameObjects.Text;
  private chatText!: Phaser.GameObjects.Text;
  private leaving = false;

  constructor() {
    super('Lobby');
  }

  create(): void {
    const room = currentRoom();
    if (!room || !room.state) {
      this.scene.start('Menu');
      return;
    }
    this.room = room;
    this.leaving = false;
    this.slotObjs = [];
    this.stageBtns = [];
    this.diffBtns = [];
    backdrop(this);
    this.cameras.main.fadeIn(200, 5, 8, 15);

    title(this, 22, t('lobbyTitle'), 20);
    const code = room.code;
    txt(this, 20, 22, t('roomCode', { code }), 18, C.gold, [0, 0.5]).setFontStyle('bold').setLetterSpacing(2);
    button(this, 250, 22, t('copyCode'), () => this.copyInvite(), { w: 120, h: 24, size: 11 });
    button(this, VIEW_W - 80, 22, t('leaveRoom'), () => this.leave(), { w: 130, h: 26, size: 12, accent: C.danger });

    const me = this.myMember();
    const cols = 10;
    const cellW = 62;
    this.grid = new RosterGrid(this, {
      x: 18,
      y: 176,
      cols,
      cellW,
      cellH: 50,
      selected: me?.shipId ?? chibiList()[0].id,
      onPick: (c: Chibi) => this.room.send({ t: 'member', shipId: c.id }),
    });

    // right column: settings + chat
    const rx = 18 + cols * cellW + 14;
    const rw = VIEW_W - rx - 14;
    panel(this, rx, 176, rw, 290);
    txt(this, rx + 12, 186, t('stageLabel'), 11, C.dim, [0, 0]);
    STAGES.forEach((s, i) => {
      const b = button(this, rx + 12 + 92 * i + 44, 216, s.icon, () => this.room.updateLobby((st) => (st.stageId = s.id)), {
        w: 86,
        h: 30,
        size: 16,
      });
      b.box.on('pointerover', () => this.infoText.setText(tk(s.nameKey) + '\n' + tk(s.descKey)));
      this.stageBtns.push(b);
    });
    txt(this, rx + 12, 242, t('difficultyLabel'), 11, C.dim, [0, 0]);
    PRESET_ORDER.filter((p) => p !== 'custom').forEach((id, i) => {
      const b = button(this, rx + 12 + (i % 2) * 138 + 66, 270 + Math.floor(i / 2) * 32, t(`diff.${id}` as StringKey), () => this.setPreset(id), {
        w: 132,
        h: 26,
        size: 12,
      });
      this.diffBtns.push(b);
    });
    const custom = button(this, rx + rw / 2, 334, t('diff.custom'), () => this.setPreset('custom'), { w: rw - 24, h: 26, size: 12 });
    this.diffBtns.push(custom);
    this.infoText = txt(this, rx + 12, 356, '', 11, C.dim, [0, 0]).setWordWrapWidth(rw - 24).setLineSpacing(3);

    // chat
    this.chatText = txt(this, 22, 438, '', 11, C.text, [0, 1]).setLineSpacing(2).setWordWrapWidth(600);
    domInput(this, 328, 456, 620, {
      placeholder: t('chatPlaceholder'),
      maxLength: 120,
      onEnter: (v) => {
        if (!v.trim()) return;
        this.room.send({ t: 'chat', text: v.trim() });
        const el = document.activeElement as HTMLInputElement | null;
        if (el) el.value = '';
      },
    });

    // bottom bar
    if (room.role === 'host') {
      this.startBtn = button(this, VIEW_W - 130, 502, t('startRun'), () => this.start(), { w: 220, h: 44, size: 17, bold: true, active: true });
    } else {
      this.readyBtn = button(this, VIEW_W - 130, 502, t('toggleReady'), () => {
        const m = this.myMember();
        this.room.send({ t: 'member', ready: !m?.ready });
      }, { w: 220, h: 44, size: 16, bold: true });
    }
    txt(this, 22, 502, t('lobbyHint'), 12, C.dim, [0, 0.5]);
    this.statusText = txt(this, VIEW_W - 130, 530, '', 11, C.dim);

    room.handlers.onLobby = (s) => this.refresh(s);
    room.handlers.onChat = () => this.refreshChat();
    room.handlers.onStart = (cfg) => this.launch(cfg);
    room.handlers.onClosed = (reason) => {
      if (!this.leaving) this.scene.start('Menu', { error: reason });
    };
    room.handlers.onPeerLeft = (_slot, name) => toast(this, t('peerLeft', { name }), 160);
    room.handlers.onCtl = () => undefined;
    room.handlers.onInput = undefined;
    room.handlers.onSnapshot = undefined;

    // host syncs own tech + settings in case they changed
    if (room.role === 'host') {
      room.updateLobby((s) => {
        const host = s.members.find((m) => m.slot === 0);
        if (host) host.tech = getTechBonus();
      });
    }
    this.refresh(room.state);
    this.refreshChat();
  }

  private statusText!: Phaser.GameObjects.Text;

  private myMember() {
    return this.room.state?.members.find((m) => m.slot === this.room.mySlot);
  }

  private setPreset(id: DifficultyPreset): void {
    if (this.room.role !== 'host') {
      toast(this, t('hostOnly'), 160);
      return;
    }
    patch((d) => (d.settings.preset = id));
    this.room.updateLobby((s) => {
      s.preset = id;
      s.difficulty = activeDifficulty();
    });
    if (id === 'custom') toast(this, t('customFromPreset'), 160);
  }

  private refresh(s: LobbyState): void {
    for (const o of this.slotObjs) o.destroy();
    this.slotObjs = [];
    const left = (VIEW_W - SLOT_W * 4 - 30) / 2;
    for (let i = 0; i < 4; i++) {
      const x = left + i * (SLOT_W + 10);
      const m = s.members.find((mm) => mm.slot === i);
      const box = panel(this, x, SLOT_Y - 20, SLOT_W, 116, 0.8);
      if (m) box.setStrokeStyle(m.slot === this.room.mySlot ? 2 : 1, PLAYER_COLORS[i], 0.9);
      this.slotObjs.push(box);
      if (!m) {
        this.slotObjs.push(txt(this, x + SLOT_W / 2, SLOT_Y + 38, t('emptySlot'), 11, C.dim).setAlpha(0.6));
        continue;
      }
      const prof = getShipProfile(m.shipId);
      if (this.textures.exists(m.shipId)) {
        const img = this.add.image(x + 46, SLOT_Y + 88, m.shipId).setOrigin(0.5, 1);
        img.setScale(84 / img.height);
        this.slotObjs.push(img);
      }
      const tags = [m.slot === 0 ? t('hostTag') : '', m.slot === this.room.mySlot ? t('youTag') : ''].filter(Boolean).join(' · ');
      this.slotObjs.push(
        txt(this, x + 92, SLOT_Y - 8, m.name, 14, PLAYER_HEX[i], [0, 0]).setFontStyle('bold'),
        txt(this, x + 92, SLOT_Y + 12, tags, 10, C.gold, [0, 0]),
        txt(this, x + 92, SLOT_Y + 30, chibiList().find((c) => c.id === m.shipId)?.name ?? m.shipId, 12, C.text, [0, 0]),
        txt(this, x + 92, SLOT_Y + 47, t(`hull${prof.hull}` as StringKey), 11, HULL_INFO[prof.hull].hex, [0, 0]),
        txt(this, x + 92, SLOT_Y + 66, m.ready ? `✔ ${t('ready')}` : `… ${t('notReady')}`, 12, m.ready ? '#62e6ac' : C.dim, [0, 0]),
        txt(this, x + SLOT_W - 6, SLOT_Y + 90, m.slot === this.room.mySlot ? '' : t('pingMs', { ms: m.ping }), 9, C.dim, [1, 1])
      );
    }

    const me = this.myMember();
    if (me) this.grid.select(me.shipId);
    this.grid.markOthers(s.members.map((m) => ({ shipId: m.shipId, color: PLAYER_COLORS[m.slot] })));

    STAGES.forEach((st, i) => this.stageBtns[i]?.setActive(st.id === s.stageId));
    const order: DifficultyPreset[] = [...PRESET_ORDER.filter((p) => p !== 'custom'), 'custom'];
    order.forEach((p, i) => this.diffBtns[i]?.setActive(p === s.preset));
    const stage = STAGES.find((x) => x.id === s.stageId)!;
    this.infoText.setText(
      `${stage.icon} ${tk(stage.nameKey)}\n${t(`diff.${s.preset}` as StringKey)} · ${t('rewardLabel', { mult: rewardMultiplier(s.difficulty) })}\n${t(`diffDesc.${s.preset}` as StringKey)}`
    );

    const allReady = s.members.every((m) => m.ready);
    if (this.startBtn) {
      this.startBtn.setEnabled(allReady);
      this.statusText.setText(allReady ? '' : t('waitingReady'));
    } else {
      this.readyBtn?.setActive(!!me?.ready);
      this.readyBtn?.setLabel(me?.ready ? `✔ ${t('ready')}` : t('toggleReady'));
      this.statusText.setText(t('waitingHost'));
    }
  }

  private refreshChat(): void {
    const lines = this.room.chat.slice(-4).map((l: ChatLine) => (l.from ? `${l.from}: ${l.text}` : `· ${l.text}`));
    this.chatText.setText(lines.join('\n'));
  }

  private copyInvite(): void {
    const url = `${window.location.origin}${window.location.pathname}?room=${this.room.code}`;
    navigator.clipboard?.writeText(url).then(
      () => toast(this, t('copied'), 160),
      () => toast(this, url, 160)
    );
  }

  private start(): void {
    const s = this.room.state;
    if (!s || !s.members.every((m) => m.ready)) return;
    const cfg: RunConfig = {
      seed: (Math.random() * 2 ** 31) | 0,
      stageId: s.stageId,
      difficulty: s.difficulty,
      players: s.members.map((m) => ({ slot: m.slot, peerId: m.peerId, name: m.name, shipId: m.shipId, tech: m.tech })),
    };
    this.room.startRun(cfg);
    this.launch(cfg);
  }

  private launch(cfg: RunConfig): void {
    fadeTo(this, 'Game', { mode: this.room.role, cfg });
  }

  private leave(): void {
    this.leaving = true;
    setCurrentRoom(null);
    fadeTo(this, 'Menu');
  }
}

export function lobbyDefaults() {
  const s = getSave().settings;
  return { preset: s.preset, difficulty: activeDifficulty() };
}
