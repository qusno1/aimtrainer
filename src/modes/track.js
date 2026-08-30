// 跟枪类模式：直线跟枪（左右变向平移）与平滑随机跟枪（OU 过程游走）。
// 计分方式是「按住左键期间准星压在靶上的时间占比」，和 Kovaak 的 track 系一致。

function gaussian() {
  // Box-Muller，用来给平滑跟枪提供连续的随机加速度
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function createTrackMode(mode, rt) {
  const p = mode.params;
  let target = null;
  let dir = Math.random() < 0.5 ? -1 : 1;
  let flipIn = 0;
  let velH = 0;
  let velV = 0;
  let onTargetNow = false;

  function rollFlip() {
    flipIn = p.flipMin + Math.random() * (p.flipMax - p.flipMin);
  }

  /** 命中时把自发光调亮，给出「压住了」的即时反馈。 */
  function setGlow(on) {
    if (!target || onTargetNow === on) return;
    onTargetNow = on;
    target.mat.emissive.copy(target.mat.color).multiplyScalar(on ? 0.95 : 0.32);
  }

  function stepStrafe(dt) {
    flipIn -= dt;
    if (flipIn <= 0) {
      dir *= -1;
      rollFlip();
    }
    let h = target.h + dir * p.speed * dt;
    if (h > p.spanH) {
      h = p.spanH;
      dir = -1;
      rollFlip();
    } else if (h < -p.spanH) {
      h = -p.spanH;
      dir = 1;
      rollFlip();
    }
    rt.field.moveTo(target, h, p.baseV ?? 0);
  }

  function stepSmooth(dt) {
    // 速度做 OU 过程：均值回归 + 白噪声，得到无突变的连续轨迹。
    // 噪声必须按 sqrt(dt) 缩放，否则速度分布会随帧率变化（之前少了这一步，
    // 实测中位角速度只有 1.6°/s，靶几乎不动）。p.speed 就是速度的标准差。
    const damp = 1.1;
    const spring = 0.35; // 轻微向中心回拉，否则随机游走会长时间贴在边界上
    const kick = Math.sqrt(dt) * p.speed * Math.sqrt(2 * damp);
    velH += (-damp * velH - spring * target.h) * dt + gaussian() * kick;
    velV += (-damp * velV - spring * target.v) * dt + gaussian() * kick * 0.6;

    let h = target.h + velH * dt;
    let v = target.v + velV * dt;
    if (Math.abs(h) > p.spanH) {
      h = Math.sign(h) * p.spanH;
      velH *= -0.7;
    }
    if (Math.abs(v) > p.spanV) {
      v = Math.sign(v) * p.spanV;
      velV *= -0.7;
    }
    rt.field.moveTo(target, h, v);
  }

  return {
    start() {
      rollFlip();
      target = rt.field.spawn({ h: 0, v: p.baseV ?? 0, radiusDeg: p.radiusDeg });
      velH = p.speed * (Math.random() < 0.5 ? -1 : 1) * 0.5;
      velV = 0;
    },

    update(dt) {
      if (!target) return;
      if (p.style === 'strafe') stepStrafe(dt);
      else stepSmooth(dt);

      // 只有按住左键才算「开火」，符合跟枪训练的实际含义
      if (rt.input.state.firing) {
        const on = rt.field.isAimingAt(target);
        rt.session.trackTick(dt, on);
        setGlow(on);
      } else {
        setGlow(false);
      }
    },

    shoot() {
      // 跟枪不做单发判定，按下即进入持续开火状态
    },

    release() {
      setGlow(false);
    },

    stop() {
      target = null;
    },
  };
}
