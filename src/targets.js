// 靶场：球形靶的生成/回收、准星射线命中判定、命中动画与弹孔。
// 靶位一律用角度描述（水平角正为右、垂直角正为上），世界坐标由 scene.js 换算。
import * as THREE from 'three';
import { TARGET_DIST, angularRadiusToWorld, dirFromAngles } from './scene.js';
import { getSettings } from './settings.js';

const POP_DUR = 0.13;     // 命中后爆开动画时长（秒）
const DECAL_DUR = 1.1;    // 弹孔淡出时长（秒）
const DECAL_POOL = 20;

const CENTER = new THREE.Vector2(0, 0);

export function createTargetField(ctx) {
  const { scene, camera } = ctx;
  const raycaster = new THREE.Raycaster();
  const geo = new THREE.SphereGeometry(1, 28, 18);
  const outlineGeo = new THREE.SphereGeometry(1, 20, 12);

  const active = [];        // 当前存活的靶
  const pops = [];          // 正在播放命中动画的靶
  const pool = [];          // 回收的靶对象
  const byMesh = new Map(); // mesh → target，射线命中后反查

  // --- 弹孔 ---------------------------------------------------------------
  const decalGeo = new THREE.CircleGeometry(0.22, 14);
  const decals = [];
  for (let i = 0; i < DECAL_POOL; i++) {
    const m = new THREE.Mesh(
      decalGeo,
      new THREE.MeshBasicMaterial({ color: 0x05070b, transparent: true, opacity: 0, depthWrite: false }),
    );
    m.visible = false;
    scene.add(m);
    decals.push({ mesh: m, t: Infinity });
  }
  let decalCursor = 0;

  function makeTarget() {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(geo, mat);
    const outline = new THREE.Mesh(
      outlineGeo,
      new THREE.MeshBasicMaterial({ color: 0x080b11, side: THREE.BackSide, transparent: true, opacity: 1 }),
    );
    outline.scale.setScalar(1.13);
    group.add(mesh, outline);
    scene.add(group);
    return { group, mesh, mat, outline, h: 0, v: 0, radiusDeg: 1, worldRadius: 1, born: 0, meta: {} };
  }

  function place(t) {
    dirFromAngles(t.h, t.v, t.group.position).multiplyScalar(TARGET_DIST);
    // 射线检测可能在渲染之前发生，这里就把矩阵刷新掉，避免判定用到上一帧的位置
    t.group.updateMatrixWorld(true);
  }

  /** 生成一个靶。radiusDeg 是视角半径（度），会乘上设置里的目标大小倍率。 */
  function spawn({ h, v, radiusDeg, color, meta = {} }) {
    const t = pool.pop() ?? makeTarget();
    const scale = getSettings().game.targetScale;
    const col = new THREE.Color(color ?? getSettings().view.targetColor);

    t.h = h;
    t.v = v;
    t.radiusDeg = radiusDeg * scale;
    t.worldRadius = angularRadiusToWorld(t.radiusDeg);
    t.born = performance.now();
    t.meta = meta;

    t.mat.color.copy(col);
    t.mat.emissive.copy(col).multiplyScalar(0.32);
    t.mat.opacity = 1;
    t.outline.material.opacity = 1;
    t.group.scale.setScalar(t.worldRadius);
    t.group.visible = true;
    place(t);

    byMesh.set(t.mesh, t);
    active.push(t);
    return t;
  }

  /** 跟枪模式每帧更新靶的角度位置。 */
  function moveTo(t, h, v) {
    t.h = h;
    t.v = v;
    place(t);
  }

  function recycle(t) {
    byMesh.delete(t.mesh);
    t.group.visible = false;
    t.meta = {};
    pool.push(t);
  }

  function despawn(t, { pop = true } = {}) {
    const i = active.indexOf(t);
    if (i >= 0) active.splice(i, 1);
    if (pop) {
      pops.push({ t, age: 0 });
    } else {
      recycle(t);
    }
  }

  function clear() {
    while (active.length) despawn(active[0], { pop: false });
    for (const p of pops) recycle(p.t);
    pops.length = 0;
    for (const d of decals) {
      d.t = Infinity;
      d.mesh.visible = false;
    }
  }

  /**
   * 准星（屏幕正中）射线命中检测。
   * 命中时返回靶、交点，以及落点相对靶心的角度偏移（用于结算页散点图）。
   */
  function raycastTargets() {
    if (!active.length) return null;
    raycaster.setFromCamera(CENTER, camera);
    const meshes = active.map((t) => t.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const target = byMesh.get(hits[0].object);
    if (!target) return null;
    return { target, point: hits[0].point, offset: offsetFromCenter(target) };
  }

  /** 准星是否压在这个靶上（跟枪模式每帧调用）。 */
  function isAimingAt(t) {
    raycaster.setFromCamera(CENTER, camera);
    return raycaster.intersectObject(t.mesh, false).length > 0;
  }

  /** 射线打到房间墙面的位置，用于失误弹孔。 */
  function raycastRoom() {
    raycaster.setFromCamera(CENTER, camera);
    const hits = raycaster.intersectObject(ctx.room, false);
    return hits.length ? hits[0] : null;
  }

  function addDecal(hit) {
    if (!getSettings().game.decals || !hit) return;
    const d = decals[decalCursor];
    decalCursor = (decalCursor + 1) % decals.length;
    const n = hit.normal ? hit.normal.clone() : new THREE.Vector3(0, 0, 1);
    d.mesh.position.copy(hit.point).addScaledVector(n, 0.03);
    d.mesh.lookAt(hit.point.clone().add(n));
    d.mesh.visible = true;
    d.mesh.material.opacity = 0.85;
    d.t = 0;
  }

  /** 靶心在屏幕上的位置换算成「相对准星的角度偏移」（度）。 */
  const _v = new THREE.Vector3();
  function offsetFromCenter(t) {
    _v.copy(t.group.position).project(camera);
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const tanV = Math.tan(vFov / 2);
    const tanH = tanV * camera.aspect;
    // 子弹落在屏幕正中，所以偏移取靶心投影的反向
    return {
      h: -THREE.MathUtils.radToDeg(Math.atan(_v.x * tanH)),
      v: -THREE.MathUtils.radToDeg(Math.atan(_v.y * tanV)),
    };
  }

  function update(dt) {
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.age += dt;
      const k = p.age / POP_DUR;
      if (k >= 1) {
        recycle(p.t);
        pops.splice(i, 1);
        continue;
      }
      p.t.group.scale.setScalar(p.t.worldRadius * (1 + 0.75 * k));
      p.t.mat.opacity = 1 - k;
      p.t.outline.material.opacity = 1 - k;
    }
    for (const d of decals) {
      if (d.t === Infinity) continue;
      d.t += dt;
      const k = d.t / DECAL_DUR;
      if (k >= 1) {
        d.t = Infinity;
        d.mesh.visible = false;
      } else {
        d.mesh.material.opacity = 0.85 * (1 - k);
      }
    }
  }

  function dispose() {
    clear();
    for (const t of pool) {
      scene.remove(t.group);
      t.mat.dispose();
      t.outline.material.dispose();
    }
    for (const d of decals) {
      scene.remove(d.mesh);
      d.mesh.material.dispose();
    }
    geo.dispose();
    outlineGeo.dispose();
    decalGeo.dispose();
  }

  return {
    active,
    spawn,
    moveTo,
    despawn,
    clear,
    update,
    raycastTargets,
    raycastRoom,
    isAimingAt,
    addDecal,
    dispose,
  };
}
