// 臺南機場：停放的飛機、跑道燈，和一架定時起降的螺旋槳客機。跑道位置是真實資料；飛機外觀、班次和停放位置是示意。
import * as THREE from 'three';
import { rect } from './collision.js';
import { to3 } from './geometry.js';
import { at, fuse, rod } from './shapes.js';

const SHAPE = {
  // 長、機身半徑、翼展、翼的高度、翼根和翼尖寬
  prop: { long: 27, r: 1.4, span: 27, up: 3.3, root: 2.9, tip: 1.6, sweep: 0.3, belly: 2.1, stripe: 0x2f7f86 },
  jet: { long: 37, r: 2, span: 34, up: 2.9, root: 6.2, tip: 1.7, sweep: 5.4, belly: 3.6, stripe: 0x9a4038 },
};
const WHITE = 0xe9ebec, GREY = 0xb4babd, DARK = 0x2a2e32;

// 機翼和尾翼：平面上的四邊形拉出厚度。points 是 [前後, 左右]
function slab(points, y, thick) {
  const top = points.map(([x, z]) => [x, y + thick / 2, z]);
  const low = points.map(([x, z]) => [x, y - thick / 2, z]);
  const pos = [];
  const quad = (a, b, c, d) => { for (const q of [a, b, c, a, c, d]) pos.push(...q); };
  quad(...top); quad(...[...low].reverse());
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(low[i], low[j], top[j], top[i]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// 機頭朝 +x，輪子著地點在 y = 0
export function planeShape(kind, { gear = true } = {}) {
  const m = SHAPE[kind];
  const parts = [];
  const body = m.belly + (kind === 'jet' ? 0.2 : 0);
  // 機身：沿著長度改變半徑，尾巴往上收
  const outline = [[-0.5, 0.06, 0.85], [-0.42, 0.34, 0.6], [-0.3, 0.74, 0.24], [-0.2, 0.97, 0.02], [0, 1, 0], [0.36, 1, 0], [0.42, 0.88, -0.05], [0.465, 0.62, -0.14], [0.49, 0.32, -0.22], [0.5, 0.03, -0.26]];
  const n = 14;
  const skin = (from, to, color, a0 = 0, a1 = Math.PI * 2, grow = 1) => {
    const pos = [];
    const ring = ([x, k, lift], a) => [x * m.long, body + lift * m.r + Math.sin(a) * m.r * k * grow, Math.cos(a) * m.r * k * grow];
    for (let i = from; i < to; i++) for (let j = 0; j < n; j++) {
      const [s, t] = [a0 + ((a1 - a0) * j) / n, a0 + ((a1 - a0) * (j + 1)) / n];
      const [a, b, c, d] = [ring(outline[i], s), ring(outline[i], t), ring(outline[i + 1], t), ring(outline[i + 1], s)];
      for (const q of [a, b, c, a, c, d]) pos.push(...q);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    parts.push([g, color]);
  };
  skin(0, outline.length - 1, WHITE);
  skin(1, 7, GREY, Math.PI * 1.18, Math.PI * 1.82, 1.006); // 機腹
  for (const s of [0.12, Math.PI - 0.24]) skin(2, 6, m.stripe, s - 0.28, s + 0.02, 1.008); // 側面色帶
  // 客艙窗，駕駛艙窗貼著機頭上緣
  for (const z of [-1, 1]) for (let x = -m.long * 0.24; x < m.long * 0.35; x += 0.95) parts.push([new THREE.BoxGeometry(0.3, 0.42, 0.06).translate(x, body + m.r * 0.34, z * m.r * 0.945), DARK]);
  skin(6, 7, DARK, 0.42, Math.PI - 0.42, 1.015);
  // 主翼、水平尾翼、垂直尾翼
  const mid = kind === 'jet' ? 0.5 : 1;
  for (const s of [-1, 1]) {
    const half = m.span / 2;
    const wing = [[mid + m.root / 2, 0], [mid - m.root / 2, 0], [mid + m.root / 2 - m.sweep - m.tip, s * half], [mid + m.root / 2 - m.sweep, s * half]];
    parts.push([slab(s > 0 ? wing.reverse() : wing, kind === 'jet' ? body - m.r * 0.55 : body + m.r * 0.98, 0.32), GREY]);
    const [tx, th, tw] = kind === 'jet' ? [-0.44 * m.long, body + m.r * 0.75, 6.2] : [-0.475 * m.long, body + 5.3, 3.7];
    const tail = [[tx + 1.6, 0], [tx - 1.2, 0], [tx - 1.9, s * tw], [tx - 0.6, s * tw]];
    parts.push([slab(s > 0 ? tail.reverse() : tail, th, 0.16), WHITE]);
    // 引擎
    const [ex, ey, ez] = kind === 'jet' ? [3.4, body - m.r * 1.12, s * 5.9] : [2.5, body + m.r * 0.72, s * 4.05];
    const [er, el] = kind === 'jet' ? [1.05, 3.9] : [0.55, 4.6];
    parts.push([at(new THREE.CylinderGeometry(er, er * 0.72, el, 14).rotateZ(-Math.PI / 2), ex, ey, ez), kind === 'jet' ? WHITE : m.stripe]);
    parts.push([at(new THREE.CylinderGeometry(er * 0.84, er * 0.84, 0.06, 14).rotateZ(-Math.PI / 2), ex + el / 2, ey, ez), DARK]);
    // 起落架
    if (!gear) continue;
    const gz = kind === 'jet' ? 3.4 : 2;
    parts.push([rod([0, 0.5, s * gz], [0, body - 0.3, s * (gz - 0.5)], 0.12, 6), 0x8e9598]);
    for (const d of [-0.3, 0.3]) parts.push([at(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 12).rotateX(Math.PI / 2), 0, 0.5, s * gz + d), 0x1b1c1e]);
  }
  const fin = slab([[-0.33 * m.long, 0], [-0.47 * m.long, 0], [-0.52 * m.long, kind === 'jet' ? 6.2 : 4.4], [-0.455 * m.long, kind === 'jet' ? 6.2 : 4.4]], 0, 0.24);
  parts.push([fin.rotateX(-Math.PI / 2).translate(0, body + m.r * 0.8, 0), m.stripe]);
  if (gear) { parts.push([rod([m.long * 0.38, 0.35, 0], [m.long * 0.38, body - 0.6, 0], 0.1, 6), 0x8e9598]); for (const d of [-0.18, 0.18]) parts.push([at(new THREE.CylinderGeometry(0.36, 0.36, 0.2, 12).rotateX(Math.PI / 2), m.long * 0.38, 0.36, d), 0x1b1c1e]); }
  return fuse(parts);
}
// 停放飛機的碰撞：機身和兩顆引擎，翅膀下面過得去
export const planeBoxes = (planes) => planes.flatMap(([x, y, a, kind]) => {
  const m = SHAPE[kind];
  const [ex, ez] = kind === 'jet' ? [3.4, 5.9] : [0, 2];
  const place = (f, s) => [x + Math.cos(a) * f - Math.sin(a) * s, y + Math.sin(a) * f + Math.cos(a) * s];
  return [rect(x, y, a, m.long * 0.96, m.r * 2), ...[-1, 1].map((s) => rect(...place(ex, s * ez), a, kind === 'jet' ? 4 : 1.2, kind === 'jet' ? 2.1 : 1))];
});

// 班機的時間表：從北邊進場、降落、滑到南端、掉頭沿跑道回北端、再起飛。回傳 [沿跑道距離, 高度, 速度方向, 仰角]
const [FAR, TOUCH, CRUISE] = [5200, 420, 68];
const PLAN = [
  ['in', (FAR + TOUCH) / CRUISE], ['roll', 46], ['turn1', 9], ['back', 0], ['turn2', 9], ['hold', 22], ['go', 42], ['out', 74], ['away', 60],
];
export function schedule(len) {
  const slow = 15;
  const stop = len - 90;
  const steps = PLAN.map(([k, t]) => [k, k === 'back' ? (stop - 60) / slow : t]);
  const total = steps.reduce((s, [, t]) => s + t, 0);
  return { total, at(clock) {
    let t = ((clock % total) + total) % total;
    let step = steps[0];
    for (step of steps) { if (t < step[1]) break; t -= step[1]; }
    const [k, T] = step;
    const f = Math.min(1, t / T);
    if (k === 'in') { const d = -FAR + CRUISE * t; const gap = TOUCH - d; return { d, h: gap > 260 ? 7 + (gap - 260) * 0.0524 : 7 * (gap / 260) ** 2, turn: 0, pitch: gap < 260 ? 0.07 : 0.02, k }; }
    // 減速滑行：剛好停在南端
    if (k === 'roll') { const run = stop - TOUCH; const p = (CRUISE * T) / run; return { d: TOUCH + run * (1 - (1 - f) ** p), h: 0, turn: 0, pitch: 0.05 * Math.max(0, 1 - f * 8), k }; }
    if (k === 'turn1') return { d: stop, h: 0, turn: Math.PI * (f * f * (3 - 2 * f)), pitch: 0, k };
    if (k === 'back') return { d: stop - (stop - 60) * f, h: 0, turn: Math.PI, pitch: 0, k };
    if (k === 'turn2') return { d: 60, h: 0, turn: Math.PI * (1 + f * f * (3 - 2 * f)), pitch: 0, k };
    if (k === 'hold') return { d: 60, h: 0, turn: 0, pitch: 0, k };
    const a = 1.62;
    if (k === 'go') { const d = 60 + (a * t * t) / 2; const lift = Math.max(0, t - 36); return { d, h: lift * lift * 0.28, turn: 0, pitch: Math.min(0.15, lift * 0.05), k }; }
    const d0 = 60 + (a * 42 * 42) / 2;
    if (k === 'out') return { d: d0 + a * 42 * t, h: 6 * 6 * 0.28 + 3.36 * t + Math.min(t, 12) ** 2 * 0.15 + Math.max(0, t - 12) * 3.6, turn: 0, pitch: 0.15, k };
    return null;
  } };
}

const lampMaterial = (ratio) => new THREE.ShaderMaterial({
  uniforms: { ratio }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
  vertexShader: `uniform float ratio; varying vec3 tone;
    void main() { vec4 at = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * vec4(at.xyz * 0.94, 1.0); float far = -at.z; gl_PointSize = clamp(1100.0 / max(1.0, far), 6.0, 20.0) * max(ratio, 0.8); tone = color * (1.0 - smoothstep(1500.0, 3200.0, far)); }`,
  fragmentShader: `varying vec3 tone; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float glow = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(tone * (glow * glow * 1.1 + smoothstep(0.4, 0.1, d)), 1.0); }`,
});

export class Airfield {
  constructor(parent, { runways, planes }, { small = false } = {}) {
    const big = runways.filter((r) => r.big);
    this.object = new THREE.Group();
    parent.add(this.object);
    this.center = big.length ? [big[0].a, big[0].b].reduce((s, q) => [s[0] + q[0] / 2, s[1] + q[1] / 2], [0, 0]) : [0, 0];
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
    this.parked = ['prop', 'jet'].map((kind) => {
      const list = planes.filter((p) => p[3] === kind);
      const mesh = new THREE.InstancedMesh(planeShape(kind), material, list.length);
      const pose = new THREE.Object3D();
      list.forEach(([x, y, a], i) => { pose.position.set(...to3(x, y, 0.03)); pose.rotation.y = a; pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); });
      mesh.computeBoundingSphere();
      mesh.castShadow = !small;
      this.object.add(mesh);
      return mesh;
    });
    // 兩條大跑道的邊燈（白）、跑道頭（綠）、跑道尾（紅）
    const [pos, tone] = [[], []];
    for (const r of big) {
      const l = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
      const u = [(r.b[0] - r.a[0]) / l, (r.b[1] - r.a[1]) / l];
      const lamp = (d, s, c) => { pos.push(...to3(r.a[0] + u[0] * d - u[1] * s, r.a[1] + u[1] * d + u[0] * s, 0.45)); tone.push(...c); };
      for (let d = 0; d <= l; d += 60) for (const s of [-24, 24]) lamp(d, s, [1, 0.9, 0.68]);
      for (let s = -21; s <= 21; s += 3.5) { lamp(-2, s, [0.25, 1, 0.45]); lamp(l + 2, s, [1, 0.16, 0.1]); }
    }
    this.ratio = { value: 1 };
    const points = (p, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.Points(g, lampMaterial(this.ratio)); m.renderOrder = 3; return m; };
    this.lamps = points(pos, tone);
    this.object.add(this.lamps);
    // 起降的班機
    const r = big[0];
    if (!r) return;
    const l = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
    this.run = { a: r.a, u: [(r.b[0] - r.a[0]) / l, (r.b[1] - r.a[1]) / l], plan: schedule(l) };
    this.flight = new THREE.Group();
    this.flight.rotation.order = 'YZX';
    const body = new THREE.Mesh(planeShape('prop'), material);
    body.castShadow = !small;
    // 轉動中的螺旋槳看起來是半透明的圓盤
    const disc = new THREE.MeshBasicMaterial({ color: 0x3a3e42, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    for (const z of [-4.05, 4.05]) { const m = new THREE.Mesh(new THREE.CircleGeometry(1.95, 20).rotateY(Math.PI / 2), disc); m.position.set(4.95, 3.1, z); this.flight.add(m); }
    this.nav = points([0, 3.6, -13.5, 0, 3.6, 13.5, -13.2, 7.6, 0, 11, 1.8, 0], [1, 0.1, 0.08, 0.15, 1, 0.35, 1, 1, 1, 2, 1.9, 1.6]);
    this.nav.frustumCulled = false;
    this.flight.add(body, this.nav);
    this.object.add(this.flight);
  }

  // x、y 是鏡頭附近的位置；clock 是秒
  update(x, y, clock, night, ratio) {
    const d = Math.hypot(x - this.center[0], y - this.center[1]);
    this.object.visible = d < 9000;
    if (!this.object.visible) return;
    this.ratio.value = ratio;
    this.lamps.visible = night && d < 5000;
    for (const m of this.parked) m.visible = d < 3200;
    if (!this.run) return;
    const s = this.run.plan.at(clock);
    const { a, u } = this.run;
    this.flight.visible = !!s;
    if (!s) return;
    const p = [a[0] + u[0] * s.d, a[1] + u[1] * s.d];
    this.flight.visible = Math.hypot(p[0] - x, p[1] - y) < 3600;
    this.flight.position.set(...to3(...p, s.h + 0.03));
    this.flight.rotation.set(0, Math.atan2(u[1], u[0]) + s.turn, s.pitch);
    this.nav.visible = night || s.h > 3;
  }
}
