import Phaser from 'phaser';
import { setAudioEnabled, setMusicEnabled, setVolume, sfx, unlockAudio } from '../game/audio';
import {
  clampParam,
  formatParam,
  PARAM_SPECS,
  PRESET_ORDER,
  PRESETS,
  rewardMultiplier,
  type DifficultyPreset,
  type ParamSpec,
} from '../game/difficulty';
import { activeDifficulty, formatTime, getSave, patch, resetSave } from '../game/save';
import { initLocale, t, type StringKey } from '../game/strings';
import { C, VIEW_W } from '../game/types';
import { backdrop, button, fadeTo, panel, title, txt } from './ui';

type Tab = 'general' | 'difficulty' | 'audio';

const PANEL = { x: 60, y: 96, w: VIEW_W - 120, h: 380 };

export class SettingsScene extends Phaser.Scene {
  private tab: Tab = 'general';
  private back = 'Menu';
  private resetArmed = false;

  constructor() {
    super('Settings');
  }

  create(data: { tab?: Tab; back?: string }): void {
    this.tab = data?.tab ?? this.tab;
    this.back = data?.back ?? this.back;
    this.resetArmed = false;
    backdrop(this);
    title(this, 36, t('settingsTitle'), 28);

    const tabs: [Tab, StringKey][] = [
      ['general', 'tabGeneral'],
      ['difficulty', 'tabDifficulty'],
      ['audio', 'tabAudio'],
    ];
    tabs.forEach(([id, key], i) => {
      button(this, VIEW_W / 2 + (i - 1) * 150, 74, t(key), () => this.go(id), { w: 140, h: 30, size: 13, active: id === this.tab });
    });
    panel(this, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 0.8);

    if (this.tab === 'general') this.drawGeneral();
    else if (this.tab === 'difficulty') this.drawDifficulty();
    else this.drawAudio();

    button(this, VIEW_W / 2, 506, t('menuBack'), () => fadeTo(this, this.back), { w: 220, h: 40, size: 16, active: true });
    this.input.keyboard?.once('keydown-ESC', () => fadeTo(this, this.back));
  }

  private go(tab: Tab): void {
    this.scene.restart({ tab, back: this.back });
  }

  // ---------------------------------------------------------------------------

  private row(i: number, label: string): number {
    const y = PANEL.y + 36 + i * 58;
    txt(this, PANEL.x + 40, y, label, 15, C.text, [0, 0.5]);
    return y;
  }

  private segment(y: number, opts: { id: string; label: string }[], active: string, onPick: (id: string) => void): void {
    const w = 96;
    const right = PANEL.x + PANEL.w - 40;
    opts.forEach((o, i) => {
      const x = right - (opts.length - i) * (w + 6) + w / 2;
      button(this, x, y, o.label, () => onPick(o.id), { w, h: 34, size: 13, active: o.id === active });
    });
  }

  private onOff(i: number, label: string, value: boolean, set: (v: boolean) => void): void {
    const y = this.row(i, label);
    this.segment(y, [
      { id: 'on', label: t('on') },
      { id: 'off', label: t('off') },
    ], value ? 'on' : 'off', (id) => {
      set(id === 'on');
      this.go(this.tab);
    });
  }

  private drawGeneral(): void {
    const s = getSave().settings;
    const y0 = this.row(0, t('language'));
    this.segment(y0, [
      { id: 'auto', label: t('localeAuto') },
      { id: 'en', label: 'English' },
      { id: 'zh', label: '中文' },
    ], s.locale, (id) => {
      patch((d) => (d.settings.locale = id as 'auto' | 'en' | 'zh'));
      initLocale(id as 'auto' | 'en' | 'zh');
      this.go('general');
    });
    this.onOff(1, t('shake'), s.shake, (v) => patch((d) => (d.settings.shake = v)));
    this.onOff(2, t('damageNumbers'), s.damageNumbers, (v) => patch((d) => (d.settings.damageNumbers = v)));
    this.onOff(3, t('reducedFlash'), s.reducedFlash, (v) => patch((d) => (d.settings.reducedFlash = v)));

    const save = getSave();
    const y4 = this.row(4, t('progress'));
    txt(this, PANEL.x + 40, y4 + 20, t('progressValue', { runs: save.totals.runs, best: formatTime(save.totals.bestTime), kills: save.totals.bestKills }), 12, C.dim, [0, 0.5]);
    const reset = button(this, PANEL.x + PANEL.w - 120, y4, t('resetSave'), () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        reset.setLabel(t('resetConfirm'));
        reset.label.setColor('#ff8b96');
        this.time.delayedCall(3000, () => {
          this.resetArmed = false;
          reset.setLabel(t('resetSave'));
          reset.label.setColor('#eaf7ff');
        });
        return;
      }
      resetSave();
      this.go('general');
    }, { w: 170, h: 34, size: 13, accent: C.danger });
  }

  private drawAudio(): void {
    const s = getSave().settings;
    this.onOff(0, t('sound'), s.sound, (v) => {
      if (v) unlockAudio();
      patch((d) => (d.settings.sound = v));
      setAudioEnabled(v);
      if (v) sfx('ui');
    });
    this.onOff(1, t('music'), s.music, (v) => {
      patch((d) => (d.settings.music = v));
      setMusicEnabled(v);
    });
    const y = this.row(2, t('volume'));
    const levels = [0.2, 0.4, 0.6, 0.8, 1];
    this.segment(y, levels.map((v) => ({ id: String(v), label: `${Math.round(v * 100)}%` })), String(s.volume), (id) => {
      patch((d) => (d.settings.volume = Number(id)));
      setVolume(Number(id));
      sfx('pickup');
    });
    this.onOff(3, t('showFps'), s.showFps, (v) => patch((d) => (d.settings.showFps = v)));
  }

  // ---------------------------------------------------------------------------
  // difficulty
  // ---------------------------------------------------------------------------

  private drawDifficulty(): void {
    const s = getSave().settings;
    const preset = s.preset;
    const params = activeDifficulty();

    PRESET_ORDER.forEach((id, i) => {
      button(this, PANEL.x + 90 + i * 150, PANEL.y + 24, t(`diff.${id}` as StringKey), () => this.setPreset(id), {
        w: 140,
        h: 30,
        size: 13,
        active: id === preset,
        accent: id === 'nightmare' ? C.danger : C.cyan,
      });
    });
    txt(this, PANEL.x + 20, PANEL.y + 50, `${t(`diffDesc.${preset}` as StringKey)}   ·   ${t('rewardLabel', { mult: rewardMultiplier(params) })}`, 12, C.gold, [0, 0]);
    if (preset !== 'custom') txt(this, PANEL.x + PANEL.w - 20, PANEL.y + 50, t('customFromPreset'), 11, C.dim, [1, 0]);

    const perCol = Math.ceil(PARAM_SPECS.length / 2);
    const colW = (PANEL.w - 40) / 2;
    PARAM_SPECS.forEach((spec, i) => {
      const col = Math.floor(i / perCol);
      const r = i % perCol;
      const x = PANEL.x + 20 + col * colW;
      const y = PANEL.y + 86 + r * 32;
      this.paramRow(spec, x, y, colW - 20, params[spec.key] as number | boolean);
    });

    if (preset === 'custom') {
      button(this, PANEL.x + PANEL.w - 100, PANEL.y + PANEL.h - 22, t('resetDefaults'), () => {
        patch((d) => (d.settings.custom = { ...PRESETS.normal }));
        this.go('difficulty');
      }, { w: 160, h: 26, size: 11 });
    }
  }

  private paramRow(spec: ParamSpec, x: number, y: number, w: number, value: number | boolean): void {
    const normal = PRESETS.normal[spec.key];
    const changed = value !== normal;
    txt(this, x, y, t(`param.${spec.key}` as StringKey), 12, changed ? C.cyanSoft : C.text, [0, 0.5]);
    const shown = formatParam(spec, value, t('on'), t('off'), t('endless'));
    const right = x + w;
    txt(this, right - 52, y, shown, 13, '#eaf7ff', [0.5, 0.5]).setFontStyle('bold');
    const step = (dir: number) => {
      const cur = activeDifficulty();
      const v = cur[spec.key];
      const next = spec.format === 'bool' ? !v : clampParam(spec, (v as number) + dir * spec.step);
      patch((d) => {
        d.settings.custom = { ...cur, [spec.key]: next };
        d.settings.preset = 'custom';
      });
      this.go('difficulty');
    };
    button(this, right - 104, y, '−', () => step(-1), { w: 26, h: 24, size: 14 });
    button(this, right, y, '+', () => step(1), { w: 26, h: 24, size: 14 });
  }

  private setPreset(id: DifficultyPreset): void {
    patch((d) => {
      if (id === 'custom' && d.settings.preset !== 'custom') d.settings.custom = activeDifficulty();
      d.settings.preset = id;
    });
    this.go('difficulty');
  }
}
