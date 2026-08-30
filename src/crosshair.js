// 准星绘制。画在独立的覆盖层 canvas 上，只在设置变更或窗口尺寸变化时重绘，
// 不参与每帧渲染，因此对帧率没有影响。
import { getSettings, onChange } from './settings.js';

let canvas = null;
let ctx = null;

export function initCrosshair(canvasEl) {
  canvas = canvasEl;
  ctx = canvas.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
  onChange((_, section) => {
    if (section === 'crosshair' || section === '*') redraw();
  });
}

/** 覆盖层是全屏的，隐藏时 clientWidth 为 0，所以退回窗口尺寸避免画成 0×0。 */
function layerSize() {
  return {
    w: canvas.clientWidth || window.innerWidth,
    h: canvas.clientHeight || window.innerHeight,
  };
}

export function resizeCrosshair() {
  resize();
}

function resize() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { w, h } = layerSize();
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  redraw();
}

export function redraw() {
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { w, h } = layerSize();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCrosshair(ctx, w / 2, h / 2, getSettings().crosshair);
}

/**
 * 把准星画到任意 2D context 上（游戏覆盖层与设置面板预览共用同一套逻辑）。
 * cx/cy 用 CSS 像素，调用方负责好 DPR 变换。
 */
export function drawCrosshair(c, cx, cy, cfg) {
  const { style, length, thickness, gap, dotSize, circleRadius, color, opacity, outline, outlineColor } = cfg;
  const showCross = style === 'cross' || style === 'cross-dot' || style === 'circle-cross';
  const showDot = style === 'dot' || style === 'cross-dot';
  const showCircle = style === 'circle' || style === 'circle-cross';

  c.save();
  c.globalAlpha = opacity;
  c.lineCap = 'butt';

  // 描边先画一层更粗的底色，再叠正色，保证浅色墙面上也看得清
  const passes = outline ? [{ w: thickness + 2, col: outlineColor }, { w: thickness, col: color }]
                         : [{ w: thickness, col: color }];

  for (const pass of passes) {
    c.strokeStyle = pass.col;
    c.fillStyle = pass.col;
    c.lineWidth = pass.w;

    if (showCross && length > 0) {
      // 线宽为奇数时对齐到半像素，避免糊成 2px
      const off = pass.w % 2 === 1 ? 0.5 : 0;
      const x = Math.round(cx) + off;
      const y = Math.round(cy) + off;
      c.beginPath();
      c.moveTo(x, y - gap); c.lineTo(x, y - gap - length);        // 上
      c.moveTo(x, y + gap); c.lineTo(x, y + gap + length);        // 下
      c.moveTo(x - gap, y); c.lineTo(x - gap - length, y);        // 左
      c.moveTo(x + gap, y); c.lineTo(x + gap + length, y);        // 右
      c.stroke();
    }

    if (showCircle && circleRadius > 0) {
      c.beginPath();
      c.arc(cx, cy, circleRadius, 0, Math.PI * 2);
      c.stroke();
    }

    if (showDot && dotSize > 0) {
      const d = pass === passes[0] && outline ? dotSize + 1 : dotSize;
      c.beginPath();
      c.arc(cx, cy, d, 0, Math.PI * 2);
      c.fill();
    }
  }

  c.restore();
}
