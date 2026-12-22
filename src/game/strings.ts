/**
 * Player-facing copy. English is the default; Chinese is selected automatically
 * for `zh-*` browsers or explicitly with `?lang=zh`.
 *
 * Every user-visible string in the game must live here — scenes never hardcode
 * copy.
 */

import { EN_EXTRA, ZH_EXTRA } from './strings_extra';

const EN_BASE = {
  title: 'CHIBI SURVIVORS',
  subtitle: 'AZUR LANE · CHIBI SURVIVORS',
  rosterLabel: 'Choose your ship',
  rosterHint: 'Click a ship to sortie · WASD / Arrows to move · auto-fire',
  settings: 'Settings',
  settingsTitle: 'SETTINGS',
  language: 'Language',
  localeAuto: 'Auto',
  shake: 'Screen shake',
  sound: 'Sound effects',
  on: 'On',
  off: 'Off',
  progress: 'Progress',
  progressValue: '{runs} sorties · best {best} · {kills} kills',
  resetSave: 'Reset save',
  resetConfirm: 'Click again to confirm',
  resetDone: 'Save cleared',
  start: 'Start',
  continueRun: 'Continue  {time}  ·  Lv.{level}',
  bestForShip: 'Best {time} · {kills} kills',
  newRecord: 'NEW RECORD',
  assetMissingTitle: 'Sprites not found',
  assetMissingBody:
    'Run `npm run fetch:chibi` once to download the chibi sprites from the community wiki, then reload.',

  hudStats: 'Lv.{level}   DMG {dmg}   RATE {rate}/s',
  hudKills: 'Kills {kills}',
  hudHull: '{hull} · {weapon}',
  hullDD: 'Destroyer',
  hullCL: 'Cruiser',
  hullBB: 'Battleship',
  hullCV: 'Carrier',
  wpnTorpedo: 'Torpedoes',
  wpnRapid: 'AP Autocannon',
  wpnSalvo: 'Heavy Artillery',
  wpnPlanes: 'Air Wing',
  modSwift: 'Swift',
  modShielded: 'Shielded',
  modSplitting: 'Splitting',
  modExplosive: 'Explosive',
  swarmWarning: 'SIREN SWARM INCOMING',
  eliteWarning: 'ELITE DETECTED: {name}',
  bossWarning: 'FLAGSHIP ENGAGEMENT',
  enrageWarning: 'FLAGSHIP ENRAGED!',
  stormWarning: 'STORM SEA: LIGHTNING & HIGH SWELLS',
  techBtn: 'Fleet Tech',
  techTitle: 'FLEET TECH INSTITUTE',
  techPoints: 'Tech Points: {pts}',
  techHull: 'Reinforced Bulkheads',
  techHullDesc: 'Max HP +8% per level',
  techEngine: 'Engine Overclock',
  techEngineDesc: 'Move Speed +4% per level',
  techPowder: 'Nitrate Powder',
  techPowderDesc: 'All Damage +6% per level',
  techMag: 'Magnetic Sweeper',
  techMagDesc: 'Pickup Range +15% per level',
  techReroll: 'Combat Tactics',
  techRerollDesc: '+1 Upgrade Reroll per sortie',
  techReset: 'Reset Tech',
  techUpgrade: 'Upgrade ({cost})',
  techMaxed: 'MAXED',
  lockedShip: 'LOCKED',
  unlockBelfast: 'Survive 3:00 in one run',
  unlockBismarck: 'Achieve 60 kills in one run',
  unlockEnterprise: 'Achieve 200 total kills',
  unlockTakao: 'Complete 2 sorties',
  unlockTaihou: 'Survive 4:00 in one run',
  unlockShinano: 'Achieve 350 total kills',
  rerollBtn: 'Reroll ({left})',
  ultimateReady: 'ULTIMATE READY (Space)',
  ultimateActivated: 'ULTIMATE ACTIVATED!',
  stageSolomon: 'Solomon Waters',
  stageSolomonDesc: 'Open ocean waters with storm progression',
  stageMirror: 'Siren Mirror Sea',
  stageMirrorDesc: 'Digital grid with pulsing EMP hazard pylons',
  stageArctic: 'Arctic Convoy',
  stageArcticDesc: 'Glacial sea with solid icebergs and snow',
  selectStage: 'Operation: {name}',
  hudPause: 'Pause',
  hudSave: 'Save',
  savedToast: 'PROGRESS SAVED',
  pausedTitle: 'PAUSED',
  pausedSubtitle: 'Sortie in progress · select an action',
  resume: 'Resume  (Esc)',
  saveProgress: 'Save progress',
  saveAndExit: 'Save & Exit',
  level: 'LEVEL {level}',
  bossDown: 'FLAGSHIP DOWN',

  chooseUpgrade: 'Choose one upgrade',
  taken: 'Picked {taken} / {max}',
  pickHint: 'Click a card or press 1 2 3',
  picked: 'Picked {taken}',
  defeat: 'SORTIE FAILED',
  runStats: 'Survived {time}    Kills {kills}    Lv.{level}',
  retry: 'Sortie again  (R)',
  backToRoster: 'Back to roster',

  'upg.dmg.name': 'Firepower',
  'upg.dmg.desc': 'Damage +25%',
  'upg.rate.name': 'Rapid Reload',
  'upg.rate.desc': 'Fire rate +18%',
  'upg.shots.name': 'Barrage',
  'upg.shots.desc': '+1 projectile per volley',
  'upg.speed.name': 'Maneuvers',
  'upg.speed.desc': 'Move speed +12%',
  'upg.hp.name': 'Armor Plate',
  'upg.hp.desc': 'Max HP +30, heal 30',
  'upg.magnet.name': 'Magnet Coil',
  'upg.magnet.desc': 'Pickup radius +60%',
  'upg.pierce.name': 'AP Rounds',
  'upg.pierce.desc': 'Projectiles pierce +1 enemy',
  'upg.crit.name': 'Fire Control',
  'upg.crit.desc': 'Crit chance +10% (double damage)',
  'upg.regen.name': 'Damage Control',
  'upg.regen.desc': 'Regenerate 0.8 HP per second',
  'upg.evasion.name': 'Emergency Evasion',
  'upg.evasion.desc': '15% chance to completely dodge any hit',
  'upg.clover.name': 'Lucky Clover',
  'upg.clover.desc': 'XP gems yield +35% experience',
  'upg.shield.name': 'Aegis Barrier',
  'upg.shield.desc': 'Absorbs 1 free hit every 25 seconds',

  // Weapon-specific cards
  'upg.oxytorp.name': 'Oxygen Torpedo',
  'upg.oxytorp.desc': '[DD] Torpedoes travel faster with +40% damage',
  'upg.highangle.name': 'High-Angle Mount',
  'upg.highangle.desc': '[CL] AP shells pierce +2 enemies and fire +20% faster',
  'upg.heavyshell.name': 'Super-Heavy Shells',
  'upg.heavyshell.desc': '[BB] Splash radius +50%, blast damage +35%',
  'upg.airwing.name': 'Air Superiority',
  'upg.airwing.desc': '[CV] +2 carrier aircraft and faster homing speed',

  // Evolutions
  'upg.evo_torp.name': '★ Rainbow Oxygen Torpedo',
  'upg.evo_torp.desc': '[EVO] Fires 5 super-cavitating rainbow torpedoes',
  'upg.evo_rapid.name': '★ Triple 152mm Laser Array',
  'upg.evo_rapid.desc': '[EVO] Continuous high-frequency beam barrage',
  'upg.evo_salvo.name': '★ 460mm Cataclysm Battery',
  'upg.evo_salvo.desc': '[EVO] Colossal apocalyptic artillery blast',
  'upg.evo_planes.name': '★ Hellcat Strike Wing',
  'upg.evo_planes.desc': '[EVO] Synchronized dive bomber squadron',

  'upg.repair.name': 'Emergency Repair',
  'upg.repair.desc': 'Restore 40% of max HP',
  'upg.overload.name': 'Overload',
  'upg.overload.desc': 'Damage +10% (no cap)',
  'upg.overdrive.name': 'Overdrive',
  'upg.overdrive.desc': 'Move speed +6% (no cap)',
} as const;

const EN = { ...EN_BASE, ...EN_EXTRA };

export type StringKey = keyof typeof EN;

const ZH_BASE: Record<keyof typeof EN_BASE, string> = {
  title: '舰 娘 幸 存 者',
  subtitle: 'AZUR LANE · CHIBI SURVIVORS',
  rosterLabel: '选择你的舰娘',
  rosterHint: '点击舰娘出击 · WASD / 方向键 移动 · 自动开火',
  settings: '设置',
  settingsTitle: '设 置',
  language: '语言',
  localeAuto: '跟随系统',
  shake: '屏幕震动',
  sound: '音效',
  on: '开',
  off: '关',
  progress: '出击记录',
  progressValue: '出击 {runs} 次 · 最佳 {best} · 击破 {kills}',
  resetSave: '清除存档',
  resetConfirm: '再点一次确认',
  resetDone: '存档已清除',
  start: '出击',
  continueRun: '继续作战  {time}  ·  Lv.{level}',
  bestForShip: '最佳 {time} · 击破 {kills}',
  newRecord: '新纪录',
  assetMissingTitle: '未找到小人素材',
  assetMissingBody: '先运行一次 `npm run fetch:chibi` 从社区 Wiki 下载小人图，然后刷新页面。',

  hudStats: 'Lv.{level}   伤害 {dmg}   射速 {rate}/s',
  hudKills: '击破 {kills}',
  hudHull: '{hull} · {weapon}',
  hullDD: '驱逐舰',
  hullCL: '巡洋舰',
  hullBB: '战列舰',
  hullCV: '航空母舰',
  wpnTorpedo: '鱼雷齐射',
  wpnRapid: '速射穿甲炮',
  wpnSalvo: '重型主炮',
  wpnPlanes: '舰载机群',
  modSwift: '极速',
  modShielded: '护盾',
  modSplitting: '分裂',
  modExplosive: '自爆',
  swarmWarning: '塞壬蜂群突袭！',
  eliteWarning: '检测到精英目标：{name}',
  bossWarning: '塞壬旗舰出击！',
  enrageWarning: '旗舰狂暴进入二阶段！',
  stormWarning: '海域异变：暴风雨与雷暴降临！',
  techBtn: '海军科研所',
  techTitle: '海 军 科 研 所',
  techPoints: '科研点数：{pts}',
  techHull: '装甲加固',
  techHullDesc: '全舰基础最大生命 +8%',
  techEngine: '主机超频',
  techEngineDesc: '全舰基础移动速度 +4%',
  techPowder: '烈性装药',
  techPowderDesc: '全舰所有攻击伤害 +6%',
  techMag: '强效磁引',
  techMagDesc: '经验水晶拾取范围 +15%',
  techReroll: '战术重整',
  techRerollDesc: '每局获得 1 次刷新升级卡片机会',
  techReset: '重置加点',
  techUpgrade: '研发 ({cost})',
  techMaxed: '已升满',
  lockedShip: '未解锁',
  unlockBelfast: '单局存活超过 3 分钟',
  unlockBismarck: '单局击破超过 60 只敌舰',
  unlockEnterprise: '生涯累计击破 200 只',
  unlockTakao: '累计出击 2 次',
  unlockTaihou: '单局存活超过 4 分钟',
  unlockShinano: '生涯累计击破 350 只',
  rerollBtn: '刷新卡片 ({left})',
  ultimateReady: '必杀技就绪 (空格键)',
  ultimateActivated: '必杀技发动！',
  stageSolomon: '所罗门外海',
  stageSolomonDesc: '开阔海域，存活 90 秒后遭遇暴风雨',
  stageMirror: '塞壬镜面海域',
  stageMirrorDesc: '数字矩阵，周期性释放全场 EMP 冲击',
  stageArctic: '极地破冰线',
  stageArcticDesc: '寒带海域，布满阻挡弹道的坚硬浮冰',
  selectStage: '作战海域：{name}',
  hudPause: '暂停',
  hudSave: '存档',
  savedToast: '进度已保存',
  pausedTitle: '游戏暂停',
  pausedSubtitle: '作战进行中 · 请选择操作',
  resume: '继续战斗  (Esc)',
  saveProgress: '保存进度',
  saveAndExit: '保存并退出',
  level: 'LEVEL {level}',
  bossDown: '旗舰击破',

  chooseUpgrade: '选择一项强化',
  taken: '已选 {taken} / {max}',
  pickHint: '点击卡片 / 按 1 2 3 继续战斗',
  picked: '已选 {taken}',
  defeat: '作战失败',
  runStats: '存活 {time}    击破 {kills}    等级 {level}',
  retry: '再来一局  (R)',
  backToRoster: '返回选择舰娘',

  'upg.dmg.name': '火力强化',
  'upg.dmg.desc': '伤害 +25%',
  'upg.rate.name': '速射装置',
  'upg.rate.desc': '射速 +18%',
  'upg.shots.name': '弹幕扩散',
  'upg.shots.desc': '每轮多发射 1 枚弹药',
  'upg.speed.name': '机动推进',
  'upg.speed.desc': '移动速度 +12%',
  'upg.hp.name': '装甲强化',
  'upg.hp.desc': '最大生命 +30，并回复 30',
  'upg.magnet.name': '磁力收束',
  'upg.magnet.desc': '拾取范围 +60%',
  'upg.pierce.name': '穿甲弹头',
  'upg.pierce.desc': '弹药可多穿透 1 个敌人',
  'upg.crit.name': '精准校射',
  'upg.crit.desc': '暴击率 +10%（暴击双倍伤害）',
  'upg.regen.name': '应急维修',
  'upg.regen.desc': '每秒回复 0.8 生命',
  'upg.evasion.name': '紧急回避',
  'upg.evasion.desc': '15% 概率完全闪避任何攻击伤害',
  'upg.clover.name': '幸运四叶草',
  'upg.clover.desc': '拾取的经验水晶收益提升 35%',
  'upg.shield.name': '宙斯盾力场',
  'upg.shield.desc': '每隔 25 秒自动生成一层抵御伤害的护盾',

  // 舰种专属卡牌
  'upg.oxytorp.name': '九三式纯氧鱼雷',
  'upg.oxytorp.desc': '【驱逐专属】鱼雷航速大幅提升，伤害 +40%',
  'upg.highangle.name': '高平两用高角炮',
  'upg.highangle.desc': '【巡洋专属】穿甲弹多穿透 2 个敌人，射速 +20%',
  'upg.heavyshell.name': '超重穿甲弹头',
  'upg.heavyshell.desc': '【战列专属】主炮爆炸范围 +50%，溅射伤害 +35%',
  'upg.airwing.name': '制空霸权',
  'upg.airwing.desc': '【航母专属】每次多起飞 2 架舰载机，盘旋追踪更快',

  // 终极武器进化
  'upg.evo_torp.name': '★ 彩色五联装纯氧鱼雷',
  'upg.evo_torp.desc': '【超限进化】一次射出 5 枚毁灭性彩虹鱼雷海',
  'upg.evo_rapid.name': '★ 三联装152mm高频聚能阵列',
  'upg.evo_rapid.desc': '【超限进化】发射几乎无间断的高能贯通射线弹幕',
  'upg.evo_salvo.name': '★ 试作型460mm天崩巨炮',
  'upg.evo_salvo.desc': '【超限进化】降下毁天灭地的末日级超大范围炮击',
  'upg.evo_planes.name': '★ 地狱猫&无畏号联合轰炸机队',
  'upg.evo_planes.desc': '【超限进化】4 架重型战机协同编队，执行毁灭俯冲打击',

  'upg.repair.name': '紧急修理',
  'upg.repair.desc': '回复 40% 最大生命',
  'upg.overload.name': '超载火力',
  'upg.overload.desc': '伤害 +10%（无上限）',
  'upg.overdrive.name': '超载推进',
  'upg.overdrive.desc': '移动速度 +6%（无上限）',
};

const ZH: Record<StringKey, string> = { ...ZH_BASE, ...ZH_EXTRA };

export type Locale = 'en' | 'zh';
export type LocalePref = 'auto' | 'en' | 'zh';

const DICT: Record<Locale, Record<StringKey, string>> = { en: EN as Record<StringKey, string>, zh: ZH };

export function resolveLocale(pref: LocalePref): Locale {
  if (pref === 'en' || pref === 'zh') return pref;
  const forced = new URLSearchParams(window.location.search).get('lang');
  if (forced === 'zh' || forced === 'en') return forced;
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

let current: Locale = resolveLocale('auto');

export function initLocale(pref: LocalePref): void {
  current = resolveLocale(pref);
}

export function getLocale(): Locale {
  return current;
}

/** Lookup for dynamically composed keys; falls back to the key itself. */
export function tk(key: string, vars?: Record<string, string | number>): string {
  return key in EN ? t(key as StringKey, vars) : key;
}

export function t(key: StringKey, vars?: Record<string, string | number>): string {
  const template = DICT[current][key] ?? EN[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match
  );
}
