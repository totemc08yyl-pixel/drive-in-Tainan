// 第一人稱的車室：車柱、車頂內襯、門板、雙手、雨刷和擋風玻璃上的雨滴。形狀沿用車身外面那一圈，車柱才接得起來。
import * as THREE from 'three';
import { STYLES, between } from './car-shape.js';
import { canvasTexture } from './geometry.js';
import { at, loft, rod, roundBox } from './shapes.js';

const { low, top, crown } = STYLES.sedan;
const IN = 0.03; // 內襯比車身往內縮多少
const row = (t) => { const r = between(low, top, t); return { y: r.y, f: r.f - IN, r: r.r + IN, b: r.b - IN }; };
// 車室前角和擋風玻璃在高度 t 的位置；angle 0 是正前方，90 度是側面。line 是擋風玻璃中段的左右位置，-1 到 1
function corner(t, angle, side, inset = 0) {
  const r = row(t);
  const c = r.b * 0.34;
  const mid = (r.f + r.r) / 2;
  const [x, z] = [r.f - c + Math.cos(angle) * (c - inset), r.b - c + Math.sin(angle) * (c - inset)];
  const end = x > mid ? 0.13 * ((x - mid) / (r.f - mid)) ** 4 : 0;
  return [x - end * (z / r.b) ** 2, r.y, z * side];
}
function front(t, k) { const r = row(t); const z = (r.b - r.b * 0.34) * k; return [r.f - 0.13 * (z / r.b) ** 2, r.y, z]; }

// 車柱和車頂內襯，兩面都看得到
export function lining() {
  const [cloth, edge] = [0xa8a296, 0x85807a];
  const parts = [];
  for (const side of [-1, 1]) {
    const post = Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * 0.97; return [[0.98, 0], [1.42, 0], [1.42, 0.04], [0.98, 0.04]].map(([a, o]) => corner(t, a, side, o)); });
    parts.push([loft(post, { caps: false }), cloth]);
    // B 柱和車窗上緣
    const [b0, b1] = [row(0), row(0.97)];
    parts.push([loft([[b0, 0.97], [b1, 1]].map(([r, w]) => [[-0.5, 0], [-0.64, 0], [-0.64, 0.05], [-0.5, 0.05]].map(([x, o]) => [x, r.y, side * (r.b * w - o)])), { caps: false }), cloth]);
    parts.push([at(roundBox(0.16, 0.022, 0.028, 0.01, 2), -0.05, 1.372, side * 0.545), edge], [rod([0.0, 1.372, side * 0.545], [0.01, 1.4, side * 0.56], 0.008, 6), edge], [rod([-0.1, 1.372, side * 0.545], [-0.11, 1.4, side * 0.56], 0.008, 6), edge]); // 扶手
  }
  // 車頂：外圈往下折一道邊，再隨著車頂鼓起來
  const around = (r, k) => { const [cx, a] = [(top.f + top.r) / 2, (r.f - r.r) / 2 * k]; const b = r.b * k; const n = 48; return Array.from({ length: n }, (_, i) => { const q = (i / n) * Math.PI * 2; const p = (v) => Math.sign(v) * Math.abs(v) ** 0.42; const [u, w] = [p(Math.cos(q)), p(Math.sin(q))]; return [cx + (r.f + r.r - top.f - top.r) / 2 + u * a - (u > 0 ? 0.1 * u ** 4 * w * w : 0), r.y, w * b]; }); };
  const [e0, e1] = [row(0.9), row(0.98)];
  const rings = [around({ ...e0, y: e0.y + 0.012 }, 0.955), around(e0, 0.985), around(e1, 1), ...[[0.96, 0.3], [0.86, 0.6], [0.6, 0.85], [0.3, 0.95], [0.02, 1]].map(([k, h]) => around({ ...e1, y: e1.y + (crown - 0.02) * h }, k))];
  parts.push([loft(rings, { caps: false }), cloth]);
  // 遮陽板、閱讀燈
  for (const z of [-0.3, 0.3]) parts.push([at(roundBox(0.15, 0.016, 0.42, 0.007, 2), 0.13, 1.388, z, { rz: 0.16 }), 0xb7b1a5]);
  parts.push([at(roundBox(0.12, 0.02, 0.14, 0.008, 2), 0.02, 1.408, 0), edge], [at(roundBox(0.05, 0.008, 0.045, 0.003, 1), 0.02, 1.397, 0.035), 0xe8e6dc], [at(roundBox(0.05, 0.008, 0.045, 0.003, 1), 0.02, 1.397, -0.035), 0xe8e6dc]);
  return parts;
}

// 門板：上緣軟墊、布面、扶手、電動窗按鍵、門把和喇叭
export function doors() {
  // 門外後照鏡的外框也在這裡補一圈，鏡面才不會浮在殼外
  const parts = [];
  const [pad, panel, arm, black, metal] = [0x2b2e31, 0x746e63, 0x3a3d40, 0x141618, 0xb7bdc0];
  for (const z of [-1, 1]) {
    parts.push([at(roundBox(1.52, 0.07, 0.085, 0.03, 3), 0.1, 0.915, z * 0.762), pad], [at(roundBox(1.44, 0.2, 0.045, 0.018, 2), 0.1, 0.8, z * 0.785), pad], [at(roundBox(1.3, 0.17, 0.02, 0.009, 1), 0.06, 0.785, z * 0.762), panel], [at(roundBox(1.44, 0.34, 0.04, 0.018, 2), 0.1, 0.55, z * 0.79), black]);
    parts.push([at(roundBox(0.62, 0.05, 0.1, 0.022, 3), 0.0, 0.69, z * 0.728), arm], [at(roundBox(0.17, 0.014, 0.05, 0.005, 1), 0.2, 0.718, z * 0.722), black]);
    for (const x of [0.15, 0.2, 0.25]) parts.push([at(roundBox(0.03, 0.01, 0.016, 0.004, 1), x, 0.727, z * 0.722), metal]);
    parts.push([at(roundBox(0.11, 0.045, 0.02, 0.01, 2), 0.42, 0.815, z * 0.748), black], [at(roundBox(0.085, 0.016, 0.014, 0.006, 2), 0.42, 0.815, z * 0.738), metal]);
    parts.push([at(roundBox(0.045, 0.128, 0.212, 0.02, 3), 0.789, 1.02, z * 0.985), black], [at(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 24).rotateX(Math.PI / 2), 0.58, 0.55, z * 0.765), arm], [at(new THREE.TorusGeometry(0.076, 0.005, 6, 28), 0.58, 0.55, z * 0.758), 0x4d5256]);
  }
  return parts;
}

// 握方向盤的雙手和前臂。原點在方向盤中心，-x 朝駕駛
export function hands() {
  const [skin, sleeve, cuff] = [0xcf9f7f, 0x8fa9c0, 0xdfe7ec];
  const parts = [];
  const bone = (a, b, r, n = 10) => { const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]; const d = q.clone().sub(p); return new THREE.CapsuleGeometry(r, d.length(), 4, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); };
  const taper = (a, b, r0, r1) => { const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]; const d = q.clone().sub(p); return new THREE.CylinderGeometry(r1, r0, d.length(), 16).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); };
  for (const s of [-1, 1]) {
    const on = (a, r, x) => [x, Math.sin(a) * r, s * Math.cos(a) * r];
    // 手背在外側，四指繞過方向盤，拇指沿著盤緣
    parts.push([at(new THREE.SphereGeometry(1, 16, 12), ...on(0.2, 0.196, -0.018), { s: [0.031, 0.045, 0.024] }), skin]);
    for (let i = 0; i < 4; i++) { const a = 0.02 + i * 0.115; parts.push([bone(on(a, 0.2, -0.006), on(a, 0.186, 0.02), 0.0095, 8), skin], [bone(on(a, 0.186, 0.02), on(a, 0.158, 0.014), 0.0088, 8), skin]); }
    parts.push([bone(on(0.24, 0.185, -0.03), on(0.5, 0.166, -0.021), 0.0105, 8), skin]);
    const [wrist, elbow] = [[-0.06, 0.0, s * 0.208], [-0.34, -0.2, s * 0.275]];
    parts.push([bone(on(0.14, 0.196, -0.024), wrist, 0.022, 10), skin], [taper(wrist, [-0.13, -0.05, s * 0.225], 0.024, 0.03), skin], [taper([-0.125, -0.046, s * 0.224], elbow, 0.039, 0.052), sleeve], [taper([-0.118, -0.041, s * 0.222], [-0.145, -0.061, s * 0.229], 0.041, 0.042), cuff]);
  }
  return parts;
}

// 執業登記證：只有格式，沒有真人的資料
export const permit = () => canvasTexture(192, 256, (g) => {
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, 192, 256);
  g.fillStyle = '#1f5a8c'; g.fillRect(0, 0, 192, 46);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 27px "Noto Sans TC", sans-serif'; g.fillText('執業登記證', 96, 25);
  g.fillStyle = '#c9d6de'; g.fillRect(50, 58, 92, 110);
  g.fillStyle = '#6b7d88'; g.beginPath(); g.arc(96, 100, 23, 0, 7); g.fill(); g.beginPath(); g.ellipse(96, 166, 42, 36, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#2b3236'; g.font = '600 20px "Noto Sans TC", sans-serif'; g.fillText('臺南市 計程車', 96, 192);
  g.fillStyle = '#9aa4a8'; for (const [y, w] of [[212, 130], [228, 104]]) g.fillRect(96 - w / 2, y, w, 7);
}, false);

// ---------- 雨刷和雨滴 ----------
// 擋風玻璃攤平成平面：u 是左右（公尺），v 是沿著玻璃往上（公尺）
const LEAN = Math.hypot(low.f - top.f, top.y - low.y);
const SWEEP = { period: 1.35, from: 0.06, arc: 1.62, blades: [{ u: -0.6, v: 0.045, r0: 0.1, r1: 0.64 }, { u: 0.03, v: 0.045, r0: 0.1, r1: 0.6 }] };
export const wiperAngle = (time) => SWEEP.from + SWEEP.arc * (0.5 - 0.5 * Math.cos((time / SWEEP.period) * Math.PI * 2));

function pane() {
  const [rows, line] = [12, 14];
  const [pos, uv, index] = [[], [], []];
  const around = (t) => [...[1.0, 0.66, 0.33].map((a) => corner(t, a, -1)), ...Array.from({ length: line + 1 }, (_, i) => front(t, -1 + (2 * i) / line)), ...[0.33, 0.66, 1.0].map((a) => corner(t, a, 1))];
  const n = around(0).length;
  for (let i = 0; i <= rows; i++) { const t = (i / rows) * 0.95; for (const p of around(t)) { pos.push(...p); uv.push(p[2], t * LEAN); } }
  for (let i = 0; i < rows; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j; index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
const f = (v) => v.toFixed(4);
const dropFragment = /* glsl */`
uniform float time, dark;
varying vec2 q;
vec3 hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// 上一次雨刷經過是多久以前（x），是第幾次（y）。沒刷到的地方 x 是負的
vec2 wiped(vec2 p, vec4 b) {
  vec2 d = p - b.xy;
  float r = length(d);
  if (r < b.z || r > b.w || d.y < 0.0) return vec2(-1.0, 0.0);
  float k = (atan(d.y, d.x) - ${f(SWEEP.from)}) / ${f(SWEEP.arc)};
  if (k < 0.0 || k > 1.0) return vec2(-1.0, 0.0);
  float t1 = acos(1.0 - 2.0 * k) / 6.283185;
  float now = time / ${f(SWEEP.period)};
  float a = now - t1, c = now - 1.0 + t1;
  return fract(a) < fract(c) ? vec2(fract(a) * ${f(SWEEP.period)}, floor(a) * 2.0) : vec2(fract(c) * ${f(SWEEP.period)}, floor(c) * 2.0 + 1.0);
}
vec4 drops(vec2 p, float cell, vec2 w, float salt) {
  vec2 id = floor(p / cell);
  float own = w.x < 0.0 ? floor(time * 0.3 + hash(vec3(id, salt)).x) : w.y;
  vec3 h = hash(vec3(id, own + salt * 7.0));
  float age = w.x < 0.0 ? 1.0 : smoothstep(h.z * 1.3, h.z * 1.3 + 0.05, w.x);
  vec2 c = (id + 0.3 + h.xy * 0.4) * cell;
  float r = cell * (0.1 + 0.2 * h.y * h.x);
  vec2 n = (p - c) / r * vec2(1.0, 0.82);
  float d = length(n);
  float a = (1.0 - smoothstep(0.78, 1.0, d)) * age * step(h.x, 0.8);
  // 水滴裡的景是倒過來的：下緣亮、上緣暗
  float glow = smoothstep(0.75, -0.9, n.y) * 0.75 + smoothstep(0.35, 0.0, length(n - vec2(-0.3, 0.42))) * 0.9;
  return vec4(mix(vec3(0.16, 0.19, 0.21), vec3(0.86, 0.9, 0.92), min(1.0, glow)), a * (0.3 + 0.35 * d));
}
void main() {
  vec2 w = wiped(q, vec4(${f(SWEEP.blades[1].u)}, ${f(SWEEP.blades[1].v)}, ${f(SWEEP.blades[1].r0)}, ${f(SWEEP.blades[1].r1)}));
  vec2 v = wiped(q, vec4(${f(SWEEP.blades[0].u)}, ${f(SWEEP.blades[0].v)}, ${f(SWEEP.blades[0].r0)}, ${f(SWEEP.blades[0].r1)}));
  if (w.x < 0.0 || (v.x >= 0.0 && v.x < w.x)) w = v;
  vec4 a = drops(q, 0.034, w, 1.0);
  vec4 b = drops(q + 0.011, 0.017, w, 5.0);
  vec4 c = a.a > b.a ? a : b;
  c.a = max(c.a, w.x < 0.0 ? 0.05 : w.x * 0.02);
  if (c.a < 0.01) discard;
  gl_FragColor = vec4(c.rgb * (1.0 - dark * 0.72), c.a);
}`;

export function createWipers() {
  const group = new THREE.Group();
  const uniforms = { time: { value: 0 }, dark: { value: 0 } };
  const glass = new THREE.Mesh(pane(), new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: dropFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  glass.renderOrder = 10;
  group.add(glass);
  const up = new THREE.Vector3(top.f - low.f, top.y - low.y, 0).normalize();
  const flat = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), up, new THREE.Vector3(0, 0, 1).cross(up));
  const black = new THREE.MeshStandardMaterial({ color: 0x121416, roughness: 0.6 });
  const blades = SWEEP.blades.map((b) => {
    const plane = new THREE.Group();
    plane.quaternion.setFromRotationMatrix(flat);
    const r = row(0);
    plane.position.set(r.f + IN + 0.02 - 0.13 * (b.u / r.b) ** 2 + up.x * b.v, r.y + up.y * b.v, b.u);
    const arm = new THREE.Group();
    arm.add(new THREE.Mesh(roundBox(b.r1 - 0.14, 0.014, 0.012, 0.005, 1).translate((b.r1 - 0.14) / 2, 0, 0), black), new THREE.Mesh(roundBox(b.r1 - b.r0, 0.01, 0.022, 0.004, 1).translate((b.r0 + b.r1) / 2, 0.008, 0.01), black));
    plane.add(arm);
    group.add(plane);
    return arm;
  });
  return {
    group,
    update(dt, wet, dark) {
      group.visible = wet;
      if (!wet) return;
      uniforms.time.value = (uniforms.time.value + dt) % (SWEEP.period * 200);
      uniforms.dark.value = dark;
      for (const a of blades) a.rotation.z = wiperAngle(uniforms.time.value);
    },
  };
}
