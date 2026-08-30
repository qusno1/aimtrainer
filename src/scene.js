// Three.js 场景：房间、灯光、相机（yaw/pitch）、FOV 换算、渲染。
// 世界单位约等于「米」，靶位统一按角度定义，再投到距离 TARGET_DIST 的球面上，
// 这样靶的视角大小与屏幕分辨率、FOV 都无关，难度可复现。
import * as THREE from 'three';
import { getSettings } from './settings.js';

/** 靶心到眼睛的距离（世界单位）。所有角度→世界坐标换算都以它为基准。 */
export const TARGET_DIST = 30;

const THEMES = {
  slate: { base: '#273750', line: '#3b5175', sky: '#4a6186', ground: '#151b26' },
  blue:  { base: '#1e3a55', line: '#2c5478', sky: '#3f6f9c', ground: '#0d1a26' },
  void:  { base: '#12151d', line: '#222836', sky: '#2b3547', ground: '#070a0f' },
  grey:  { base: '#34363c', line: '#454851', sky: '#5a5f6a', ground: '#1a1c20' },
};

/** 生成墙面网格贴图，避免依赖任何图片资源。 */
function makeGridTexture(theme) {
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  c.fillStyle = theme.base;
  c.fillRect(0, 0, size, size);
  c.strokeStyle = theme.line;
  c.lineWidth = 2;
  c.strokeRect(1, 1, size - 2, size - 2);
  c.lineWidth = 1;
  c.beginPath();
  for (const p of [size / 2]) {
    c.moveTo(p, 0); c.lineTo(p, size);
    c.moveTo(0, p); c.lineTo(size, p);
  }
  c.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 400);
  camera.rotation.order = 'YXZ';

  // 房间：一个从内部观察的盒子
  const roomGeo = new THREE.BoxGeometry(90, 52, 76);
  const roomMat = new THREE.MeshStandardMaterial({ side: THREE.BackSide, roughness: 0.95, metalness: 0 });
  const room = new THREE.Mesh(roomGeo, roomMat);
  room.position.set(0, 0, 2);
  scene.add(room);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x223044, 2.1);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 1.1);
  dir.position.set(-8, 14, 12);
  scene.add(dir);

  let gridTex = null;
  let currentTheme = null;

  function applyTheme(name) {
    if (currentTheme === name) return;
    const theme = THEMES[name] ?? THEMES.slate;
    gridTex?.dispose();
    gridTex = makeGridTexture(theme);
    roomMat.map = gridTex;
    roomMat.color.set('#ffffff');
    roomMat.needsUpdate = true;
    hemi.color.set(theme.sky);
    hemi.groundColor.set(theme.ground);
    scene.background = new THREE.Color(theme.base);
    currentTheme = name;
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    applyFov();
  }

  /** 设置里存的是水平 FOV（和游戏一致），three 需要垂直 FOV。 */
  function applyFov() {
    const fovH = getSettings().view.fovH;
    const half = THREE.MathUtils.degToRad(fovH) / 2;
    const vFov = 2 * Math.atan(Math.tan(half) / Math.max(0.2, camera.aspect));
    camera.fov = THREE.MathUtils.radToDeg(vFov);
    camera.updateProjectionMatrix();
  }

  function applySettings() {
    applyTheme(getSettings().view.theme);
    applyFov();
  }

  /** yaw/pitch 以度为单位；pitch 正为向上，已在 input 层做过夹紧。 */
  function setView(yawDeg, pitchDeg) {
    camera.rotation.y = THREE.MathUtils.degToRad(yawDeg);
    camera.rotation.x = THREE.MathUtils.degToRad(pitchDeg);
    // 立刻刷新矩阵：射线检测可能在本帧渲染之前发生（开火就在鼠标事件里），
    // 用上一帧的矩阵会让命中判定慢半帧。
    camera.updateMatrixWorld(true);
  }

  applySettings();
  resize();
  window.addEventListener('resize', resize);

  return {
    THREE,
    scene,
    camera,
    renderer,
    room,
    setView,
    applySettings,
    resize,
    render: () => renderer.render(scene, camera),
    dispose: () => {
      window.removeEventListener('resize', resize);
      gridTex?.dispose();
      roomGeo.dispose();
      roomMat.dispose();
      renderer.dispose();
    },
  };
}

/**
 * 角度 → 世界方向向量。水平角正为「右」，垂直角正为「上」。
 * 相机的 yaw 用的是 three 的右手系（正为左），两者只通过向量点积交互，不混用符号。
 */
export function dirFromAngles(hDeg, vDeg, out = new THREE.Vector3()) {
  const h = THREE.MathUtils.degToRad(hDeg);
  const v = THREE.MathUtils.degToRad(vDeg);
  const cv = Math.cos(v);
  return out.set(Math.sin(h) * cv, Math.sin(v), -Math.cos(h) * cv);
}

/** 视角半径（度）→ 距离 TARGET_DIST 处球体的世界半径（对球体是精确解）。 */
export function angularRadiusToWorld(deg) {
  return TARGET_DIST * Math.sin(THREE.MathUtils.degToRad(deg));
}

/** 两个方向之间的夹角（度），用于瞬狙模式的最小甩枪距离。 */
export function angleBetween(a, b) {
  return THREE.MathUtils.radToDeg(a.angleTo(b));
}
