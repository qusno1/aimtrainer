// 结算页：主指标、次要指标、命中落点散点图、历史成绩。
import { getRuns } from '../stats.js';
import { getSettings } from '../settings.js';

function fmtDate(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function fmtScore(mode, score) {
  if (mode.family === 'track') return `${score.toFixed(1)}%`;
  if (mode.family === 'flick' || mode.family === 'reflex') return `${Math.round(score)}ms`;
  return String(score);
}

/**
 * 画命中落点分布：圆圈是靶的实际大小（视角度数），点是每一发相对靶心的落点。
 * 能直接看出偏手（整体偏左/偏下）还是纯粹抖动。
 */
function drawScatter(canvas, summary, mode) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = canvas.clientWidth || 320;
  canvas.width = canvas.height = Math.round(size * dpr);
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size, size);

  const targetRadius = (mode.params.radiusDeg ?? 1.5) * getSettings().game.targetScale;
  const maxOffset = summary.offsets.reduce((m, o) => Math.max(m, Math.hypot(o.h, o.v)), 0);
  const range = Math.max(targetRadius * 1.6, maxOffset * 1.15, 0.5);
  const cx = size / 2;
  const cy = size / 2;
  const scale = (size / 2 - 12) / range;

  // 参考线
  c.strokeStyle = 'rgba(120,140,170,0.18)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(cx, 8); c.lineTo(cx, size - 8);
  c.moveTo(8, cy); c.lineTo(size - 8, cy);
  c.stroke();

  // 靶体轮廓
  c.beginPath();
  c.arc(cx, cy, targetRadius * scale, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,77,109,0.10)';
  c.fill();
  c.strokeStyle = 'rgba(255,77,109,0.55)';
  c.lineWidth = 1.5;
  c.stroke();

  for (const o of summary.offsets) {
    c.beginPath();
    c.arc(cx + o.h * scale, cy - o.v * scale, 2.6, 0, Math.PI * 2);
    c.fillStyle = 'rgba(94,231,255,0.85)';
    c.fill();
  }

  // 平均落点，偏手的话这个十字会明显偏离中心
  if (summary.offsets.length) {
    const mh = summary.offsets.reduce((s, o) => s + o.h, 0) / summary.offsets.length;
    const mv = summary.offsets.reduce((s, o) => s + o.v, 0) / summary.offsets.length;
    const x = cx + mh * scale;
    const y = cy - mv * scale;
    c.strokeStyle = '#ffd23f';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x - 7, y); c.lineTo(x + 7, y);
    c.moveTo(x, y - 7); c.lineTo(x, y + 7);
    c.stroke();
  }

  c.fillStyle = 'rgba(143,155,175,0.75)';
  c.font = '500 10px ui-monospace, monospace';
  c.fillText(`±${range.toFixed(1)}°`, 10, size - 10);
}

export function createResults(els, { onAgain, onHome, onSettings }) {
  els.again.addEventListener('click', onAgain);
  els.home.addEventListener('click', onHome);
  els.settings.addEventListener('click', onSettings);

  function show(summary, mode, save) {
    els.screen.hidden = false;
    els.mode.textContent = `${mode.name} · ${mode.en}`;
    els.score.textContent = fmtScore(mode, summary.score);
    els.scoreLabel.textContent = summary.scoreLabel;
    els.pb.hidden = !save.isRecord;

    els.metrics.replaceChildren(
      ...summary.metrics.map((m) => {
        const d = document.createElement('div');
        d.className = 'metric';
        d.innerHTML = `<span class="metric-label">${m.label}</span>
          <span class="metric-value">${m.value}${m.unit ? `<small> ${m.unit}</small>` : ''}</span>`;
        return d;
      }),
    );

    if (summary.offsets.length) {
      drawScatter(els.scatter, summary, mode);
      const mh = summary.offsets.reduce((s, o) => s + o.h, 0) / summary.offsets.length;
      const mv = summary.offsets.reduce((s, o) => s + o.v, 0) / summary.offsets.length;
      const bias = [];
      if (Math.abs(mh) > 0.08) bias.push(mh > 0 ? '偏右' : '偏左');
      if (Math.abs(mv) > 0.08) bias.push(mv > 0 ? '偏上' : '偏下');
      els.scatterLegend.textContent =
        `平均偏移 ${summary.meanOffset.toFixed(2)}° · ${bias.length ? `整体${bias.join('')}` : '无明显偏手'}`;
    } else {
      const c = els.scatter.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, els.scatter.width, els.scatter.height);
      els.scatterLegend.textContent = mode.family === 'track' ? '跟枪模式不记录单发落点' : '本局没有命中记录';
    }

    const runs = getRuns(mode.id);
    if (!runs.length) {
      const li = document.createElement('li');
      li.className = 'history-empty';
      li.textContent = '暂无历史记录';
      els.history.replaceChildren(li);
    } else {
      els.history.replaceChildren(
        ...runs.slice(0, 8).map((r, i) => {
          const li = document.createElement('li');
          if (i === 0) li.classList.add('is-current');
          li.innerHTML = `<span class="history-rank">${i + 1}</span>
            <span class="history-date">${fmtDate(r.date)}</span>
            <span class="history-acc">${r.accuracy ? `${r.accuracy}%` : '—'}</span>
            <span class="history-score">${fmtScore(mode, r.score)}</span>`;
          return li;
        }),
      );
    }

    els.again.focus();
  }

  function hide() {
    els.screen.hidden = true;
  }

  return { show, hide };
}
