// 命中音效：WebAudio 现场合成，不引入任何音频文件。
import { getSettings } from './settings.js';

let ctx = null;

function ensureCtx() {
  if (!getSettings().audio.enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  // 浏览器要求首次用户手势后才能出声
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** 首次用户手势时调用，避免开局第一声被吞掉。 */
export function unlockAudio() {
  ensureCtx();
}

function blip({ freq, endFreq = freq, dur = 0.07, type = 'square', gain = 1, delay = 0 }) {
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const vol = getSettings().audio.volume * gain;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + dur);

  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.005);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** 命中：短促上扬的点击声。 */
export function playHit() {
  blip({ freq: 1180, endFreq: 760, dur: 0.055, type: 'square', gain: 0.5 });
  blip({ freq: 2400, endFreq: 1800, dur: 0.03, type: 'triangle', gain: 0.22 });
}

/** 失误：低沉闷响。 */
export function playMiss() {
  blip({ freq: 190, endFreq: 120, dur: 0.07, type: 'sawtooth', gain: 0.2 });
}

/** 倒计时滴答，最后一声升调。 */
export function playTick(isFinal) {
  blip({ freq: isFinal ? 900 : 560, dur: isFinal ? 0.14 : 0.06, type: 'sine', gain: 0.4 });
}

/** 一局结束。 */
export function playEnd() {
  blip({ freq: 660, dur: 0.1, type: 'sine', gain: 0.35 });
  blip({ freq: 880, dur: 0.12, type: 'sine', gain: 0.35, delay: 0.1 });
  blip({ freq: 1320, dur: 0.18, type: 'sine', gain: 0.3, delay: 0.22 });
}

/** 破纪录。 */
export function playRecord() {
  [784, 988, 1319].forEach((f, i) =>
    blip({ freq: f, dur: 0.16, type: 'triangle', gain: 0.3, delay: i * 0.09 }),
  );
}
