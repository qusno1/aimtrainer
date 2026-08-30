// 设置：默认值、localStorage 持久化、变更订阅。
// 所有模块都从这里读配置，改动通过 update() 走，订阅者自动收到通知。

const STORAGE_KEY = 'aimtrainer.v1.settings';

export const DEFAULTS = {
  sens: {
    game: 'cs2',
    inGame: 1.1,
    dpi: 800,
    cm360: 45,          // 仅 game === 'custom' 时生效
    yawPitchRatio: 1,   // 垂直灵敏度相对水平的倍率
    invertY: false,
    rawInput: true,     // 尝试 unadjustedMovement（绕过系统鼠标加速）
  },
  view: {
    fovH: 103,          // 水平 FOV（度），内部换算成 three 需要的垂直 FOV
    theme: 'slate',
    targetColor: '#ff4d6d',
    showFps: false,
  },
  crosshair: {
    style: 'cross-dot', // cross | dot | cross-dot | circle | circle-cross
    length: 9,
    thickness: 2,
    gap: 4,
    dotSize: 2,
    circleRadius: 14,
    color: '#5ee7ff',
    opacity: 1,
    outline: true,
    outlineColor: '#000000',
  },
  game: {
    duration: 0,        // 0 = 用模式默认时长
    targetScale: 1,
    showHud: true,
    hitmarker: true,
    decals: true,
  },
  audio: {
    enabled: true,
    volume: 0.35,
  },
};

const listeners = new Set();
let state = load();

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** 用存档覆盖默认值，只接受默认值里已存在的键，避免旧存档污染。 */
function merge(base, patch) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  if (!isPlainObject(patch)) return out;
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in out)) continue;
    out[k] = isPlainObject(out[k]) ? merge(out[k], v) : v;
  }
  return out;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULTS);
    return merge(structuredClone(DEFAULTS), JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULTS);
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* 隐私模式下 localStorage 可能不可写，忽略即可 */
  }
}

export function getSettings() {
  return state;
}

/** update('crosshair', { length: 12 }) —— 局部更新并通知订阅者。 */
export function update(section, patch) {
  if (!(section in state)) throw new Error(`unknown settings section: ${section}`);
  state = { ...state, [section]: merge(state[section], patch) };
  persist();
  emit(section);
}

export function resetSettings() {
  state = structuredClone(DEFAULTS);
  persist();
  emit('*');
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(section) {
  for (const fn of listeners) fn(state, section);
}
