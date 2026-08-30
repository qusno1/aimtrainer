// 模式注册表：每个模式的元数据 + 参数 + 工厂函数。
// 所有生成范围与靶径都用「度」，所以难度与分辨率、FOV 无关，成绩可跨设备比较。
import { createClickMode } from './click.js';
import { createFlickMode } from './flick.js';
import { createReflexMode } from './reflex.js';
import { createTrackMode } from './track.js';

export const CATEGORIES = [
  { id: 'all', label: '全部' },
  { id: 'click', label: '点击' },
  { id: 'track', label: '跟枪' },
  { id: 'precision', label: '瞬狙 / 微调' },
  { id: 'reaction', label: '反应' },
];

export const MODES = [
  {
    id: 'w4t',
    name: '四目标',
    en: '1 Wall 4 Targets',
    category: 'click',
    family: 'click',
    tag: '经典',
    desc: '墙面同时挂 4 个靶，打掉一个立刻在别处重生。练基础定位与转移，CS/无畏契约玩家的日常必修。',
    duration: 60,
    scoreDir: 'high',
    hudExtra: 'kps',
    params: { layout: 'random', count: 4, radiusDeg: 1.5, spanH: 18, spanV: 10 },
    create: createClickMode,
  },
  {
    id: 'gridshot',
    name: '网格速射',
    en: 'Gridshot',
    category: 'click',
    family: 'click',
    tag: '热门',
    desc: '3×3 网格上始终有 3 个靶，点掉后跳到随机空格。点位固定，练的是纯粹的转移速度与节奏。',
    duration: 60,
    scoreDir: 'high',
    hudExtra: 'kps',
    params: { layout: 'grid', grid: { cols: 3, rows: 3 }, count: 3, radiusDeg: 1.7, spanH: 14, spanV: 9 },
    create: createClickMode,
  },
  {
    id: 'sixshot',
    name: '六边形',
    en: 'Sixshot',
    category: 'click',
    family: 'click',
    tag: '经典',
    desc: '六个点位构成一圈，同时亮 2 个。大幅度环形转移，练手腕与手臂的联动。',
    duration: 60,
    scoreDir: 'high',
    hudExtra: 'kps',
    params: { layout: 'hex', count: 2, radiusDeg: 1.7, spanH: 10, spanV: 8 },
    create: createClickMode,
  },
  {
    id: 'tilefrenzy',
    name: '连点',
    en: 'Tile Frenzy',
    category: 'click',
    family: 'click',
    tag: '爆发',
    desc: '一片小靶同时铺开，打掉即刻补位。30 秒压榨每秒击杀数，练爆发手速与视野扫描。',
    duration: 30,
    scoreDir: 'high',
    hudExtra: 'kps',
    params: { layout: 'grid', grid: { cols: 6, rows: 3 }, count: 6, radiusDeg: 1.3, spanH: 17, spanV: 8 },
    create: createClickMode,
  },
  {
    id: 'microshot',
    name: '微调',
    en: 'Microshot',
    category: 'precision',
    family: 'click',
    tag: '精度',
    desc: '极小的靶挤在屏幕中央一小片区域，练最后那几像素的微调能力，对狙击手最有用。',
    duration: 60,
    scoreDir: 'high',
    hudExtra: 'kps',
    params: { layout: 'random', count: 2, radiusDeg: 0.5, spanH: 5, spanV: 3.5 },
    create: createClickMode,
  },
  {
    id: 'flick',
    name: '瞬狙',
    en: 'Flick',
    category: 'precision',
    family: 'flick',
    tag: '甩枪',
    desc: '每次只有一个靶，且一定生成在离准星 18° 以外，逼你一次性甩到位。记录每发的甩枪耗时。',
    duration: 60,
    scoreDir: 'low',
    hudExtra: 'flick',
    params: { radiusDeg: 1.3, spanH: 22, spanV: 12, minFlickDeg: 18 },
    create: createFlickMode,
  },
  {
    id: 'strafetrack',
    name: '直线跟枪',
    en: 'Strafe Track',
    category: 'track',
    family: 'track',
    tag: '跟枪',
    desc: '靶左右平移并随机变向，按住左键把准星压在它身上。模拟敌人拉枪身的左右横跳。',
    duration: 60,
    scoreDir: 'high',
    hudExtra: 'ontarget',
    params: { style: 'strafe', radiusDeg: 1.9, spanH: 17, spanV: 0, baseV: 0, speed: 15, flipMin: 0.5, flipMax: 1.5 },
    create: createTrackMode,
  },
  {
    id: 'smoothtrack',
    name: '平滑跟枪',
    en: 'Smooth Track',
    category: 'track',
    family: 'track',
    tag: '跟枪',
    desc: '靶在整片区域内做平滑随机游走，没有可预测的变向点。练连续跟枪的稳定性。',
    duration: 60,
    scoreDir: 'high',
    hudExtra: 'ontarget',
    // 平滑跟枪的 speed 是速度的标准差（度/秒），不是恒定速度
    params: { style: 'smooth', radiusDeg: 1.9, spanH: 15, spanV: 8, speed: 14 },
    create: createTrackMode,
  },
  {
    id: 'reflex',
    name: '反应速射',
    en: 'Reflex',
    category: 'reaction',
    family: 'reflex',
    tag: '反应',
    desc: '随机延迟后突然出靶，测纯反应时间。共 20 次，靶没出就点算抢跳。',
    duration: 0,
    reps: 20,
    scoreDir: 'low',
    hudExtra: 'progress',
    params: { radiusDeg: 2.2, spanH: 11, spanV: 6, delayMin: 0.4, delayMax: 2, reps: 20 },
    create: createReflexMode,
  },
];

export function getMode(id) {
  return MODES.find((m) => m.id === id) ?? null;
}

/** 实际生效的局时长：设置里的自定义时长优先，计次模式忽略时长。 */
export function effectiveDuration(mode, gameSettings) {
  if (!mode.duration) return 0;
  return gameSettings.duration > 0 ? gameSettings.duration : mode.duration;
}
