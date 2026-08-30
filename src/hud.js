// 游戏内 HUD。文本每 100ms 刷一次就够了，避免每帧写 DOM 造成的重排开销。
const EXTRA_LABEL = { kps: 'KPS', flick: '甩枪', ontarget: '压枪', progress: '进度' };

export function createHud(els) {
  let lastText = 0;
  let frames = 0;
  let fpsAt = 0;

  function extraValue(mode, session, instance) {
    switch (mode.hudExtra) {
      case 'kps':
        return session.elapsed > 0 ? (session.hits / session.elapsed).toFixed(2) : '0.00';
      case 'flick': {
        const f = session.flickTimes;
        if (!f.length) return '—';
        return `${Math.round(f.reduce((s, x) => s + x, 0) / f.length)}ms`;
      }
      case 'ontarget':
        return session.tracked > 0 ? `${((session.onTarget / session.tracked) * 100).toFixed(0)}%` : '—';
      case 'progress':
        return instance.progress ? instance.progress() : '—';
      default:
        return '—';
    }
  }

  return {
    show(mode, duration) {
      els.hud.hidden = false;
      els.extraLabel.textContent = EXTRA_LABEL[mode.hudExtra] ?? '—';
      els.time.textContent = duration ? duration.toFixed(1) : '0.0';
      els.time.classList.remove('warn');
      els.score.textContent = '0';
      els.acc.textContent = '—';
      els.extra.textContent = '—';
      lastText = 0;
    },

    hide() {
      els.hud.hidden = true;
    },

    setFpsVisible(on) {
      els.fps.hidden = !on;
    },

    /** now 用 performance.now()，dt 秒。 */
    update(now, { mode, session, instance, timeLeft }) {
      frames++;
      if (now - fpsAt >= 500) {
        if (!els.fps.hidden) els.fps.textContent = `${Math.round((frames * 1000) / (now - fpsAt))} FPS`;
        frames = 0;
        fpsAt = now;
      }
      if (now - lastText < 100) return;
      lastText = now;

      if (mode.duration) {
        els.time.textContent = Math.max(0, timeLeft).toFixed(1);
        els.time.classList.toggle('warn', timeLeft <= 5);
      } else {
        els.time.textContent = session.elapsed.toFixed(1);
      }

      // 跟枪类的“分数”是压枪时长，点击类是命中数
      els.score.textContent =
        session.family === 'track' ? `${session.onTarget.toFixed(1)}s` : String(session.hits);
      els.acc.textContent =
        session.family === 'track'
          ? '—'
          : session.shots
            ? `${((session.hits / session.shots) * 100).toFixed(0)}%`
            : '—';
      els.extra.textContent = extraValue(mode, session, instance);
    },
  };
}
