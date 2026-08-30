// 鼠标输入：Pointer Lock + 原始位移 → yaw/pitch。
// 优先请求 unadjustedMovement 拿未经系统加速的原始计数，这是能和游戏里 1:1 对齐的前提；
// 浏览器不支持时自动退回普通模式，并把状态暴露出去供 UI 提示。
import { getSettings } from './settings.js';
import { degPerCount } from './sensitivity.js';

export const PITCH_LIMIT = 89;

export function createInput(element) {
  const handlers = { lockchange: new Set(), shoot: new Set(), release: new Set(), lockerror: new Set() };

  const state = {
    yaw: 0,
    pitch: 0,
    locked: false,
    firing: false,
    rawInput: false,      // 实际是否拿到了 unadjustedMovement
    rawSupported: null,   // null = 还没试过
  };

  function emit(name, payload) {
    for (const fn of handlers[name]) fn(payload);
  }

  function onMouseMove(e) {
    if (!state.locked) return;
    const s = getSettings().sens;
    const dpc = degPerCount(s);
    const dx = e.movementX || 0;
    const dy = e.movementY || 0;

    // three 的 yaw 正方向是「向左」，所以鼠标右移要减
    state.yaw -= dx * dpc;
    const vertical = dy * dpc * s.yawPitchRatio * (s.invertY ? 1 : -1);
    state.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, state.pitch + vertical));

    // yaw 无限累加会损失浮点精度，绕回 ±180
    if (state.yaw > 180) state.yaw -= 360;
    else if (state.yaw < -180) state.yaw += 360;
  }

  function onMouseDown(e) {
    if (!state.locked) return;
    if (e.button === 0) {
      state.firing = true;
      emit('shoot', e);
    }
  }

  function onMouseUp(e) {
    if (e.button === 0 && state.firing) {
      state.firing = false;
      emit('release', e);
    }
  }

  function onLockChange() {
    const locked = document.pointerLockElement === element;
    if (locked === state.locked) return;
    state.locked = locked;
    if (!locked) state.firing = false;
    emit('lockchange', locked);
  }

  function onLockError() {
    state.locked = false;
    emit('lockerror');
  }

  async function lock() {
    if (state.locked) return true;
    const wantRaw = getSettings().sens.rawInput;
    try {
      if (wantRaw) {
        // Chromium 下返回 Promise；不支持该参数的浏览器会直接忽略或抛错
        const p = element.requestPointerLock({ unadjustedMovement: true });
        if (p && typeof p.then === 'function') {
          await p;
          state.rawInput = true;
          state.rawSupported = true;
          return true;
        }
        state.rawInput = false;
        state.rawSupported = false;
        return true;
      }
      element.requestPointerLock();
      state.rawInput = false;
      return true;
    } catch {
      state.rawSupported = false;
      state.rawInput = false;
      try {
        const p = element.requestPointerLock();
        if (p && typeof p.then === 'function') await p;
        return true;
      } catch {
        return false;
      }
    }
  }

  function unlock() {
    if (document.pointerLockElement === element) document.exitPointerLock();
  }

  function reset() {
    state.yaw = 0;
    state.pitch = 0;
    state.firing = false;
  }

  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener('pointerlockerror', onLockError);
  element.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    state,
    lock,
    unlock,
    reset,
    on(name, fn) {
      handlers[name].add(fn);
      return () => handlers[name].delete(fn);
    },
    dispose() {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
    },
  };
}
