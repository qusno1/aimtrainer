// 瞬狙：每次只有一个靶，且必定生成在离当前准星足够远的位置，强制做大幅甩枪。
// 主指标是「靶出现 → 命中」的耗时。
import * as THREE from 'three';
import { angleBetween, dirFromAngles } from '../scene.js';

const fwd = new THREE.Vector3();
const tmp = new THREE.Vector3();

export function createFlickMode(mode, rt) {
  const p = mode.params;
  let target = null;

  const randIn = (span) => (Math.random() * 2 - 1) * span;

  /** 在生成范围内找一个与当前视线夹角 ≥ minFlickDeg 的点位。 */
  function farSpot() {
    rt.scene.camera.getWorldDirection(fwd);
    let best = null;
    let bestAngle = -1;
    for (let i = 0; i < 40; i++) {
      const h = randIn(p.spanH);
      const v = randIn(p.spanV);
      const angle = angleBetween(fwd, dirFromAngles(h, v, tmp));
      if (angle >= p.minFlickDeg) return { h, v };
      if (angle > bestAngle) {
        bestAngle = angle;
        best = { h, v };
      }
    }
    // 范围内实在找不到足够远的点（视角已经甩到边缘），退而取最远的那个
    return best;
  }

  function spawn() {
    const { h, v } = farSpot();
    target = rt.field.spawn({ h, v, radiusDeg: p.radiusDeg });
  }

  return {
    start() {
      spawn();
    },

    update() {
      // 静态靶，无需每帧逻辑
    },

    shoot() {
      rt.session.shoot();
      const hit = rt.field.raycastTargets();
      if (!hit) {
        rt.feedback.miss(rt.field.raycastRoom());
        return;
      }
      const flickMs = performance.now() - hit.target.born;
      rt.session.hit(hit.offset, { flickMs });
      rt.field.despawn(hit.target);
      rt.feedback.hit();
      spawn();
    },

    stop() {
      target = null;
    },
  };
}
