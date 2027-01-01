// 國道、快速道路和匝道：只當景物，不能開上去。資料由 scripts/build-freeway.mjs 產生。
import * as THREE from 'three';
import { to3 } from './geometry.js';

const LIFT = 0.024; // 比平面道路低一點，接在一起時以平面道路為準

// 一段的每個點
export function points(seg) {
  const out = [];
  for (let i = 0; i + 5 < seg.p.length; i += 6) { const [x, y, z, a, l, r] = seg.p.slice(i, i + 6); out.push({ x, y, z, n: [Math.cos(a), Math.sin(a)], toe: [l, r] }); }
  return out;
}
// 分塊裡國道佔掉的地方，給作物、電線桿避開
export function corridor(tile) {
  const out = [];
  for (const s of tile?.s ?? []) { const p = points(s); for (let i = 1; i < p.length; i++) out.push({ a: [p[i - 1].x, p[i - 1].y], b: [p[i].x, p[i].y], half: s.h, wide: s.h + Math.max(...p[i - 1].toe, ...p[i].toe), z: (p[i - 1].z + p[i].z) / 2 }); }
  return out;
}
// 橋側的路名和交流道門架上的名稱，交給路牌一起畫
export function freewaySigns(tile) {
  const out = [];
  for (const [x, y, z, a, wide, text] of tile?.n ?? []) out.push({ kind: 'plaque', p: [x, y, z], heading: a, text: `plain1:${text}`, wide, rank: 0 });
  for (const [x, y, z, a, , text] of tile?.g ?? []) out.push({ kind: 'plaque', p: [x - Math.cos(a) * 0.3, y - Math.sin(a) * 0.3, z + 6.3], heading: a + Math.PI, text: `plain3:${text}`, wide: 6, rank: 0 });
  return out;
}

// 收集三角形。同一種材質合成一個網格
class Mesher {
  constructor(origin) { Object.assign(this, { origin, pos: [], normal: [], color: [] }); }
  quad(a, b, c, d, n, color) {
    for (const p of [a, b, c, a, c, d]) { this.pos.push(p[0] - this.origin[0], p[2], -(p[1] - this.origin[1])); this.normal.push(n[0], n[2], -n[1]); if (color) this.color.push(color.r, color.g, color.b); }
  }
  // 中心、長寬高的半徑、朝向
  box([x, y, z], [l, w, h], a, color) {
    const [u, v] = [[Math.cos(a), Math.sin(a)], [-Math.sin(a), Math.cos(a)]];
    const P = (i, j, k) => [x + u[0] * l * i + v[0] * w * j, y + u[1] * l * i + v[1] * w * j, z + h * k];
    this.quad(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), [...u, 0], color);
    this.quad(P(-1, 1, -1), P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), [-u[0], -u[1], 0], color);
    this.quad(P(1, 1, -1), P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), [...v, 0], color);
    this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [-v[0], -v[1], 0], color);
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), [0, 0, 1], color);
    this.quad(P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), P(-1, -1, -1), [0, 0, -1], color);
  }
  mesh(material, { cast = false, receive = true } = {}) {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    if (this.color.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    const m = new THREE.Mesh(g, material);
    m.position.set(...to3(...this.origin));
    Object.assign(m, { castShadow: cast, receiveShadow: receive });
    return m;
  }
}
const [RED, WHITE] = [new THREE.Color(0xc4261d), new THREE.Color(0xf1f0ea)];

export class Freeway {
  constructor(parent, data, looks, { small = false, sight = 600, size = 500 } = {}) {
    Object.assign(this, { parent, data, looks, small, sight, size, built: new Map(), at: null, pending: [] });
    this.steel = new THREE.MeshStandardMaterial({ color: 0xa9b0b2, roughness: 0.45, metalness: 0.55, side: THREE.DoubleSide });
    this.block = new THREE.MeshLambertMaterial({ vertexColors: true });
    const inst = (cap) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), new THREE.MeshLambertMaterial({ color: 0xaaaba4 }), cap); Object.assign(m, { count: 0, frustumCulled: false, castShadow: !small, receiveShadow: true }); parent.add(m); return m; };
    this.columns = inst(small ? 70 : 220);
    this.beams = inst(small ? 40 : 130);
    // 行車路徑分到 250 公尺的方格，每幀只看附近
    this.lanes = data.runs.map((r) => {
      const at = [0];
      for (let i = 3; i < r.p.length; i += 3) at.push(at.at(-1) + Math.hypot(r.p[i] - r.p[i - 3], r.p[i + 1] - r.p[i - 2]));
      return { ...r, at };
    });
    this.grid = new Map();
    this.lanes.forEach((r, k) => r.at.forEach((_, i) => { const c = `${Math.floor(r.p[i * 3] / 250)}_${Math.floor(r.p[i * 3 + 1] / 250)}`; if (!this.grid.has(c)) this.grid.set(c, []); this.grid.get(c).push([k, i]); }));
    this.pool = new Map();
  }

  get settled() { return this.at !== null && !this.pending.length; }

  update(x, y) {
    if (!this.at || Math.hypot(x - this.at[0], y - this.at[1]) > 25) {
      this.at = [x, y];
      const { size } = this;
      const reach = this.sight + 40;
      const far = (k) => { const [i, j] = k.split('_').map(Number); return Math.hypot(Math.max(i * size - x, 0, x - (i + 1) * size), Math.max(j * size - y, 0, y - (j + 1) * size)); };
      const c = (v) => Math.floor(v / size);
      const piers = [];
      this.pending = [];
      for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) {
        const key = `${i}_${j}`;
        const tile = this.data.tiles[key];
        if (!tile || far(key) > reach) continue;
        if (!this.built.has(key)) this.pending.push([far(key), key]);
        for (const p of tile.p ?? []) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < this.sight) piers.push([d, p]); }
      }
      this.pending.sort((a, b) => b[0] - a[0]);
      for (const [key, g] of this.built) if (far(key) > reach + 250) { g.removeFromParent(); g.traverse((m) => m.geometry?.dispose()); this.built.delete(key); }
      this.#piers(piers);
    }
    // 一幀只建一塊，開車才不會頓
    const next = this.pending.pop();
    if (next) this.built.set(next[1], this.#build(next[1]));
  }

  #piers(list) {
    list.sort((a, b) => a[0] - b[0]);
    const pose = new THREE.Object3D();
    let [n, m] = [0, 0];
    const put = (mesh, i, x, y, z, a, sx, sy, sz) => { pose.position.set(...to3(x, y, z)); pose.rotation.y = a; pose.scale.set(sx, sy, sz); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); };
    for (const [, [x, y, z, a, half, feet]] of list) {
      if (n + feet > this.columns.instanceMatrix.count || m >= this.beams.instanceMatrix.count) break;
      const low = z - 1.15;
      for (const o of feet > 1 ? [-half * 0.55, half * 0.55] : [0]) put(this.columns, n++, x - Math.sin(a) * o, y + Math.cos(a) * o, low - 0.7, a, 1.3, low, 1.3);
      put(this.beams, m++, x, y, low, a, 1.5, 0.95, half * 1.7);
    }
    for (const [mesh, count] of [[this.columns, n], [this.beams, m]]) { mesh.count = count; mesh.instanceMatrix.needsUpdate = true; }
  }

  #build(key) {
    const tile = this.data.tiles[key];
    const origin = key.split('_').map((v) => (Number(v) + 0.5) * this.size);
    const [road, paint, concrete, steel, grass, blocks] = Array.from({ length: 6 }, () => new Mesher(origin));
    const UP = [0, 0, 1];
    for (const s of tile.s) {
      const p = points(s);
      const P = (v, o, h) => [v.x + v.n[0] * o, v.y + v.n[1] * o, v.z + h];
      let along = 0;
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1], p[i]];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const flag = s.f[i - 1];
        const strip = (to, l, r, h) => to.quad(P(a, r, h), P(b, r, h), P(b, l, h), P(a, l, h), UP);
        strip(road, s.h, -s.h, LIFT);
        // 標線：兩側實線、車道虛線
        const lane = s.l * 1.8;
        for (const o of [lane, -lane]) strip(paint, o + 0.08, o - 0.08, LIFT + 0.016);
        for (let k = 1; k < s.l; k++) {
          const o = k * 3.6 - lane;
          for (let d = Math.ceil(along / 10) * 10 - along; d + 4 < len; d += 10) { const mix = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, n: a.n }); const [u, v] = [mix(d / len), mix((d + 4) / len)]; paint.quad(P(u, o - 0.07, LIFT + 0.016), P(v, o - 0.07, LIFT + 0.016), P(v, o + 0.07, LIFT + 0.016), P(u, o + 0.07, LIFT + 0.016), UP); }
        }
        along += len;
        const deck = flag & 4;
        [1, -1].forEach((side, k) => {
          const e = s.h * side;
          const out = [a.n[0] * side, a.n[1] * side, 0];
          const back = [-out[0], -out[1], 0];
          const fence = flag & (1 << k);
          if (deck) {
            // 橋側和水泥護欄
            const high = fence ? 0.95 : 0;
            concrete.quad(P(a, e, -1.15), P(b, e, -1.15), P(b, e, high), P(a, e, high), out);
            if (fence) { const q = e - side * 0.25; concrete.quad(P(a, q, 0), P(b, q, 0), P(b, q, high), P(a, q, high), back); concrete.quad(P(a, q, high), P(b, q, high), P(b, e, high), P(a, e, high), UP); }
          } else {
            if (a.z > 0.06 || b.z > 0.06) {
              const foot = (v) => [v.x + v.n[0] * (e + side * v.toe[k]), v.y + v.n[1] * (e + side * v.toe[k]), -0.05];
              const steep = Math.min(a.toe[k], b.toe[k]) < Math.max(a.z, b.z) * 0.7;
              (steep ? concrete : grass).quad(foot(a), foot(b), P(b, e, LIFT), P(a, e, LIFT), steep ? out : [out[0] * 0.5, out[1] * 0.5, 0.86]);
            }
            if (fence) {
              const q = e - side * 0.35;
              steel.quad(P(a, q, 0.42), P(b, q, 0.42), P(b, q, 0.76), P(a, q, 0.76), back);
              if (!this.small) for (let d = 2; d < len; d += 4) { const t = d / len; steel.box([a.x + (b.x - a.x) * t + a.n[0] * (q + side * 0.08), a.y + (b.y - a.y) * t + a.n[1] * (q + side * 0.08), a.z + (b.z - a.z) * t + 0.35], [0.05, 0.05, 0.38], 0); }
            }
          }
        });
        if (deck) concrete.quad(P(a, s.h, -1.15), P(b, s.h, -1.15), P(b, -s.h, -1.15), P(a, -s.h, -1.15), [0, 0, -1]);
      }
    }
    for (const [x, y, z, a, half] of tile.g ?? []) {
      const side = [-Math.sin(a), Math.cos(a)];
      for (const o of [half + 0.3, -half - 0.3]) steel.box([x + side[0] * o, y + side[1] * o, z + 3.4], [0.16, 0.16, 3.5], a);
      for (const h of [5.7, 6.9]) steel.box([x, y, z + h], [0.1, half + 0.3, 0.1], a);
    }
    for (const [x, y, z, a, half] of tile.x ?? []) {
      const n = Math.max(2, Math.round(half / 0.9));
      for (let i = 0; i < n; i++) { const o = ((i + 0.5) / n) * 2 * half - half; const q = [x - Math.sin(a) * o, y + Math.cos(a) * o]; const c = i % 2 ? WHITE : RED; blocks.box([...q, z + 0.14], [0.3, half / n - 0.04, 0.16], a, c); blocks.box([...q, z + 0.6], [0.13, half / n - 0.04, 0.34], a, c); }
    }
    const group = new THREE.Group();
    const { looks } = this;
    for (const m of [road.mesh(looks.asphalt), paint.mesh(looks.white), concrete.mesh(looks.concrete, { cast: true, receive: false }), steel.mesh(this.steel, { cast: !this.small }), grass.mesh(looks.green), blocks.mesh(this.block, { cast: !this.small })]) if (m) group.add(m);
    this.parent.add(group);
    return group;
  }

  // 在國道上跑的車。位置只由時間決定，不和玩家互動
  cars(x, y, t, max) {
    const reach = Math.min(this.sight * 0.75, 420);
    const c = (v) => Math.floor(v / 250);
    const span = new Map();
    for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) for (const [k, n] of this.grid.get(`${i}_${j}`) ?? []) { const s = span.get(k); if (!s) span.set(k, [n, n]); else { s[0] = Math.min(s[0], n); s[1] = Math.max(s[1], n); } }
    const out = [];
    for (const [k, [from, to]] of span) {
      const r = this.lanes[k];
      if (to - from > 120) continue;
      for (let lane = 0; lane < r.l; lane++) {
        const speed = 27 - lane * 2.4;
        const gap = 95;
        let i = Math.max(1, from);
        for (let n = Math.ceil((r.at[from] - speed * t) / gap); ; n++) {
          const rand = Math.abs(Math.sin(n * 127.1 + k * 311.7 + lane * 74.7) * 43758.5453) % 1;
          const s = n * gap + rand * 60 + speed * t;
          if (s > r.at[to]) break;
          if (s < r.at[from] || rand < 0.25) continue;
          while (i < to && r.at[i] < s) i++;
          const f = (s - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1);
          const [ax, ay, az, bx, by, bz] = r.p.slice((i - 1) * 3, i * 3 + 3);
          const h = Math.atan2(by - ay, bx - ax);
          // 第 0 條是內側車道，在左邊
          const o = (r.l / 2 - lane - 0.5) * 3.6;
          const [px, py] = [ax + (bx - ax) * f - Math.sin(h) * o, ay + (by - ay) * f + Math.cos(h) * o];
          const d = Math.hypot(px - x, py - y);
          if (d > reach) continue;
          const id = `${k}_${lane}_${n}`;
          const car = this.pool.get(id) ?? { color: (rand * 7.13) % 1, moto: false, braking: false, side: null };
          Object.assign(car, { x: px, y: py, z: az + (bz - az) * f + LIFT, heading: h, speed, d });
          this.pool.set(id, car);
          out.push(car);
        }
      }
    }
    if (this.pool.size > 400) this.pool.clear();
    return out.sort((a, b) => a.d - b.d).slice(0, max);
  }

  // 開場先畫一次用到的材質
  sample(group) {
    const g = new THREE.PlaneGeometry(0.01, 0.01);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    for (const m of [this.steel, this.block]) { const s = new THREE.Mesh(g, m); Object.assign(s, { frustumCulled: false, castShadow: !this.small, receiveShadow: true }); s.position.y = -60; group.add(s); }
    for (const m of [this.columns, this.beams]) { m.count = 1; m.setMatrixAt(0, new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)); m.instanceMatrix.needsUpdate = true; }
    this.at = null;
    return () => { for (const m of [this.columns, this.beams]) m.count = 0; };
  }
}
