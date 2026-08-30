// 灵敏度换算：所有游戏预设统一折算到「度/计数」(degrees per mouse count)。
// 这是唯一的内部量，视角旋转、cm/360、eDPI 全部由它派生。

/**
 * 各游戏「灵敏度 1.0 时每个鼠标计数转过多少度」。
 * Source 系是引擎常量 m_yaw = 0.022；其余按社区公认的等效换算倒推：
 * Valorant 0.314 ≈ CS 1.0，Overwatch 3.333 ≈ CS 1.0。
 */
export const GAMES = {
  cs2:      { label: 'CS2 / CS:GO', degPerCountAt1: 0.022,  step: 0.01, max: 10, note: 'Source 引擎 m_yaw = 0.022' },
  valorant: { label: 'Valorant',    degPerCountAt1: 0.07,   step: 0.001, max: 3, note: '0.314 ≈ CS2 1.0' },
  apex:     { label: 'Apex 英雄',   degPerCountAt1: 0.022,  step: 0.01, max: 10, note: '与 Source 同系' },
  ow2:      { label: '守望先锋 2',  degPerCountAt1: 0.0066, step: 0.01, max: 30, note: '3.33 ≈ CS2 1.0' },
  custom:   { label: '自定义 cm/360', degPerCountAt1: null, step: 0.1,  max: 200, note: '直接指定 360° 所需鼠标位移' },
};

export const CM_PER_INCH = 2.54;

/** 当前设置下每个鼠标计数对应的水平转角（度）。 */
export function degPerCount(sens) {
  const game = GAMES[sens.game] ?? GAMES.cs2;
  if (game.degPerCountAt1 === null) {
    // 自定义模式：由 cm/360 与 DPI 反解
    const counts360 = (sens.cm360 / CM_PER_INCH) * sens.dpi;
    return counts360 > 0 ? 360 / counts360 : 0.022;
  }
  return game.degPerCountAt1 * sens.inGame;
}

/** 转 360° 需要的鼠标物理位移（厘米）。 */
export function cm360(sens) {
  const dpc = degPerCount(sens);
  if (dpc <= 0 || sens.dpi <= 0) return 0;
  return ((360 / dpc) / sens.dpi) * CM_PER_INCH;
}

/** 有效 DPI；自定义 cm/360 模式下没有「游戏内灵敏度」这个概念。 */
export function edpi(sens) {
  if (GAMES[sens.game]?.degPerCountAt1 === null) return null;
  return sens.dpi * sens.inGame;
}

/** 由目标 cm/360 反解出某游戏应填的灵敏度值，用于换算器。 */
export function sensForCm360(gameKey, dpi, targetCm360) {
  const game = GAMES[gameKey];
  if (!game || game.degPerCountAt1 === null || targetCm360 <= 0 || dpi <= 0) return null;
  const counts360 = (targetCm360 / CM_PER_INCH) * dpi;
  const dpc = 360 / counts360;
  return dpc / game.degPerCountAt1;
}

/** 面板上的一行摘要文本。 */
export function describe(sens) {
  const e = edpi(sens);
  return {
    cm360: cm360(sens).toFixed(1),
    edpi: e === null ? '—' : Math.round(e).toString(),
    degPerCount: degPerCount(sens).toFixed(4),
  };
}

/**
 * 切换游戏预设时保持手感不变：把当前 cm/360 折算成新游戏该填的灵敏度。
 * 换游戏的人想要的是「同一个手感」，而不是同一个数字。
 */
export function switchGame(sens, nextGame) {
  const current = cm360(sens);
  if (!GAMES[nextGame] || current <= 0) return { game: nextGame };
  if (GAMES[nextGame].degPerCountAt1 === null) {
    return { game: nextGame, cm360: Math.round(current * 10) / 10 };
  }
  const v = sensForCm360(nextGame, sens.dpi, current);
  if (v === null) return { game: nextGame };
  const step = GAMES[nextGame].step;
  const decimals = step >= 0.01 ? 2 : 3;
  return { game: nextGame, inGame: Number(v.toFixed(decimals)) };
}
