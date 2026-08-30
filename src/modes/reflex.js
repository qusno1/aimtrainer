// 反应速射：随机延迟后出靶，测「出靶 → 命中」的纯反应时间。
// 靶没出就点属于抢跳，单独计数并重新摇延迟，避免用连点刷分。
export function createReflexMode(mode, rt) {
  const p = mode.params;
  let target = null;
  let waitLeft = 0;
  let spawnAt = 0;

  const randIn = (span) => (Math.random() * 2 - 1) * span;

  function scheduleNext() {
    target = null;
    waitLeft = p.delayMin + Math.random() * (p.delayMax - p.delayMin);
  }

  return {
    start() {
      scheduleNext();
    },

    update(dt) {
      if (target || waitLeft <= 0) return;
      waitLeft -= dt;
      if (waitLeft <= 0) {
        target = rt.field.spawn({ h: randIn(p.spanH), v: randIn(p.spanV), radiusDeg: p.radiusDeg });
        spawnAt = performance.now();
      }
    },

    shoot() {
      if (!target) {
        rt.session.earlyClicks++;
        rt.feedback.miss(rt.field.raycastRoom());
        scheduleNext();
        return;
      }
      rt.session.shoot();
      const hit = rt.field.raycastTargets();
      if (!hit) {
        rt.feedback.miss(rt.field.raycastRoom());
        return; // 打偏了靶还在，继续打
      }
      rt.session.reaction(performance.now() - spawnAt);
      rt.session.hit(hit.offset);
      rt.field.despawn(hit.target);
      rt.feedback.hit();
      scheduleNext();
    },

    /** 计次模式：打满 reps 次就结束，不看时间。 */
    isFinished() {
      return rt.session.reactions.length >= p.reps;
    },

    progress() {
      return `${rt.session.reactions.length}/${p.reps}`;
    },

    stop() {
      target = null;
    },
  };
}
