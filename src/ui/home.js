// 首页：分类筛选 + 模式卡片（含点位缩略图与个人最佳）。
import { CATEGORIES, MODES, effectiveDuration } from '../modes/index.js';
import { getSettings } from '../settings.js';
import { getBest } from '../stats.js';
import { slotsFor } from '../modes/click.js';

/** 个人最佳的展示格式随模式族变化。 */
function formatBest(mode, best) {
  if (best === null) return '暂无成绩';
  if (mode.family === 'track') return `最佳 ${best.toFixed(1)}%`;
  if (mode.family === 'flick' || mode.family === 'reflex') return `最佳 ${Math.round(best)}ms`;
  return `最佳 ${best} 命中`;
}

function durationText(mode) {
  const d = effectiveDuration(mode, getSettings().game);
  return d ? `${d}s` : `${mode.reps} 次`;
}

/** 用模式自己的参数画点位缩略图，保证图和实际靶位一致。 */
function drawThumb(canvas, mode) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 240;
  const h = canvas.clientHeight || 62;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);

  const p = mode.params;
  const spanH = Math.max(p.spanH || 10, 4);
  const spanV = Math.max(p.spanV || 6, 3);
  const pad = 12;
  const toX = (deg) => pad + ((deg + spanH) / (2 * spanH)) * (w - pad * 2);
  const toY = (deg) => h / 2 - (deg / (2 * spanV)) * (h - pad * 2);
  const r = Math.max(2.5, Math.min(6, ((p.radiusDeg / spanH) * (w - pad * 2)) / 2));
  const accent = '#ff4d6d';
  const dim = 'rgba(120,140,170,0.32)';

  c.strokeStyle = 'rgba(120,140,170,0.16)';
  c.lineWidth = 1;
  c.strokeRect(4.5, 4.5, w - 9, h - 9);

  const dot = (x, y, radius, color) => {
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };

  if (mode.family === 'track') {
    c.strokeStyle = 'rgba(94,231,255,0.4)';
    c.setLineDash([4, 4]);
    c.beginPath();
    if (p.style === 'strafe') {
      c.moveTo(toX(-spanH * 0.9), h / 2);
      c.lineTo(toX(spanH * 0.9), h / 2);
    } else {
      c.moveTo(toX(-spanH * 0.8), toY(spanV * 0.5));
      c.bezierCurveTo(toX(-spanH * 0.2), toY(-spanV * 0.9), toX(spanH * 0.2), toY(spanV * 0.9), toX(spanH * 0.8), toY(-spanV * 0.4));
    }
    c.stroke();
    c.setLineDash([]);
    dot(toX(spanH * 0.25), p.style === 'strafe' ? h / 2 : toY(spanV * 0.1), r + 1, accent);
  } else if (mode.family === 'flick') {
    dot(toX(-spanH * 0.75), toY(spanV * 0.35), r, dim);
    dot(toX(spanH * 0.7), toY(-spanV * 0.3), r, accent);
    c.strokeStyle = 'rgba(94,231,255,0.55)';
    c.setLineDash([3, 3]);
    c.beginPath();
    c.moveTo(toX(-spanH * 0.75), toY(spanV * 0.35));
    c.lineTo(toX(spanH * 0.7), toY(-spanV * 0.3));
    c.stroke();
    c.setLineDash([]);
  } else if (mode.family === 'reflex') {
    const x = toX(spanH * 0.15);
    const y = toY(-spanV * 0.15);
    c.strokeStyle = 'rgba(255,77,109,0.45)';
    c.beginPath();
    c.arc(x, y, r + 6, 0, Math.PI * 2);
    c.stroke();
    dot(x, y, r + 1, accent);
  } else {
    const slots = slotsFor(p);
    if (slots) {
      slots.forEach((s, i) => dot(toX(s.h), toY(s.v), r, i < p.count ? accent : dim));
    } else {
      // 随机布局：给一组示意点位，靶数与实际一致
      const seeds = [
        [-0.6, 0.45], [0.55, 0.6], [-0.35, -0.55], [0.7, -0.35],
        [0.05, 0.1], [-0.8, -0.1],
      ];
      for (let i = 0; i < p.count; i++) {
        const [sh, sv] = seeds[i % seeds.length];
        dot(toX(sh * spanH), toY(sv * spanV), r, accent);
      }
    }
  }
}

export function createHome(els, { onStart }) {
  let filter = 'all';

  function renderFilter() {
    els.filter.replaceChildren(
      ...CATEGORIES.map((cat) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = cat.label;
        b.setAttribute('aria-pressed', String(filter === cat.id));
        b.addEventListener('click', () => {
          filter = cat.id;
          render();
        });
        return b;
      }),
    );
  }

  function card(mode) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'mode-card';
    el.dataset.mode = mode.id;
    el.innerHTML = `
      <div class="mode-card-top">
        <h3 class="mode-name">${mode.name}<span class="mode-en">${mode.en}</span></h3>
        <span class="mode-tag">${mode.tag}</span>
      </div>
      <canvas class="mode-thumb" aria-hidden="true"></canvas>
      <p class="mode-desc">${mode.desc}</p>
      <div class="mode-foot">
        <span>${durationText(mode)}</span>
        <span class="mode-pb">${formatBest(mode, getBest(mode.id))}</span>
      </div>`;
    el.addEventListener('click', () => onStart(mode.id));
    return el;
  }

  function render() {
    renderFilter();
    const list = MODES.filter((m) => filter === 'all' || m.category === filter);
    els.grid.replaceChildren(...list.map(card));
    // canvas 必须先进 DOM 才有 clientWidth
    for (const el of els.grid.children) {
      const mode = MODES.find((m) => m.id === el.dataset.mode);
      drawThumb(el.querySelector('.mode-thumb'), mode);
    }
  }

  return { render };
}
