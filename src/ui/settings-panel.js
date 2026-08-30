// 设置面板。字段一次性建好 DOM，设置变更时只刷新数值与显隐，
// 这样拖动滑条的过程中不会因为重建 DOM 而丢焦点。
import { GAMES, describe, sensForCm360, switchGame } from '../sensitivity.js';
import { DEFAULTS, getSettings, onChange, resetSettings, update } from '../settings.js';
import { drawCrosshair } from '../crosshair.js';
import { clearScores } from '../stats.js';

const TABS = [
  { id: 'sens', label: '灵敏度' },
  { id: 'crosshair', label: '准星' },
  { id: 'view', label: '画面' },
  { id: 'game', label: '训练' },
  { id: 'audio', label: '音效' },
];

/** 每个字段返回 { el, refresh }，refresh 负责把最新设置同步回控件。 */
function field(label, control, { value = null, hint = null } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const head = document.createElement('div');
  head.className = 'field-head';
  const lab = document.createElement('label');
  lab.className = 'field-label';
  lab.textContent = label;
  head.append(lab);
  let valEl = null;
  if (value !== null) {
    valEl = document.createElement('span');
    valEl.className = 'field-value';
    head.append(valEl);
  }
  wrap.append(head, control);
  if (control.id) lab.htmlFor = control.id;
  if (hint) {
    const h = document.createElement('p');
    h.className = 'field-hint';
    h.textContent = hint;
    wrap.append(h);
  }
  return { wrap, valEl };
}

let uid = 0;
const nextId = () => `f${++uid}`;

function slider({ label, min, max, step, get, set, format, hint }) {
  const input = document.createElement('input');
  input.type = 'range';
  input.id = nextId();
  input.min = min;
  input.max = max;
  input.step = step;
  const { wrap, valEl } = field(label, input, { value: '', hint });
  const refresh = () => {
    const v = get();
    input.value = String(v);
    valEl.textContent = format ? format(v) : String(v);
  };
  input.addEventListener('input', () => set(Number(input.value)));
  refresh();
  return { el: wrap, refresh };
}

function numberField({ label, min, max, step, get, set, hint }) {
  const input = document.createElement('input');
  input.type = 'number';
  input.id = nextId();
  input.min = min;
  input.max = max;
  input.step = step;
  const { wrap } = field(label, input, { hint });
  const refresh = () => {
    if (document.activeElement !== input) input.value = String(get());
  };
  const commit = () => {
    const v = Number(input.value);
    if (Number.isFinite(v)) set(Math.min(max, Math.max(min, v)));
  };
  input.addEventListener('change', commit);
  input.addEventListener('blur', refresh);
  refresh();
  return { el: wrap, refresh };
}

function selectField({ label, options, get, set, hint }) {
  const sel = document.createElement('select');
  sel.id = nextId();
  for (const o of options) {
    const op = document.createElement('option');
    op.value = o.value;
    op.textContent = o.label;
    sel.append(op);
  }
  // hint 可以是函数，用来跟着选项变化（例如显示各游戏的换算说明）
  const staticHint = typeof hint === 'function' ? null : hint;
  const { wrap } = field(label, sel, { hint: staticHint });
  let dynHint = null;
  if (typeof hint === 'function') {
    dynHint = document.createElement('p');
    dynHint.className = 'field-hint';
    wrap.append(dynHint);
  }
  const refresh = () => {
    sel.value = String(get());
    if (dynHint) dynHint.textContent = hint() ?? '';
  };
  sel.addEventListener('change', () => set(sel.value));
  refresh();
  return { el: wrap, refresh };
}

function switchField({ label, get, set, hint }) {
  const row = document.createElement('label');
  row.className = 'switch';
  const text = document.createElement('span');
  text.className = 'field-label';
  text.textContent = label;
  const input = document.createElement('input');
  input.type = 'checkbox';
  const track = document.createElement('span');
  track.className = 'switch-track';
  row.append(text, input, track);

  const wrap = document.createElement('div');
  wrap.className = 'field';
  wrap.append(row);
  if (hint) {
    const h = document.createElement('p');
    h.className = 'field-hint';
    h.textContent = hint;
    wrap.append(h);
  }
  const refresh = () => {
    input.checked = Boolean(get());
  };
  input.addEventListener('change', () => set(input.checked));
  refresh();
  return { el: wrap, refresh };
}

function segField({ label, options, get, set, hint }) {
  const seg = document.createElement('div');
  seg.className = 'seg';
  seg.role = 'group';
  seg.setAttribute('aria-label', label);
  const buttons = options.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = o.label;
    b.addEventListener('click', () => set(o.value));
    seg.append(b);
    return { b, value: o.value };
  });
  const { wrap } = field(label, seg, { hint });
  const refresh = () => {
    const cur = get();
    for (const { b, value } of buttons) b.setAttribute('aria-pressed', String(value === cur));
  };
  refresh();
  return { el: wrap, refresh };
}

function colorField({ label, get, set }) {
  const input = document.createElement('input');
  input.type = 'color';
  input.id = nextId();
  input.setAttribute('aria-label', `${label}（取色器）`);
  const row = document.createElement('div');
  row.className = 'field-inline';
  const text = document.createElement('input');
  text.type = 'text';
  text.spellcheck = false;
  text.setAttribute('aria-label', `${label}（十六进制）`);
  row.append(text, input);
  const { wrap } = field(label, row);
  const refresh = () => {
    const v = get();
    input.value = v;
    if (document.activeElement !== text) text.value = v;
  };
  input.addEventListener('input', () => set(input.value));
  text.addEventListener('change', () => {
    if (/^#[0-9a-f]{6}$/i.test(text.value.trim())) set(text.value.trim());
    else refresh();
  });
  refresh();
  return { el: wrap, refresh };
}

function sectionTitle(text) {
  const h = document.createElement('h3');
  h.className = 'settings-section-title';
  h.textContent = text;
  return h;
}

/** 灵敏度页顶部的三个换算读数。 */
function readouts() {
  const box = document.createElement('div');
  box.className = 'readout-grid';
  const items = [
    ['cm/360', 'cm360'],
    ['eDPI', 'edpi'],
    ['度/计数', 'degPerCount'],
  ].map(([label, key]) => {
    const d = document.createElement('div');
    d.className = 'readout';
    d.innerHTML = `<span>${label}</span><b></b>`;
    box.append(d);
    return { el: d.querySelector('b'), key };
  });
  const refresh = () => {
    const d = describe(getSettings().sens);
    for (const it of items) it.el.textContent = d[it.key];
  };
  refresh();
  return { el: box, refresh };
}

/** 把当前手感换算成其它游戏该填多少，省得自己去查换算网站。 */
function converter() {
  const box = document.createElement('div');
  box.className = 'field';
  const head = document.createElement('div');
  head.className = 'field-head';
  head.innerHTML = '<span class="field-label">等效到其他游戏</span>';
  const list = document.createElement('div');
  list.className = 'readout-grid';
  box.append(head, list);

  const keys = Object.keys(GAMES).filter((k) => GAMES[k].degPerCountAt1 !== null);
  const cells = keys.map((k) => {
    const d = document.createElement('div');
    d.className = 'readout';
    d.innerHTML = `<span>${GAMES[k].label}</span><b></b>`;
    list.append(d);
    return { el: d.querySelector('b'), key: k };
  });

  const refresh = () => {
    const s = getSettings().sens;
    const target = describe(s).cm360;
    for (const c of cells) {
      const v = sensForCm360(c.key, s.dpi, Number(target));
      c.el.textContent = v === null ? '—' : v.toFixed(v < 1 ? 3 : 2);
    }
  };
  refresh();
  return { el: box, refresh };
}

function crosshairPreview() {
  const canvas = document.createElement('canvas');
  canvas.className = 'crosshair-preview';
  const refresh = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 380;
    const h = 132;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    // 背景放一个靶，方便判断准星在靶上够不够清楚
    c.fillStyle = '#12202c';
    c.fillRect(0, 0, w, h);
    c.beginPath();
    c.arc(w / 2, h / 2, 26, 0, Math.PI * 2);
    c.fillStyle = getSettings().view.targetColor;
    c.fill();
    drawCrosshair(c, w / 2, h / 2, getSettings().crosshair);
  };
  return { el: canvas, refresh };
}

/** 各页的字段构造。返回 [{el, refresh}]。 */
function buildTab(id, { onCloseRequest }) {
  const s = () => getSettings();
  const out = [];
  const push = (x) => {
    out.push(x);
    return x;
  };

  if (id === 'sens') {
    push(readouts());
    push(selectField({
      label: '游戏',
      options: Object.entries(GAMES).map(([k, g]) => ({ value: k, label: g.label })),
      get: () => s().sens.game,
      // 换游戏时保持 cm/360 不变，自动把灵敏度折算过去
      set: (v) => update('sens', switchGame(s().sens, v)),
      hint: () => GAMES[s().sens.game]?.note,
    }));
    push(numberField({
      label: '鼠标 DPI',
      min: 100, max: 32000, step: 50,
      get: () => s().sens.dpi,
      set: (v) => update('sens', { dpi: v }),
    }));
    const inGame = push(numberField({
      label: '游戏内灵敏度',
      min: 0.01, max: 60, step: 0.01,
      get: () => s().sens.inGame,
      set: (v) => update('sens', { inGame: v }),
      hint: '填你在该游戏设置里看到的那个数字',
    }));
    const cm = push(numberField({
      label: '目标 cm/360',
      min: 1, max: 300, step: 0.5,
      get: () => s().sens.cm360,
      set: (v) => update('sens', { cm360: v }),
      hint: '鼠标横向移动多少厘米，视角转满一圈',
    }));
    // 两个字段互斥：自定义模式下没有「游戏内灵敏度」
    const syncVisibility = () => {
      const custom = GAMES[s().sens.game]?.degPerCountAt1 === null;
      inGame.el.hidden = custom;
      cm.el.hidden = !custom;
    };
    push({ el: document.createElement('span'), refresh: syncVisibility });
    push(converter());

    push({ el: sectionTitle('进阶'), refresh() {} });
    push(slider({
      label: '垂直灵敏度倍率',
      min: 0.5, max: 2, step: 0.01,
      get: () => s().sens.yawPitchRatio,
      set: (v) => update('sens', { yawPitchRatio: v }),
      format: (v) => `${v.toFixed(2)}×`,
      hint: '大多数游戏是 1.00，即上下与左右一致',
    }));
    push(switchField({
      label: '反转 Y 轴',
      get: () => s().sens.invertY,
      set: (v) => update('sens', { invertY: v }),
    }));
    push(switchField({
      label: '原始输入（绕过系统鼠标加速）',
      get: () => s().sens.rawInput,
      set: (v) => update('sens', { rawInput: v }),
      hint: '基于 Pointer Lock 的 unadjustedMovement，Chrome / Edge 支持。关掉后手感会受系统指针加速影响。',
    }));
  }

  if (id === 'crosshair') {
    const preview = push(crosshairPreview());
    push(segField({
      label: '样式',
      options: [
        { value: 'cross', label: '十字' },
        { value: 'dot', label: '点' },
        { value: 'cross-dot', label: '十字+点' },
        { value: 'circle', label: '圆环' },
        { value: 'circle-cross', label: '圆+十字' },
      ],
      get: () => s().crosshair.style,
      set: (v) => update('crosshair', { style: v }),
    }));
    push(slider({ label: '线长', min: 0, max: 30, step: 1, get: () => s().crosshair.length, set: (v) => update('crosshair', { length: v }), format: (v) => `${v}px` }));
    push(slider({ label: '线宽', min: 1, max: 8, step: 1, get: () => s().crosshair.thickness, set: (v) => update('crosshair', { thickness: v }), format: (v) => `${v}px` }));
    push(slider({ label: '中心间隙', min: 0, max: 24, step: 1, get: () => s().crosshair.gap, set: (v) => update('crosshair', { gap: v }), format: (v) => `${v}px` }));
    push(slider({ label: '中心点大小', min: 0, max: 8, step: 0.5, get: () => s().crosshair.dotSize, set: (v) => update('crosshair', { dotSize: v }), format: (v) => `${v}px` }));
    push(slider({ label: '圆环半径', min: 4, max: 60, step: 1, get: () => s().crosshair.circleRadius, set: (v) => update('crosshair', { circleRadius: v }), format: (v) => `${v}px` }));
    push(colorField({ label: '颜色', get: () => s().crosshair.color, set: (v) => update('crosshair', { color: v }) }));
    push(slider({ label: '不透明度', min: 0.1, max: 1, step: 0.05, get: () => s().crosshair.opacity, set: (v) => update('crosshair', { opacity: v }), format: (v) => `${Math.round(v * 100)}%` }));
    push(switchField({ label: '黑色描边', get: () => s().crosshair.outline, set: (v) => update('crosshair', { outline: v }) }));
    push(colorField({ label: '描边颜色', get: () => s().crosshair.outlineColor, set: (v) => update('crosshair', { outlineColor: v }) }));
    push({ el: document.createElement('span'), refresh: () => preview.refresh() });
  }

  if (id === 'view') {
    push(slider({
      label: '水平 FOV',
      min: 60, max: 120, step: 1,
      get: () => s().view.fovH,
      set: (v) => update('view', { fovH: v }),
      format: (v) => `${v}°`,
      hint: 'FOV 不影响灵敏度，只改变画面视野，与 CS2 / Valorant 的腰射行为一致',
    }));
    push(segField({
      label: '场景主题',
      options: [
        { value: 'slate', label: '石板' },
        { value: 'blue', label: '深蓝' },
        { value: 'void', label: '纯黑' },
        { value: 'grey', label: '灰白' },
      ],
      get: () => s().view.theme,
      set: (v) => update('view', { theme: v }),
    }));
    push(colorField({ label: '靶体颜色', get: () => s().view.targetColor, set: (v) => update('view', { targetColor: v }) }));
    push(switchField({ label: '显示 FPS', get: () => s().view.showFps, set: (v) => update('view', { showFps: v }) }));
  }

  if (id === 'game') {
    push(segField({
      label: '局时长',
      options: [
        { value: 0, label: '模式默认' },
        { value: 15, label: '15s' },
        { value: 30, label: '30s' },
        { value: 60, label: '60s' },
        { value: 120, label: '120s' },
      ],
      get: () => s().game.duration,
      set: (v) => update('game', { duration: v }),
      hint: '反应速射按次数计，不受时长影响',
    }));
    push(slider({
      label: '靶体大小',
      min: 0.5, max: 2, step: 0.05,
      get: () => s().game.targetScale,
      set: (v) => update('game', { targetScale: v }),
      format: (v) => `${v.toFixed(2)}×`,
      hint: '改过大小后成绩不再与默认设置可比',
    }));
    push(switchField({ label: '显示实时 HUD', get: () => s().game.showHud, set: (v) => update('game', { showHud: v }) }));
    push(switchField({ label: '命中标记', get: () => s().game.hitmarker, set: (v) => update('game', { hitmarker: v }) }));
    push(switchField({ label: '失误弹孔', get: () => s().game.decals, set: (v) => update('game', { decals: v }) }));

    push({ el: sectionTitle('数据'), refresh() {} });
    const danger = document.createElement('button');
    danger.type = 'button';
    danger.className = 'btn';
    danger.textContent = '清空全部成绩记录';
    danger.addEventListener('click', () => {
      if (confirm('确定清空所有模式的个人最佳与历史成绩？此操作不可撤销。')) {
        clearScores();
        onCloseRequest?.();
      }
    });
    const wrap = document.createElement('div');
    wrap.className = 'field';
    wrap.append(danger);
    push({ el: wrap, refresh() {} });
  }

  if (id === 'audio') {
    push(switchField({ label: '开启音效', get: () => s().audio.enabled, set: (v) => update('audio', { enabled: v }) }));
    push(slider({
      label: '音量',
      min: 0, max: 1, step: 0.05,
      get: () => s().audio.volume,
      set: (v) => update('audio', { volume: v }),
      format: (v) => `${Math.round(v * 100)}%`,
    }));
  }

  return out;
}

export function createSettingsPanel(els, { onClose } = {}) {
  let activeTab = 'sens';
  let fields = [];
  let open = false;
  let savedHintTimer = 0;

  function renderTabs() {
    els.tabs.replaceChildren(
      ...TABS.map((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.role = 'tab';
        b.textContent = t.label;
        b.setAttribute('aria-selected', String(t.id === activeTab));
        b.addEventListener('click', () => {
          activeTab = t.id;
          renderBody();
          renderTabs();
        });
        return b;
      }),
    );
  }

  function renderBody() {
    fields = buildTab(activeTab, { onCloseRequest: () => close() });
    els.body.replaceChildren(...fields.map((f) => f.el));
    refreshAll();
  }

  function refreshAll() {
    for (const f of fields) f.refresh();
  }

  function flashSaved() {
    els.savedHint.textContent = '已保存';
    clearTimeout(savedHintTimer);
    savedHintTimer = setTimeout(() => {
      els.savedHint.textContent = '';
    }, 900);
  }

  function show() {
    open = true;
    els.panel.hidden = false;
    els.scrim.hidden = false;
    renderTabs();
    renderBody();
    els.closeBtn.focus();
  }

  function close() {
    if (!open) return;
    open = false;
    els.panel.hidden = true;
    els.scrim.hidden = true;
    onClose?.();
  }

  els.closeBtn.addEventListener('click', close);
  els.scrim.addEventListener('click', close);
  els.resetBtn.addEventListener('click', () => {
    if (confirm('恢复所有设置为默认值？成绩记录不会被清除。')) {
      resetSettings();
      renderBody();
    }
  });
  els.panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  });

  onChange(() => {
    if (open) {
      refreshAll();
      flashSaved();
    }
  });

  return {
    show,
    close,
    get isOpen() {
      return open;
    },
    defaults: DEFAULTS,
  };
}
