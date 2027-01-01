// 幾個開過去一定要認得出來的景點：七股鹽山、井仔腳瓦盤鹽田、關子嶺水火同源、安平樹屋、四草綠色隧道。
// 位置和範圍來自 OpenStreetMap；高度、樓梯、石壁和牆的樣子是示意。只畫靠近的那幾個。
import * as THREE from 'three';
import { Obstacles, rect } from './collision.js';
import { canvasTexture, to3 } from './geometry.js';
import { apollo, BASIN, BRIDGE, bridge, DECK_M, god, gods, jets } from './palace.js';
import { at, fuse, rod } from './shapes.js';
import { hazy } from './tall.js';
import { seeded } from './textures.js';
import { parkTree, petalMaterial } from './trees.js';

const MOUND = [[-12848, 26007], [-12842, 26008], [-12835, 26005], [-12830, 26007], [-12822, 26006], [-12806, 25992], [-12797, 25979], [-12798, 25969], [-12801, 25967], [-12802, 25963], [-12797, 25961], [-12800, 25947], [-12803, 25944], [-12814, 25942], [-12825, 25941], [-12833, 25937], [-12840, 25929], [-12847, 25923], [-12854, 25922], [-12873, 25922], [-12884, 25926], [-12886, 25952], [-12886, 25962], [-12881, 25966], [-12880, 25977], [-12873, 25991], [-12861, 25996], [-12849, 25997]];
const PANS = [[-12092, 37700], [-12117, 37616], [-12110, 37614], [-12129, 37532], [-12069, 37518], [-12035, 37700]];
const SPRING = { x: 26638.5, y: 44669.5 }; // 火口朝北，對著馬路
const RUIN = { x: -6724, y: 9233, a: 1.35, l: 34, w: 15 };
// 四草的水道中線（在地圖的水面裡），兩岸的樹往水上靠攏；後面是停竹筏的地方和方向
export const CANAL = [[-9217, 10926], [-9211, 10916], [-9201, 10906], [-9201.5, 10893], [-9199, 10886.5], [-9186, 10885], [-9172, 10885.5]];
export const RAFTS = [[-9129, 10884, 0.1], [-9131, 10896, 0.3], [-9201.5, 10899, 1.6], [-9184, 10885, 0.05]];
const MOUND_M = 20; // 鹽山約六層樓高

const inside = ([x, y], p) => { let hit = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit; return hit; };
const edgeOf = ([x, y], p) => { let best = Infinity; for (let i = 0; i < p.length; i++) { const [a, b] = [p[i], p[(i + 1) % p.length]]; const d = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); best = Math.min(best, Math.hypot(a[0] + d[0] * t - x, a[1] + d[1] * t - y)); } return best; };
const near = (x, y, c, r) => Math.hypot(x - c.x, y - c.y) < r;
const ruinAt = (u, v) => [RUIN.x + Math.cos(RUIN.a) * u - Math.sin(RUIN.a) * v, RUIN.y + Math.sin(RUIN.a) * u + Math.cos(RUIN.a) * v];
// 這些地方不長樹和雜草
export const isWonder = (x, y) => near(x, y, SPRING, 12) || near(x, y, BASIN, 14) || (Math.abs(x + 12840) < 60 && Math.abs(y - 25965) < 60 && inside([x, y], MOUND)) || near(x, y, RUIN, 19) || (Math.abs(x + 12080) < 60 && Math.abs(y - 37615) < 110 && inside([x, y], PANS));

// 鹽山某一點的高度：離邊緣越遠越高，兩個山頭，表面有雨水沖出來的溝
const PEAKS = [[-12838, 25968, 1, 34], [-12860, 25948, 0.72, 24]];
export function moundHeight(x, y) {
  if (!inside([x, y], MOUND)) return 0;
  const edge = edgeOf([x, y], MOUND);
  const top = Math.max(...PEAKS.map(([px, py, k, r]) => k * Math.max(0, 1 - (Math.hypot(x - px, y - py) / r / 1.35) ** 1.25)));
  const a = Math.atan2(y - 25965, x + 12845);
  const gully = (Math.sin(a * 23 + Math.sin(x * 0.21) * 1.3) * 0.5 + Math.sin(a * 41 + y * 0.17) * 0.3) * 0.55;
  return Math.max(0, Math.min(edge * 0.95, MOUND_M * Math.max(top, 0.12)) + gully * Math.min(1, edge / 8) * Math.min(1, (1.05 - top) * 2.5));
}

function salt() {
  const [x0, y0, step] = [-12888, 25920, 2.5];
  const [nx, ny] = [Math.ceil(93 / step), Math.ceil(90 / step)];
  const g = new THREE.PlaneGeometry(1, 1, nx, ny);
  const p = g.attributes.position;
  const color = new Float32Array(p.count * 3);
  const random = seeded(41);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const n = j * (nx + 1) + i;
    const [x, y] = [x0 + i * step, y0 + (ny - j) * step];
    const h = moundHeight(x, y);
    // 外框外的點沉到地面下，山腳才會沿著真實外框，不會一格一格的
    p.setXYZ(n, x - x0, inside([x, y], MOUND) ? h : -Math.min(3, edgeOf([x, y], MOUND) * 0.95), -(y - y0));
    // 鹽粒帶灰褐色，越低越髒
    const a = Math.atan2(y - 25965, x + 12845);
    const wash = Math.max(0, Math.sin(a * 23 + Math.sin(x * 0.21) * 1.3)) * 0.1;
    const k = 0.74 + random() * 0.08 + Math.min(0.14, h * 0.009) - wash;
    color.set([k, k * 0.985, k * 0.95], n * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  // 沿著南坡往上的樓梯和扶手，山頂一座觀景平台
  const parts = [];
  const [from, to] = [[-12852, 25926], [-12838, 25966]];
  const dir = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const local = (x, y, h) => [x - x0, h, -(y - y0)];
  let last = null;
  for (let k = 0; k <= 46; k++) {
    const q = [from[0] + ((to[0] - from[0]) * k) / 46, from[1] + ((to[1] - from[1]) * k) / 46];
    const h = Math.max(0.1, moundHeight(...q), last ? last.h : 0) + 0.06;
    parts.push([at(new THREE.BoxGeometry(1.02, 0.24, 2.2), ...local(...q, h), { ry: dir }), 0x9a8d78]);
    if (k % 6 === 0) {
      const side = [1, -1].map((s) => local(q[0] - Math.sin(dir) * 1.15 * s, q[1] + Math.cos(dir) * 1.15 * s, h));
      for (const s of side) parts.push([rod(s, [s[0], s[1] + 1.05, s[2]], 0.04, 5), 0x6d5a44]);
      if (last?.side) side.forEach((s, i) => { const o = last.side[i]; parts.push([rod([o[0], o[1] + 1, o[2]], [s[0], s[1] + 1, s[2]], 0.035, 5), 0x6d5a44]); });
      last = { h, side };
    } else last = { ...last, h };
  }
  const top = Math.max(last.h, moundHeight(...to)) + 0.1;
  parts.push([at(new THREE.BoxGeometry(6, 0.3, 6), ...local(to[0] + 1, to[1] + 2.5, top)), 0x9a8d78]);
  for (let i = 0; i < 12; i++) { const s = Math.floor(i / 3), k = (i % 3) * 2 - 3; const [u, v] = [[k, -3], [3, k], [-k, 3], [-3, -k]][s]; const c = local(to[0] + 1 + u, to[1] + 2.5 + v, top); if (!(s === 0 && k < 1)) parts.push([rod(c, [c[0], c[1] + 1.2, c[2]], 0.04, 5), 0x6d5a44]); }
  for (const [a, b] of [[[3, -3], [3, 3]], [[3, 3], [-3, 3]], [[-3, 3], [-3, -3]]]) parts.push([rod(local(to[0] + 1 + a[0], to[1] + 2.5 + a[1], top + 1.15), local(to[0] + 1 + b[0], to[1] + 2.5 + b[1], top + 1.15), 0.035, 5), 0x6d5a44]);
  return { at: [x0, y0], hill: g, parts };
}

// 瓦盤：用缸片鋪底的小格子，格子之間是矮土埂，水淺淺一層，鹽堆成一排一排
const tiles = () => canvasTexture(512, 512, (g) => {
  const random = seeded(97);
  g.fillStyle = '#4f4a45'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1500; i++) {
    const [x, y, r, a] = [random() * 512, random() * 512, 7 + random() * 7, random() * 7];
    g.fillStyle = ['#6a4a3a', '#55423a', '#7a5a46', '#463c38', '#665a50', '#3f3a3a'][Math.floor(random() * 6)];
    g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(x + Math.cos(a + k * 1.257) * r * (0.7 + random() * 0.4), y + Math.sin(a + k * 1.257) * r * (0.7 + random() * 0.4)); g.fill();
  }
  const wash = g.createRadialGradient(200, 200, 30, 256, 256, 330); // 剛結晶的鹽和天空的反光
  wash.addColorStop(0, 'rgba(214,226,234,.34)'); wash.addColorStop(1, 'rgba(160,186,204,.12)');
  g.fillStyle = wash; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#a89c86'; g.lineWidth = 34; g.strokeRect(0, 0, 512, 512);
});
const PAN_M = 7;
function pans() {
  const [ox, oy] = [-12082, 37615];
  const u = Math.atan2(PANS[0][1] - PANS[5][1], PANS[0][0] - PANS[5][0]);
  const [c, s] = [Math.cos(u), Math.sin(u)];
  const shape = PANS.map(([x, y]) => [(x - ox) * c + (y - oy) * s, -(x - ox) * s + (y - oy) * c]);
  const g = new THREE.ShapeGeometry(new THREE.Shape(shape.map((q) => new THREE.Vector2(...q))));
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, g.attributes.position.getX(i) / PAN_M, g.attributes.position.getY(i) / PAN_M);
  g.rotateX(-Math.PI / 2);
  const heaps = [];
  const random = seeded(61);
  for (let a = -18; a <= 18; a++) for (let b = -18; b <= 18; b++) {
    const q = [(a + 0.5) * PAN_M, (b + 0.5) * PAN_M];
    if (!inside(q, shape) || edgeOf(q, shape) < 4 || (a + 40) % 3 === 2) continue;
    for (const d of [-1.6, 1.6]) heaps.push([q[0] + d, q[1] + (random() - 0.5) * 0.3, 0.8 + random() * 0.45]);
  }
  return { at: [ox, oy], turn: u, floor: g, heaps };
}

// 水火同源：一面石壁、一池泉水，石縫裡冒出火
function spring() {
  const random = seeded(29);
  const parts = [];
  for (let i = 0; i < 46; i++) {
    const a = -1.35 + (i % 23) * 0.123;
    const [r, h] = [3.5 + random() * 0.9 + (i > 22 ? 1 : 0), i > 22 ? 1.9 + random() * 1.5 : 0.4 + random() * 1.1];
    const g = new THREE.DodecahedronGeometry(0.75 + random() * 0.55, 0).scale(1, 0.85 + random() * 0.5, 1);
    parts.push([at(g, Math.cos(a) * r, h, Math.sin(a) * r, { ry: random() * 6, rz: random() * 6 }), [0xa39b8f, 0xb5ac9f, 0x8f887d, 0x7d766c][Math.floor(random() * 4)]]);
  }
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; parts.push([at(new THREE.DodecahedronGeometry(0.34, 0), Math.cos(a) * 2.5, 0.16, Math.sin(a) * 2.5, { ry: i }), 0xb8b1a5]); }
  const flames = Array.from({ length: 11 }, (_, i) => { const a = -0.75 + i * 0.15; return [Math.cos(a) * (2.75 + random() * 0.5), 0.35 + random() * 0.5, Math.sin(a) * (2.75 + random() * 0.5), 0.5 + random() * 0.5]; });
  return { parts, flames };
}
const flameMaterial = (time) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time },
  vertexShader: `uniform float time; varying vec2 vUv; varying float vSeed;
    void main() { vUv = uv; vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0); vSeed = fract(p.x * 3.7 + p.z * 5.1);
      float up = uv.y * uv.y; p.x += sin(time * 7.0 + vSeed * 40.0 + uv.y * 4.0) * 0.16 * up; p.z += cos(time * 6.0 + vSeed * 30.0 + uv.y * 5.0) * 0.16 * up; p.y += sin(time * 9.0 + vSeed * 20.0) * 0.12 * up;
      gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `uniform float time; varying vec2 vUv; varying float vSeed;
    void main() { float y = vUv.y; float w = (1.0 - y) * (0.34 + 0.1 * sin(y * 13.0 - time * 11.0 + vSeed * 30.0)) * smoothstep(0.0, 0.12, y + 0.05);
      float k = smoothstep(w, w * 0.25, abs(vUv.x - 0.5)); if (k < 0.02) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.2), vec3(1.0, 0.24, 0.04), smoothstep(0.1, 0.9, y)) * k * 1.5, k); }`,
});

// 安平樹屋：沒有屋頂的紅磚倉庫，老榕樹從裡面長出來，氣根爬滿牆面
const bricks = () => canvasTexture(256, 256, (g) => {
  const random = seeded(19);
  g.fillStyle = '#b9a48f'; g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { const v = Math.round(random() * 40); g.fillStyle = `rgb(${168 + v},${92 + v * 0.8},${70 + v * 0.7})`; g.fillRect(i * 32 + (j % 2) * 16 + 1, j * 16 + 1, 30, 14); }
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(60,70,40,${0.05 + random() * 0.12})`; g.fillRect(random() * 256, random() * 256, 8 + random() * 30, 30 + random() * 90); } // 青苔和水漬
});
const DOORS = [-12, -4, 4, 12];
function ruin() {
  const parts = [];
  const walls = [];
  const random = seeded(83);
  const wall = (x, y, z, l, h, w, ry = 0) => {
    const g = new THREE.BoxGeometry(l, h, w);
    const { uv, normal } = g.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (Math.abs(normal.getX(i)) > 0.5 ? w : l) / 2, uv.getY(i) * (Math.abs(normal.getY(i)) > 0.5 ? w : h) / 2);
    walls.push([at(g, x, y + h / 2, z, { ry }), [0xffffff, 0xf0e6de, 0xe2d6cc][Math.floor(random() * 3)]]);
  };
  const { l, w } = RUIN;
  for (const side of [1, -1]) {
    let from = -l / 2;
    for (const d of [...DOORS, null]) {
      const end = d === null ? l / 2 : d - 1;
      const h = 3.4 + random() * 1.3;
      wall((from + end) / 2, 0, (side * w) / 2, end - from, h, 0.45);
      if (d !== null) { wall(d, 2.3, (side * w) / 2, 2, 1.1 + random() * 0.8, 0.45); from = d + 1; }
    }
  }
  for (const end of [1, -1]) for (const s of [1, -1]) { wall((end * l) / 2, 0, s * (w / 4 + 0.6), w / 2 - 1.2, 4.2 + random(), 0.45, Math.PI / 2); }
  // 爬在牆上的氣根
  for (let i = 0; i < 90; i++) {
    const side = i % 2 ? 1 : -1;
    const x = (random() - 0.5) * l * 0.98;
    const z = side * (w / 2 + 0.26);
    const h = 3 + random() * 2;
    const x2 = x + (random() - 0.5) * 1.6;
    parts.push([rod([x, h, z], [(x + x2) / 2 + (random() - 0.5) * 0.5, h / 2, z + side * 0.05], 0.05 + random() * 0.05, 4), 0xb3a692], [rod([(x + x2) / 2, h / 2, z + side * 0.05], [x2, 0, z + side * (0.1 + random() * 0.5)], 0.06 + random() * 0.07, 4), 0xab9d88]);
  }
  const trees = [[-12, 1, 2], [-4, -2, 2.35], [5, 2, 2.2], [13, -1, 1.9], [0, 5, 1.7]];
  return { parts, walls, trees };
}

// 膠筏：一排塑膠管、兩排長椅、綠色的遮陽棚
function raft() {
  const parts = [];
  for (let i = 0; i < 9; i++) parts.push([rod([-4.6, 0.1, -1.2 + i * 0.3], [4.3, 0.1, -1.2 + i * 0.3], 0.13, 7), i % 2 ? 0xd7ddd6 : 0xc5cdc8], [rod([4.3, 0.1, -1.2 + i * 0.3], [5.2, 0.5, -1.2 + i * 0.3], 0.13, 7), 0x3f7a5a]);
  parts.push([at(new THREE.BoxGeometry(8.4, 0.05, 2.3), -0.2, 0.26, 0), 0x9a7a52]);
  for (const z of [-0.8, 0.8]) { parts.push([at(new THREE.BoxGeometry(6.6, 0.06, 0.4), 0, 0.66, z), 0xb98f5c]); for (const x of [-3, -1, 1, 3]) parts.push([at(new THREE.BoxGeometry(0.08, 0.4, 0.34), x, 0.46, z), 0x8d9497]); for (let k = 0; k < 7; k++) parts.push([at(new THREE.BoxGeometry(0.34, 0.42, 0.12), -2.8 + k * 0.93, 0.9, z * 1.18), 0xe8792b]); }
  for (const x of [-3.6, 0, 3.6]) for (const z of [-1.1, 1.1]) parts.push([rod([x, 0.2, z], [x, 2.25, z], 0.03, 5), 0xb8bec0]);
  for (const s of [1, -1]) parts.push([at(new THREE.BoxGeometry(7.8, 0.05, 1.36), 0, 2.4, s * 0.64, { rx: s * 0.24 }), 0x2f7f5c]);
  return parts;
}
// 兩岸每隔幾公尺一棵，往水道中間斜
export function canalTrees() {
  const random = seeded(97);
  const out = [];
  for (let i = 1; i < CANAL.length; i++) {
    const [a, b] = [CANAL[i - 1], CANAL[i]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    for (let s = 1.5; s < len; s += 4.2) for (const side of [1, -1]) { const d = 6.1 + random() * 0.9; out.push({ x: a[0] + u[0] * s - u[1] * d * side, y: a[1] + u[1] * s + u[0] * d * side, lean: [u[1] * side, -u[0] * side], size: 1.3 + random() * 0.4 }); }
  }
  return out.filter((t) => CANAL.every((a, i) => { if (!i) return true; const b = CANAL[i - 1]; const d = [b[0] - a[0], b[1] - a[1]]; const k = Math.max(0, Math.min(1, ((t.x - a[0]) * d[0] + (t.y - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); return Math.hypot(a[0] + d[0] * k - t.x, a[1] + d[1] * k - t.y) > 5.5; }));
}

export class Wonders {
  constructor(parent, { small = false, sight = 650 } = {}) {
    Object.assign(this, { parent, small, live: new Map(), time: { value: 0 }, sight });
    this.reach = { value: new THREE.Vector2(sight, small ? 1100 : 1800) };
    this.list = [
      { id: 'salt', x: -12845, y: 25965, r: small ? 1100 : 1800, make: () => this.#salt() },
      { id: 'pans', x: -12082, y: 37615, r: sight + 120, make: () => this.#pans() },
      { id: 'spring', ...SPRING, r: sight + 20, make: () => this.#spring() },
      { id: 'ruin', x: RUIN.x, y: RUIN.y, r: sight + 30, make: () => this.#ruin() },
    ];
    this.list.push({ id: 'olympus', x: -200, y: BRIDGE.y, r: sight + 60, make: () => this.#olympus() });
    this.list.push({ id: 'canal', x: -9170, y: 10895, r: sight, make: () => this.#canal() });
    // 會撞到的外框，依分塊分好
    this.walls = new Map();
    const add = (shape, kind) => { for (const key of new Set(shape.map(([x, y]) => `${Math.floor(x / 500)}_${Math.floor(y / 500)}`))) { if (!this.walls.has(key)) this.walls.set(key, new Obstacles()); this.walls.get(key).add(shape, { kind }); } };
    add(MOUND, 'hill');
    add(rect(BASIN.x, BASIN.y, 0, BASIN.r * 1.7, BASIN.r * 1.7), 'building');
    add(rect(SPRING.x, SPRING.y, 0, 9, 9), 'hill');
    add(rect(RUIN.x, RUIN.y, RUIN.a, RUIN.l + 0.6, RUIN.w + 0.6), 'building');
  }

  // 離得夠近才做，一次只做一個
  update(x, y, t) {
    this.time.value = t % 1000;
    for (const w of this.list) {
      const d = Math.hypot(w.x - x, w.y - y);
      const g = this.live.get(w.id);
      if (!g && d < w.r) { const made = w.make(); this.live.set(w.id, made); this.parent.add(made); return; }
      if (g && d > w.r + 150) { this.parent.remove(g); g.traverse((m) => { m.geometry?.dispose(); if (m.material?.map && !m.isInstancedMesh) m.material.map.dispose(); m.material?.dispose?.(); m.dispose?.(); }); this.live.delete(w.id); }
    }
  }

  #mesh(group, geometry, material, { cast = true } = {}) { const m = new THREE.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = true; group.add(m); return m; }
  #solid() { return new THREE.MeshLambertMaterial({ vertexColors: true }); }

  #salt() {
    const { at: [x, y], hill, parts } = salt();
    const group = new THREE.Group();
    group.position.set(...to3(x, y, 0));
    this.#mesh(group, hill, hazy(new THREE.MeshLambertMaterial({ vertexColors: true }), this.reach, false)).renderOrder = 1;
    this.#mesh(group, fuse(parts), hazy(this.#solid(), this.reach, false)).renderOrder = 1;
    return group;
  }

  #pans() {
    const { at: [x, y], turn, floor, heaps } = pans();
    const group = new THREE.Group();
    group.position.set(...to3(x, y, 0.06));
    group.rotation.y = turn;
    const m = this.#mesh(group, floor, new THREE.MeshStandardMaterial({ map: tiles(), roughness: 0.32, metalness: 0 }), { cast: false });
    m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; m.material.polygonOffsetUnits = -2;
    const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1.05, 0.95, this.small ? 8 : 12).translate(0, 0.46, 0), new THREE.MeshLambertMaterial({ color: 0xf6f4ef }), heaps.length);
    const pose = new THREE.Object3D();
    heaps.forEach(([u, v, s], i) => { pose.position.set(u, 0, -v); pose.scale.setScalar(s); pose.updateMatrix(); cones.setMatrixAt(i, pose.matrix); });
    cones.castShadow = !this.small;
    group.add(cones);
    return group;
  }

  #spring() {
    const { parts, flames } = spring();
    const group = new THREE.Group();
    group.position.set(...to3(SPRING.x, SPRING.y, 0));
    group.rotation.y = -Math.PI / 2 - 0.23;
    this.#mesh(group, fuse(parts), this.#solid());
    this.#mesh(group, new THREE.CircleGeometry(2.45, 20).rotateX(-Math.PI / 2).translate(0, 0.14, 0), new THREE.MeshStandardMaterial({ color: 0x5f6a62, roughness: 0.12 }), { cast: false });
    const fire = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 1.5, 1, 5).translate(0, 0.75, 0), flameMaterial(this.time), flames.length * 2);
    const pose = new THREE.Object3D();
    flames.forEach(([x, y, z, s], i) => [0, 1].forEach((k) => { pose.position.set(x, y, z); pose.rotation.y = k * 1.57 + i; pose.scale.setScalar(s); pose.updateMatrix(); fire.setMatrixAt(i * 2 + k, pose.matrix); }));
    fire.renderOrder = 3; fire.frustumCulled = false;
    group.add(fire);
    return group;
  }

  // 奇美博物館前的奧林帕斯橋、十二神像和阿波羅噴泉
  #olympus() {
    const middle = (BRIDGE.x0 + BRIDGE.x1) / 2;
    const group = new THREE.Group();
    group.position.set(...to3(middle, BRIDGE.y, 0));
    this.#mesh(group, bridge(), this.#solid()).position.y = DECK_M;
    const list = gods();
    const pose = new THREE.Object3D();
    for (let k = 0; k < 3; k++) {
      const mine = list.filter((g) => g.kind === k);
      const mesh = new THREE.InstancedMesh(god(k), this.#solid(), mine.length);
      mine.forEach((g, i) => { pose.position.set(...to3(g.x - middle, g.y - BRIDGE.y, 1.7 + DECK_M)); pose.rotation.set(0, g.face, 0); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); });
      mesh.castShadow = true; mesh.frustumCulled = false;
      group.add(mesh);
    }
    const spring = new THREE.Group();
    spring.position.set(...to3(BASIN.x - middle, BASIN.y - BRIDGE.y, 0));
    this.#mesh(spring, apollo(), this.#solid());
    this.#mesh(spring, new THREE.CircleGeometry(BASIN.r, 40).rotateX(-Math.PI / 2).translate(0, 0.38, 0), new THREE.MeshStandardMaterial({ color: 0x4d8496, roughness: 0.1 }), { cast: false });
    spring.add(jets(this.time, this.small));
    group.add(spring);
    return group;
  }

  #canal() {
    const [cx, cy] = [-9170, 10895];
    const group = new THREE.Group();
    group.position.set(...to3(cx, cy, 0));
    const boats = new THREE.InstancedMesh(fuse(raft()), this.#solid(), RAFTS.length);
    const pose = new THREE.Object3D();
    RAFTS.forEach(([x, y, a], i) => { pose.position.set(...to3(x - cx, y - cy, 0)); pose.rotation.set(0, a, 0); pose.updateMatrix(); boats.setMatrixAt(i, pose.matrix); });
    const list = canalTrees();
    const trees = new THREE.InstancedMesh(parkTree('banyan'), petalMaterial(), list.length);
    const up = new THREE.Vector3(0, 1, 0);
    list.forEach((t, i) => {
      pose.position.set(...to3(t.x - cx, t.y - cy, -0.1));
      pose.quaternion.setFromUnitVectors(up, new THREE.Vector3(...to3(t.lean[0] * 0.5, t.lean[1] * 0.5, 1)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(up, i * 2.1));
      pose.scale.setScalar(t.size); pose.updateMatrix(); trees.setMatrixAt(i, pose.matrix);
    });
    for (const m of [boats, trees]) { m.castShadow = !this.small; m.frustumCulled = false; group.add(m); }
    return group;
  }

  #ruin() {
    const { parts, walls, trees } = ruin();
    const group = new THREE.Group();
    group.position.set(...to3(RUIN.x, RUIN.y, 0));
    group.rotation.y = RUIN.a;
    this.#mesh(group, fuse(walls, { uv: true }), new THREE.MeshLambertMaterial({ vertexColors: true, map: bricks() }));
    this.#mesh(group, fuse(parts), this.#solid());
    const mesh = new THREE.InstancedMesh(parkTree('banyan'), petalMaterial(), trees.length);
    const pose = new THREE.Object3D();
    trees.forEach(([u, v, s], i) => { pose.position.set(u, 0, -v); pose.rotation.y = i * 1.9; pose.scale.setScalar(s); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); });
    mesh.castShadow = true;
    group.add(mesh);
    return group;
  }
}
// 鹽山園區的商店實際上是平房，地圖沒有樓高資料，推定的三四層樓會把鹽山擋住
export function lowShops(buildings) {
  for (const b of buildings) { const [x, y] = Array.isArray(b.p[0]) ? b.p[0] : b.p; if (x > -13100 && x < -12835 && y > 25885 && y < 26115) b.v = 1; }
}
export const WONDER_SPOTS = { MOUND, PANS, SPRING, RUIN: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ruinAt((u * RUIN.l) / 2, (v * RUIN.w) / 2)) };
