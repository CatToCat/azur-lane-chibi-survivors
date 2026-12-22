import Phaser from 'phaser';
import { PRESET_ORDER, rewardMultiplier, type DifficultyPreset } from '../game/difficulty';
import { activeDifficulty, formatTime, getSave, patch, shipRecord } from '../game/save';
import { getShipProfile, HULL_INFO } from '../game/ships';
import { STAGES, type StageId } from '../game/stages';
import { t, tk, type StringKey } from '../game/strings';
import { isShipUnlocked, UNLOCK_RULES } from '../game/tech';
import { C, VIEW_W, type Chibi } from '../game/types';
import { chibiList } from './BootScene';
import { RosterGrid } from './RosterGrid';
import { backdrop, button, fadeTo, title, txt, type Button } from './ui';

/** Solo sortie setup: ship, stage and difficulty. */
export class StartScene extends Phaser.Scene {
  private selected!: Chibi;
  private stage: StageId = 'solomon';
  private nameLabel!: Phaser.GameObjects.Text;
  private classLabel!: Phaser.GameObjects.Text;
  private bestLabel!: Phaser.GameObjects.Text;
  private diffLabel!: Phaser.GameObjects.Text;
  private stageBtns: { id: StageId; b: Button }[] = [];
  private diffBtns: { id: DifficultyPreset; b: Button }[] = [];

  constructor() {
    super('Start');
  }

  create(): void {
    backdrop(this);
    this.cameras.main.fadeIn(200, 5, 8, 15);
    const list = chibiList();
    const last = getSave().history[0]?.ship;
    this.selected = list.find((c) => c.id === last && isShipUnlocked(c.id)) ?? list[0];

    title(this, 34, t('rosterLabel'), 24);

    const cols = 8;
    const cellW = 100;
    new RosterGrid(this, {
      x: (VIEW_W - cols * cellW) / 2,
      y: 58,
      cols,
      cellW,
      cellH: 72,
      selected: this.selected.id,
      onHover: (c) => this.showInfo(c),
      onPick: (c) => {
        this.selected = c;
        this.showInfo(c);
      },
    });

    this.nameLabel = txt(this, VIEW_W / 2, 360, '', 20, C.text);
    this.classLabel = txt(this, VIEW_W / 2, 382, '', 12, C.cyanSoft).setFontStyle('bold');
    this.bestLabel = txt(this, VIEW_W / 2, 400, '', 11, C.dim);
    this.showInfo(this.selected);

    // stages
    const sy = 428;
    txt(this, 120, sy, t('stageLabel'), 12, C.dim, [1, 0.5]);
    STAGES.forEach((s, i) => {
      const b = button(this, 200 + i * 140, sy, `${s.icon} ${tk(s.nameKey)}`, () => {
        this.stage = s.id;
        this.refreshToggles();
      }, { w: 132, h: 26, size: 11 });
      this.stageBtns.push({ id: s.id, b });
    });

    // difficulty
    const dy = 462;
    txt(this, 120, dy, t('difficultyLabel'), 12, C.dim, [1, 0.5]);
    PRESET_ORDER.forEach((id, i) => {
      const b = button(this, 180 + i * 100, dy, t(`diff.${id}` as StringKey), () => {
        if (id === 'custom') {
          fadeTo(this, 'Settings', { tab: 'difficulty', back: 'Start' });
          return;
        }
        patch((d) => (d.settings.preset = id));
        this.refreshToggles();
      }, { w: 94, h: 26, size: 11 });
      this.diffBtns.push({ id, b });
    });
    this.diffLabel = txt(this, 690, dy, '', 11, C.dim, [0, 0.5]);

    button(this, VIEW_W / 2 + 90, 508, t('start'), () => this.sortie(), { w: 200, h: 40, size: 18, bold: true, active: true });
    button(this, VIEW_W / 2 - 110, 508, t('menuBack'), () => fadeTo(this, 'Menu'), { w: 140, h: 36, size: 13 });

    this.refreshToggles();
    this.input.keyboard?.on('keydown-ENTER', () => this.sortie());
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, 'Menu'));
  }

  private refreshToggles(): void {
    for (const s of this.stageBtns) s.b.setActive(s.id === this.stage);
    const preset = getSave().settings.preset;
    for (const d of this.diffBtns) d.b.setActive(d.id === preset);
    const mult = rewardMultiplier(activeDifficulty());
    this.diffLabel.setText(`${t(`diffDesc.${preset}` as StringKey)}\n${t('rewardLabel', { mult })}`);
  }

  private showInfo(c: Chibi): void {
    const prof = getShipProfile(c.id);
    this.nameLabel.setText(c.name);
    this.classLabel
      .setText(`${t(`hull${prof.hull}` as StringKey)}  ·  ${t(`wpn.${prof.weapon.type}` as StringKey)}`)
      .setColor(HULL_INFO[prof.hull].hex);
    if (!isShipUnlocked(c.id)) {
      const rule = UNLOCK_RULES[c.id];
      this.bestLabel.setText(`🔒  ${rule ? tk(rule.conditionKey) : t('lockedShip')}`).setColor('#ff5d6c');
      return;
    }
    const rec = shipRecord(c.id);
    this.bestLabel
      .setText(rec.runs > 0 ? t('bestForShip', { time: formatTime(rec.bestTime), kills: rec.bestKills }) : '')
      .setColor(C.dim);
  }

  private sortie(): void {
    if (!isShipUnlocked(this.selected.id)) return;
    fadeTo(this, 'Game', { mode: 'solo', shipId: this.selected.id, stageId: this.stage });
  }
}
