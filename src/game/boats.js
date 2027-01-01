// 漁港裡的船：塑膠管筏、小漁船、大漁船和遊艇。港的範圍是真實資料，船的位置和樣子是示意（見 scripts/build-boats.mjs）。
import * as THREE from 'three';
import { at, fuse, rod } from './shapes.js';
import { seeded } from './textures.js';

const box = (w, h, d, x, y, z) => at(new THREE.BoxGeometry(w, h, d), x, y, z);

// 船身：從船尾到船頭切成幾段，水線以下窄、甲板寬，船頭往上翹。回傳 [幾何, 顏色] 的清單和各處的甲板高度
function hull({ L, W, H, rise, colors }) {
  const N = 9;
  const half = (t) => (W / 2) * (t < 0.55 ? 0.88 + 0.12 * (t / 0.55) : Math.max(0.03, 1 - ((t - 0.55) / 0.45) ** 2.1));
  const top = (t) => H * (1 + 0.1 * (1 - t) ** 3) + rise * t ** 3;
  const point = (t, k) => { // k：0 水底、1 水線上的色帶、2 船舷
    const lean = Math.max(0, t - 0.7) * 0.55;
    const [h, w, back] = [[-0.3, 0.7, 2.2 * lean], [0.34, 0.86, 1.2 * lean], [top(t), 1, 0]][k];
    return [-L / 2 + L * t - back, h, half(t) * w];
  };
  const strip = (rows) => {
    const pos = [];
    for (const [a, b, c, d] of rows) pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  };
  const flip = ([x, y, z]) => [x, y, -z];
  const band = (k) => { const rows = []; for (let i = 0; i < N; i++) { const q = [point(i / N, k), point((i + 1) / N, k), point((i + 1) / N, k + 1), point(i / N, k + 1)]; rows.push(q, q.map(flip).reverse()); } const s = [point(0, k), point(0, k + 1)]; rows.push([flip(s[0]), s[0], s[1], flip(s[1])]); return strip(rows); };
  const floor = [];
  const low = (t) => { const [x, y, z] = point(t, 2); return [x, y - 0.42, z * 0.97]; };
  for (let i = 0; i < N; i++) { const [a, b] = [low(i / N), low((i + 1) / N)]; floor.push([a, b, flip(b), flip(a)]); }
  const rim = [];
  for (let i = 0; i < N; i++) for (const side of [(p) => p, flip]) rim.push([rod(side(point(i / N, 2)), side(point((i + 1) / N, 2)), 0.06, 4), colors.rim]);
  return { parts: [[band(0), colors.low], [band(1), colors.side], [strip(floor), colors.deck], ...rim], deck: (t) => top(t) - 0.42, point };
}

// 駕駛艙：白色的箱子、一圈深色窗戶、比較寬的頂
function cabin(x, y, w, h, d, trim = 0x3f7fa8) {
  return [[box(w, h, d, x, y + h / 2, 0), 0xe9e8e2], [box(w + 0.05, h * 0.32, d * 0.86, x, y + h * 0.68, 0), 0x22313b], [box(w * 0.8, h * 0.32, d + 0.05, x, y + h * 0.68, 0), 0x22313b], [box(w + 0.45, 0.12, d + 0.35, x, y + h + 0.05, 0), trim]];
}
const tyre = (x, y, z) => [at(new THREE.TorusGeometry(0.27, 0.1, 5, 10), x, y, z), 0x24211f];

const MODELS = {
  // 塑膠管筏：一排藍灰色的管子，前端往上彎，中間一頂小棚子，船尾一具馬達
  raft() {
    const parts = [];
    for (let i = 0; i < 9; i++) {
      const z = (i - 4) * 0.275;
      parts.push([rod([-4.4, 0.16, z], [2.5, 0.16, z], 0.135, 7), i % 2 ? 0x86a9b8 : 0x93b3bf], [rod([2.5, 0.16, z], [3.7, 0.5, z], 0.135, 7), 0x8dafbc], [rod([3.7, 0.5, z], [4.4, 1.05, z], 0.13, 7), 0x9ab9c3]);
    }
    for (const x of [-3.9, -1.3, 1.4, 3.6]) parts.push([box(0.14, 0.14, 2.5, x, x > 3 ? 0.66 : 0.36, 0), 0x6e6a60]);
    parts.push([box(4.2, 0.06, 1.9, -1.2, 0.42, 0), 0x8b7355]);
    for (const [x, z] of [[-2.3, -0.85], [-2.3, 0.85], [-0.3, -0.85], [-0.3, 0.85]]) parts.push([rod([x, 0.4, z], [x, 2.25, z], 0.035, 5), 0xb9bdbb]);
    parts.push([box(2.5, 0.07, 2.1, -1.3, 2.28, 0), 0x3d7f93], [box(0.55, 0.75, 0.5, -1.9, 0.8, 0), 0xe2dfd4]);
    parts.push([box(0.45, 0.6, 0.35, -4.45, 0.95, 0), 0x2c3338], [rod([-4.5, 0.7, 0], [-4.6, -0.25, 0], 0.06, 5), 0x3a4146]);
    for (const [x, z, c] of [[0.8, -0.6, 0xd9782f], [1.15, -0.3, 0xd9782f], [0.95, 0.5, 0xe0ded2]]) parts.push([at(new THREE.SphereGeometry(0.2, 8, 6), x, 0.56, z), c]);
    parts.push([box(0.8, 0.4, 0.55, 1.9, 0.56, 0.35), 0x3f6f9f], [box(1, 0.26, 0.8, 2, 0.5, -0.5), 0x4f7f63]);
    return parts;
  },
  fish() {
    const { parts, deck, point } = hull({ L: 14, W: 3.9, H: 1.35, rise: 1.15, colors: { low: 0x8c3b30, side: 0xe6e7e2, deck: 0x5d8fa3, rim: 0x2f78a5 } });
    const y = deck(0.35);
    parts.push(...cabin(-2.2, y, 3, 2.15, 2.3));
    parts.push([rod([-1.5, y + 2.2, 0], [-1.5, y + 5, 0], 0.06, 6), 0xd9d8cf], [rod([-1.5, y + 4.3, -0.8], [-1.5, y + 4.3, 0.8], 0.035, 5), 0xd9d8cf], [rod([-1.5, y + 4.7, 0], [5.4, deck(0.9) + 1.1, 0], 0.02, 3), 0x3b3b38]);
    // 集魚燈
    for (let i = 0; i < 6; i++) { const t = (i + 0.7) / 7; parts.push([at(new THREE.SphereGeometry(0.13, 7, 5), -1.5 + 6.9 * t, y + 4.7 + (deck(0.9) + 1.1 - y - 4.7) * t - 0.16, 0), 0xf4efd8]); }
    parts.push([at(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 10), 2, y + 0.55, 0, 0), 0x55605f], [box(1.3, 0.5, 1, 0.6, y + 0.25, 0.6), 0x3f6f9f], [box(1.1, 0.45, 0.9, 3.4, deck(0.74) + 0.22, 0), 0x5f8a5a], [box(1.3, 0.55, 1.8, -5.3, y + 0.28, 0), 0xd1cdbf]);
    for (const t of [0.2, 0.42, 0.62]) for (const s of [1, -1]) { const p = point(t, 2); parts.push(tyre(p[0], 0.85, s * (p[2] * 0.96 + 0.08))); }
    return parts;
  },
  big() {
    const { parts, deck, point } = hull({ L: 23, W: 5.8, H: 2.1, rise: 2, colors: { low: 0x7d352c, side: 0x3f7396, deck: 0x7b6a55, rim: 0xe5e4dc } });
    const y = deck(0.3);
    parts.push(...cabin(-4.5, y, 6, 2.4, 3.9, 0xe5e4dc), ...cabin(-3.7, y + 2.5, 3.2, 2.1, 3.1, 0x3f7396));
    parts.push([at(new THREE.CylinderGeometry(0.34, 0.4, 1.7, 9), -6.5, y + 3.3, 0), 0xc24a34]);
    for (const [x, h] of [[-3.2, 9], [4.6, 7.5]]) parts.push([rod([x, x < 0 ? y + 4.6 : deck(0.7), 0], [x, y + h, 0], 0.1, 6), 0xdfddd2], [rod([x, y + h - 0.9, -1.4], [x, y + h - 0.9, 1.4], 0.05, 5), 0xdfddd2]);
    parts.push([rod([4.6, deck(0.7) + 1.2, 0], [0.2, y + 5, 0], 0.08, 5), 0xd8b24a]);
    for (const s of [-1, 1]) { parts.push([rod([-3.2, y + 7.6, s * 1.1], [4.6, y + 6.4, s * 1.1], 0.025, 3), 0x3b3b38]); for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; parts.push([at(new THREE.SphereGeometry(0.19, 7, 5), -3.2 + 7.8 * t, y + 7.6 - 1.2 * t - 0.24, s * 1.1), 0xf4efd8]); } }
    parts.push([at(new THREE.CylinderGeometry(0.75, 0.75, 2.2, 12).rotateX(Math.PI / 2), 1.8, y + 0.85, 0), 0x47705c], [box(2, 0.8, 1.6, 6.3, deck(0.77) + 0.4, 0), 0x6d7a78], [box(1.8, 0.7, 2.6, -9.3, y + 0.35, 0), 0xcfcabb]);
    for (const t of [0.15, 0.32, 0.5, 0.66]) for (const s of [1, -1]) { const p = point(t, 2); parts.push([at(new THREE.TorusGeometry(0.4, 0.14, 5, 10), p[0], 1.25, s * (p[2] * 0.95 + 0.12)), 0x24211f]); }
    return parts;
  },
  yacht() {
    const { parts, deck } = hull({ L: 13, W: 4, H: 1.5, rise: 0.55, colors: { low: 0x27415c, side: 0xf1f1ec, deck: 0xc9ab80, rim: 0xf1f1ec } });
    const y = deck(0.4);
    parts.push([box(5.4, 1, 2.7, -0.4, y + 0.7, 0), 0xf3f3ef], [box(5.5, 0.42, 2.76, -0.3, y + 0.82, 0), 0x1f2a33], [box(3.2, 0.9, 2.2, -1.2, y + 1.6, 0), 0xf3f3ef], [box(3.3, 0.4, 2.26, -1, y + 1.68, 0), 0x1f2a33], [box(3.9, 0.1, 2.6, -1.5, y + 2.1, 0), 0xf3f3ef]);
    parts.push([rod([-0.6, y + 2.1, 0], [-0.6, y + 3.6, 0], 0.04, 5), 0xd0d3d4]);
    for (const s of [-1, 1]) parts.push([rod([2.4, deck(0.68) + 0.95, s * 1.35], [5.6, deck(0.93) + 0.95, s * 0.35], 0.025, 4), 0xc7ccce]);
    return parts;
  },
};
export const BOATS = Object.keys(MODELS);
export const boatShape = (kind) => fuse(MODELS[kind]());

const CELL = 250;
export class Boats {
  constructor(object, { small = false } = {}) {
    this.object = object;
    this.small = small;
    this.reach = small ? 260 : 480;
    this.cells = new Map();
    this.clock = { value: 0 };
  }

  set(list) {
    for (const [x, y, heading, kind, tone] of list) { const k = `${Math.floor(x / CELL)}_${Math.floor(y / CELL)}`; if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push({ x, y, heading, kind, tone }); }
    this.at = null;
  }

  // 開到港邊才做模型，其他地方不佔記憶體
  #prepare() {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    // 船隨著水輕輕起伏，每艘的節奏不一樣
    material.onBeforeCompile = (s) => {
      s.uniforms.boatClock = this.clock;
      s.vertexShader = `uniform float boatClock;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        float beat = boatClock * 1.1 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.3;
        transformed.y += sin(beat) * 0.05 + transformed.z * sin(beat * 0.83) * 0.018 + transformed.x * sin(beat * 0.61) * 0.006;`);
    };
    material.customProgramCacheKey = () => 'boats';
    const caps = this.small ? { raft: 40, fish: 40, big: 16, yacht: 24 } : { raft: 110, fish: 110, big: 50, yacht: 50 };
    this.meshes = Object.fromEntries(BOATS.map((kind) => {
      const m = new THREE.InstancedMesh(boatShape(kind), material, caps[kind]);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = !this.small;
      m.receiveShadow = true;
      m.setColorAt(0, new THREE.Color(1, 1, 1));
      this.object.add(m);
      return [kind, m];
    }));
  }

  update(x, y, t) {
    this.clock.value = t % 3600;
    if (this.at && Math.hypot(x - this.at[0], y - this.at[1]) < 15) return;
    this.at = [x, y];
    const near = {};
    const c = (v) => Math.floor(v / CELL);
    for (let i = c(x - this.reach); i <= c(x + this.reach); i++) for (let j = c(y - this.reach); j <= c(y + this.reach); j++) for (const b of this.cells.get(`${i}_${j}`) ?? []) { const d = Math.hypot(b.x - x, b.y - y); if (d < this.reach) (near[b.kind] ??= []).push([d, b]); }
    if (!this.meshes) { if (!Object.keys(near).length) return; this.#prepare(); }
    const pose = new THREE.Object3D();
    const tint = new THREE.Color();
    for (const [kind, mesh] of Object.entries(this.meshes)) {
      const list = (near[kind] ?? []).sort((a, b) => a[0] - b[0]).slice(0, mesh.instanceMatrix.count);
      for (const [n, [, b]] of list.entries()) {
        pose.position.set(b.x, 0, -b.y);
        pose.rotation.y = b.heading;
        pose.scale.setScalar(0.94 + b.tone * 0.1);
        pose.updateMatrix();
        mesh.setMatrixAt(n, pose.matrix);
        // 新舊不同：有的偏白、有的曬得發黃、有的偏藍
        mesh.setColorAt(n, tint.setHSL([0.1, 0.56, 0.08][Math.floor(b.tone * 97) % 3], 0.28, 0.68 + b.tone * 0.27));
      }
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }
}
