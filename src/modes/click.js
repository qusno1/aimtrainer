// 点击类模式：四目标 / 网格速射 / 六边形 / 微调 / 连点。
// 五个模式共用这套逻辑，差别全在 params 里（靶数、靶径、布局、生成范围）。

const TAU = Math.PI * 2;

function randIn(span) {
  return (Math.random() * 2 - 1) * span;
}

/** 网格布局的所有可用点位。 */
function gridSlots({ grid, spanH, spanV }) {
  const slots = [];
  const { cols, rows } = grid;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slots.push({
        h: cols === 1 ? 0 : -spanH + (2 * spanH * c) / (cols - 1),
        v: rows === 1 ? 0 : -spanV + (2 * spanV * r) / (rows - 1),
      });
    }
  }
  return slots;
}

/** 六边形布局：一圈六个点位。 */
function hexSlots({ spanH, spanV }) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (TAU * i) / 6 - Math.PI / 2;
    return { h: Math.cos(a) * spanH, v: Math.sin(a) * spanV };
  });
}

/** 模式卡片缩略图也要用同一套点位，所以布局计算单独导出。 */
export function slotsFor(params) {
  if (params.layout === 'grid') return gridSlots(params);
  if (params.layout === 'hex') return hexSlots(params);
  return null; // 随机布局没有固定点位
}

export function createClickMode(mode, rt) {
  const p = mode.params;
  const slots = slotsFor(p);
  const used = new Set(); // 已占用的点位下标（网格/六边形）

  /** 随机布局：拒绝采样，保证靶之间不重叠也不贴太近。 */
  function randomSpot() {
    const minSep = p.radiusDeg * 2.4;
    for (let i = 0; i < 40; i++) {
      const h = randIn(p.spanH);
      const v = randIn(p.spanV);
      const ok = rt.field.active.every((t) => Math.hypot(t.h - h, t.v - v) >= minSep);
      if (ok) return { h, v };
    }
    return { h: randIn(p.spanH), v: randIn(p.spanV) };
  }

  function spawnOne() {
    if (!slots) {
      const { h, v } = randomSpot();
      rt.field.spawn({ h, v, radiusDeg: p.radiusDeg });
      return;
    }
    const free = slots.map((_, i) => i).filter((i) => !used.has(i));
    if (!free.length) return;
    const idx = free[(Math.random() * free.length) | 0];
    used.add(idx);
    const s = slots[idx];
    rt.field.spawn({ h: s.h, v: s.v, radiusDeg: p.radiusDeg, meta: { slot: idx } });
  }

  return {
    start() {
      for (let i = 0; i < p.count; i++) spawnOne();
    },

    update() {
      // 点击类是静态靶，不需要每帧逻辑
    },

    shoot() {
      rt.session.shoot();
      const hit = rt.field.raycastTargets();
      if (!hit) {
        rt.feedback.miss(rt.field.raycastRoom());
        return;
      }
      const { target, offset } = hit;
      if (slots && target.meta.slot !== undefined) used.delete(target.meta.slot);
      rt.session.hit(offset);
      rt.field.despawn(target);
      spawnOne();
      rt.feedback.hit();
    },

    stop() {
      used.clear();
    },
  };
}
