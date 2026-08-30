// 入口：状态机（首页 / 倒计时 / 游戏中 / 暂停 / 结算）、主循环、快捷键。
import { createScene } from './scene.js';
import { createInput } from './input.js';
import { createTargetField } from './targets.js';
import { initCrosshair, resizeCrosshair } from './crosshair.js';
import { createHud } from './hud.js';
import { createHome } from './ui/home.js';
import { createResults } from './ui/results.js';
import { createSettingsPanel } from './ui/settings-panel.js';
import { effectiveDuration, getMode, MODES } from './modes/index.js';
import { createSession, saveRun, summarize } from './stats.js';
import { getSettings, onChange } from './settings.js';
import { describe } from './sensitivity.js';
import { playEnd, playHit, playMiss, playRecord, playTick, unlockAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const E2E = new URLSearchParams(location.search).has('e2e');

const el = {
  scene: $('scene'),
  crosshair: $('crosshair-layer'),
  hitmarker: $('hitmarker'),
  countdown: $('countdown'),
  lockHint: $('lock-hint'),
  pause: $('pause-overlay'),
  resume: $('btn-resume'),
  pauseRestart: $('btn-pause-restart'),
  pauseQuit: $('btn-pause-quit'),
  home: $('screen-home'),
  headerSens: $('header-sens'),
  fatal: $('fatal'),
  fatalMsg: $('fatal-msg'),
};

const hudEls = {
  hud: $('hud'),
  time: $('hud-time'),
  score: $('hud-score'),
  acc: $('hud-acc'),
  extra: $('hud-extra'),
  extraLabel: $('hud-extra-label'),
  fps: $('hud-fps'),
};

// --- 启动 ----------------------------------------------------------------
let ctx;
try {
  ctx = createScene(el.scene);
} catch (err) {
  el.fatal.hidden = false;
  el.fatalMsg.textContent = `浏览器 WebGL 初始化失败：${err?.message ?? err}。请更新浏览器或开启硬件加速。`;
  throw err;
}

initCrosshair(el.crosshair);
const input = createInput(el.scene);
const field = createTargetField(ctx);
const hud = createHud(hudEls);

const state = {
  phase: 'home',       // home | countdown | playing | paused | results
  mode: null,
  instance: null,
  session: null,
  duration: 0,
  countdownLeft: 0,
  countdownShown: -1,
  lastFrame: 0,
  rafId: 0,
};

const feedback = {
  hit() {
    if (getSettings().game.hitmarker) {
      el.hitmarker.classList.remove('flash');
      void el.hitmarker.offsetWidth; // 强制重排，让同一个动画能连续触发
      el.hitmarker.classList.add('flash');
    }
    playHit();
  },
  miss(roomHit) {
    field.addDecal(roomHit);
    playMiss();
  },
};

const runtime = { field, input, scene: ctx, feedback, session: null, mode: null };

// --- UI 组装 -------------------------------------------------------------
const home = createHome({ filter: $('mode-filter'), grid: $('mode-grid') }, { onStart: (id) => startMode(id) });

const settings = createSettingsPanel(
  {
    panel: $('settings-panel'),
    scrim: $('settings-scrim'),
    tabs: $('settings-tabs'),
    body: $('settings-body'),
    closeBtn: $('btn-close-settings'),
    resetBtn: $('btn-reset-settings'),
    savedHint: $('settings-saved-hint'),
  },
  {
    onClose: () => {
      home.render();
      if (state.phase === 'paused') el.pause.hidden = false;
    },
  },
);

const results = createResults(
  {
    screen: $('screen-results'),
    mode: $('results-mode'),
    score: $('results-score'),
    scoreLabel: $('results-score-label'),
    pb: $('results-pb'),
    metrics: $('results-metrics'),
    scatter: $('scatter'),
    scatterLegend: $('scatter-legend'),
    history: $('history-list'),
    again: $('btn-again'),
    home: $('btn-home'),
    settings: $('btn-results-settings'),
  },
  {
    onAgain: () => startMode(state.mode?.id ?? MODES[0].id),
    onHome: () => goHome(),
    onSettings: () => settings.show(),
  },
);

$('btn-open-settings').addEventListener('click', () => settings.show());
el.resume.addEventListener('click', () => resume());
el.pauseRestart.addEventListener('click', () => startMode(state.mode.id));
el.pauseQuit.addEventListener('click', () => goHome());
el.scene.addEventListener('click', () => {
  // 丢失指针锁后点画面重新锁上
  if ((state.phase === 'countdown' || state.phase === 'playing') && !input.state.locked) lockPointer();
});

function refreshHeaderSens() {
  const d = describe(getSettings().sens);
  el.headerSens.innerHTML = `<b>${d.cm360}</b> cm/360 · eDPI ${d.edpi}`;
}
onChange((_, section) => {
  refreshHeaderSens();
  if (section === 'view' || section === '*') {
    ctx.applySettings();
    hud.setFpsVisible(getSettings().view.showFps);
  }
  if (section === 'game' || section === '*') home.render();
});
refreshHeaderSens();
hud.setFpsVisible(getSettings().view.showFps);

// --- 状态切换 ------------------------------------------------------------
function setPlayingChrome(on) {
  document.body.classList.toggle('is-playing', on);
  el.crosshair.hidden = !on;
  // 隐藏期间发生过窗口缩放的话，覆盖层尺寸是旧的，显示时重新量一次
  if (on) resizeCrosshair();
  hudEls.hud.hidden = !(on && getSettings().game.showHud);
}

async function lockPointer() {
  if (E2E) return true; // 自动化测试里拿不到指针锁，直接放行
  const ok = await input.lock();
  el.lockHint.hidden = ok;
  return ok;
}

function startMode(id) {
  const mode = getMode(id);
  if (!mode) return;

  unlockAudio();
  results.hide();
  el.home.hidden = true;
  el.pause.hidden = true;
  settings.close();

  state.mode = mode;
  state.session = createSession(mode);
  runtime.session = state.session;
  runtime.mode = mode;
  state.duration = effectiveDuration(mode, getSettings().game);
  state.instance = mode.create(mode, runtime);

  input.reset();
  field.clear();
  ctx.applySettings();
  ctx.setView(0, 0);
  hud.show(mode, state.duration);
  setPlayingChrome(true);

  state.phase = 'countdown';
  state.countdownLeft = 3;
  state.countdownShown = -1;
  el.countdown.hidden = false;
  el.lockHint.hidden = true;

  lockPointer();
  startLoop();
}

function beginPlay() {
  el.countdown.hidden = true;
  state.phase = 'playing';
  state.instance.start();
  state.session.lastHitAt = 0;
}

function pause() {
  if (state.phase !== 'playing' && state.phase !== 'countdown') return;
  state.phase = 'paused';
  input.unlock();
  setPlayingChrome(false);
  el.countdown.hidden = true;
  if (!settings.isOpen) el.pause.hidden = false;
  el.resume.focus();
}

async function resume() {
  if (state.phase !== 'paused') return;
  el.pause.hidden = true;
  setPlayingChrome(true);
  state.phase = 'countdown';
  state.countdownLeft = 1.2;
  state.countdownShown = -1;
  el.countdown.hidden = false;
  await lockPointer();
  startLoop();
}

function goHome() {
  stopLoop();
  state.phase = 'home';
  state.instance?.stop?.();
  field.clear();
  input.unlock();
  setPlayingChrome(false);
  el.countdown.hidden = true;
  el.pause.hidden = true;
  el.lockHint.hidden = true;
  results.hide();
  el.home.hidden = false;
  home.render();
}

function finish() {
  stopLoop();
  state.phase = 'results';
  state.instance?.stop?.();
  field.clear();
  input.unlock();
  setPlayingChrome(false);
  el.countdown.hidden = true;
  el.lockHint.hidden = true;

  const summary = summarize(state.session, state.mode);
  const save = saveRun(summary, state.mode);
  results.show(summary, state.mode, save);
  if (save.isRecord) playRecord();
  else playEnd();
}

// --- 主循环 --------------------------------------------------------------
function startLoop() {
  if (state.rafId) return;
  state.lastFrame = performance.now();
  state.rafId = requestAnimationFrame(frame);
}

function stopLoop() {
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.rafId = 0;
}

function frame(now) {
  state.rafId = requestAnimationFrame(frame);
  stepFrame(now);
}

/** 一帧的实际内容。和 RAF 调度分开，方便自动化测试用固定时间步推进。 */
function stepFrame(now) {
  // 切标签页回来时 dt 会很大，夹一下避免靶瞬移
  const dt = Math.min(0.05, Math.max(0, (now - state.lastFrame) / 1000));
  state.lastFrame = now;

  ctx.setView(input.state.yaw, input.state.pitch);

  if (state.phase === 'countdown') {
    state.countdownLeft -= dt;
    const shown = Math.ceil(state.countdownLeft);
    if (shown !== state.countdownShown && shown > 0) {
      state.countdownShown = shown;
      el.countdown.replaceChildren(Object.assign(document.createElement('span'), { textContent: String(shown) }));
      playTick(shown === 1);
    }
    if (state.countdownLeft <= 0) beginPlay();
  } else if (state.phase === 'playing') {
    state.session.elapsed += dt;
    state.instance.update(dt, now);
    const timeLeft = state.duration ? state.duration - state.session.elapsed : Infinity;
    hud.update(now, {
      mode: state.mode,
      session: state.session,
      instance: state.instance,
      timeLeft,
    });
    if (timeLeft <= 0 || state.instance.isFinished?.()) {
      field.update(dt);
      ctx.render();
      finish();
      return;
    }
  }

  field.update(dt);
  ctx.render();
}

// --- 输入事件 ------------------------------------------------------------
input.on('shoot', () => {
  if (state.phase !== 'playing') return;
  // 开火发生在鼠标事件里，先把相机同步到最新的 yaw/pitch，命中判定才不会慢半帧
  ctx.setView(input.state.yaw, input.state.pitch);
  state.instance.shoot();
});
input.on('release', () => {
  if (state.phase === 'playing') state.instance.release?.();
});
input.on('lockchange', (locked) => {
  if (locked) {
    el.lockHint.hidden = true;
    return;
  }
  // 玩家按了 Esc（浏览器会直接吞掉这个按键），当作暂停
  if (state.phase === 'playing' || state.phase === 'countdown') pause();
});
input.on('lockerror', () => {
  el.lockHint.hidden = false;
});

window.addEventListener('keydown', (e) => {
  if (settings.isOpen) return;
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
  if (typing) return;

  if (e.code === 'KeyR') {
    if (state.mode && state.phase !== 'home') {
      e.preventDefault();
      startMode(state.mode.id);
    }
    return;
  }
  if (e.code === 'Escape') {
    if (state.phase === 'playing' || state.phase === 'countdown') pause();
    else if (state.phase === 'results' || state.phase === 'paused') goHome();
    return;
  }
  if (e.code === 'Space') {
    if (state.phase === 'home') {
      e.preventDefault();
      startMode(state.mode?.id ?? MODES[0].id);
    } else if (state.phase === 'paused') {
      e.preventDefault();
      resume();
    } else if (state.phase === 'results') {
      e.preventDefault();
      startMode(state.mode.id);
    }
  }
});

// 切走标签页自动暂停，避免计时继续跑
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !E2E) pause();
});

home.render();

// --- 自动化测试钩子 ------------------------------------------------------
// 指针锁下的合成鼠标事件不可靠，所以只在 ?e2e=1 时挂一个程序化控制入口，
// 用来验证命中判定与计分。正常访问时这段完全不生效。
if (E2E) {
  window.__aim = {
    get phase() {
      return state.phase;
    },
    modes: () => MODES.map((m) => m.id),
    start: (id) => startMode(id),
    home: () => goHome(),
    finishNow: () => finish(),
    skipCountdown: () => {
      if (state.phase === 'countdown') {
        state.countdownLeft = 0;
        beginPlay();
      }
    },
    /** 让视角看向指定角度（水平正为右、垂直正为上），并立即刷新相机矩阵。 */
    aimAt: (h, v) => {
      input.state.yaw = -h;
      input.state.pitch = v;
      ctx.setView(input.state.yaw, input.state.pitch);
      ctx.camera.updateMatrixWorld(true);
    },
    aimAtTarget: (i = 0) => {
      const t = field.active[i];
      if (!t) return false;
      window.__aim.aimAt(t.h, t.v);
      return true;
    },
    targets: () => field.active.map((t) => ({ h: t.h, v: t.v, radiusDeg: t.radiusDeg })),
    shoot: () => state.instance?.shoot(),
    hold: (on) => {
      input.state.firing = Boolean(on);
    },
    /** 按固定时间步推进一帧（含 HUD 与渲染），用于无法依赖 rAF 的自动化环境。 */
    step: (dtMs = 1000 / 60) => {
      stepFrame(state.lastFrame + dtMs);
    },
    session: () => {
      const s = state.session;
      if (!s) return null;
      return {
        hits: s.hits,
        shots: s.shots,
        elapsed: s.elapsed,
        onTarget: s.onTarget,
        tracked: s.tracked,
        reactions: s.reactions.length,
        earlyClicks: s.earlyClicks,
        flicks: s.flickTimes.length,
        offsets: s.hitOffsets.length,
      };
    },
    /** 读回刚渲染的这一帧，用来确认 3D 画面真的画出了东西。 */
    sample: () => {
      ctx.render();
      const gl = ctx.renderer.getContext();
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      const buf = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      let nonBlack = 0;
      let targetish = 0;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      const total = w * h;
      for (let i = 0; i < buf.length; i += 4) {
        const r = buf[i];
        const g = buf[i + 1];
        const b = buf[i + 2];
        sr += r; sg += g; sb += b;
        if (r + g + b > 24) nonBlack++;
        // 靶体是偏红的高饱和色，墙面是低饱和冷色
        if (r > 110 && r > g * 1.8 && r > b * 1.5) targetish++;
      }
      return {
        size: [w, h],
        nonBlackRatio: +(nonBlack / total).toFixed(4),
        targetPixelRatio: +(targetish / total).toFixed(5),
        meanColor: [Math.round(sr / total), Math.round(sg / total), Math.round(sb / total)],
      };
    },
  };
  window.__aimReady = true;
}
