// 3D 世界：依車子位置載入和卸下分塊。每一幀只做一小段工作，開車時才不會卡頓。
import * as THREE from 'three';
import { canvasTexture, cut, Decals, Flat, flatMaterial, lengths, shift, Solid, to3 } from './geometry.js';
import { STATION_ID } from './journey.js';
import { addLandmarks } from './landmarks.js';
import { addSignals } from './signal-models.js';
import { City, pairs, tileKey, tileObstacles, tilesAround } from './tiles.js';

const LANE = 3;
const FLOOR = 3.3;
const Y = { ground: -0.12, area: -0.08, pavement: 0, asphalt: 0.03, paint: 0.05 };
const BUDGET_MS = 4;

export class World {
  // sight 是霧的盡頭，看不到的地方不用載入
  constructor(info, sight) {
    this.sight = sight;
    this.object = new THREE.Group();
    this.info = info;
    this.known = new Set(info.tiles);
    this.city = new City();
    this.tiles = new Map(); // key → { data, group, updateSignals, state }
    this.work = [];
    this.look = {
      green: flatMaterial(0x8fa873, 1), water: flatMaterial(0x6f9bb0, 2), pavement: flatMaterial(0xc3beb2, 3), asphalt: flatMaterial(0x4d5254, 4), white: flatMaterial(0xf2f2ec, 5), yellow: flatMaterial(0xe8b52c, 5),
      real: new THREE.MeshLambertMaterial({ map: windowTexture(), vertexColors: true }), plain: new THREE.MeshLambertMaterial({ map: floorTexture(), vertexColors: true }),
      text: Object.assign(flatMaterial(0xffffff, 6), { map: roadText(), transparent: true, depthWrite: false }),
      concrete: new THREE.MeshLambertMaterial({ color: 0xaeb0ab, side: THREE.DoubleSide }),
    };
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshLambertMaterial({ color: 0xb1ae9f }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.object.add(this.ground);
    addLandmarks(this.object, info);
  }

  // 依位置安排要載入和卸下的分塊
  follow(x, y) {
    this.ground.position.set(...to3(Math.round(x / 50) * 50, Math.round(y / 50) * 50, Y.ground));
    for (const key of tilesAround(x, y, this.sight, this.info.tile, this.known)) if (!this.tiles.has(key)) this.#load(key);
    const keep = new Set(tilesAround(x, y, this.sight + 300, this.info.tile, this.known));
    for (const key of this.tiles.keys()) if (!keep.has(key)) this.#drop(key);
  }

  async #load(key) {
    const entry = { data: null, group: null, state: 'loading', updateSignals: null };
    this.tiles.set(key, entry);
    try {
      const res = await fetch(`data/net/tiles/${key}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      this.offline = false;
      if (this.tiles.get(key) !== entry) return; // 載入途中已經開遠了
      entry.data = data;
      this.city.set(key, tileObstacles(data));
      entry.state = 'building';
      this.work.push({ key, entry, steps: this.#build(key, entry) });
    } catch (err) {
      this.offline = true;
      console.warn(`分塊 ${key} 載入失敗，稍後重試`, err);
      setTimeout(() => { if (this.tiles.get(key) === entry) this.tiles.delete(key); }, 2000);
    }
  }

  #drop(key) {
    const { group } = this.tiles.get(key);
    this.tiles.delete(key);
    this.city.remove(key);
    this.work = this.work.filter((w) => w.key !== key);
    if (!group) return;
    this.object.remove(group);
    group.traverse((m) => { if (m.isInstancedMesh) { m.material.dispose(); m.dispose(); } else m.geometry?.dispose(); });
  }

  // 每一幀呼叫：在時間預算內繼續建立分塊。all 為 true 時一次做完
  build(all = false) {
    const until = performance.now() + (all ? Infinity : BUDGET_MS);
    while (this.work.length && performance.now() < until) if (this.work[0].steps.next().done) this.work.shift();
  }

  // 車子附近的分塊都建好了沒有；還沒好就不能開進去
  ready(x, y, reach = 60) { return tilesAround(x, y, reach, this.info.tile, this.known).every((k) => this.city.parts.has(k)); }
  get settled() { return !this.work.length && [...this.tiles.values()].every((t) => t.state === 'done'); }
  updateSignals(t) { for (const e of this.tiles.values()) e.updateSignals?.(t); }

  * #build(key, entry) {
    const { data } = entry;
    const { look } = this;
    const group = entry.group = new THREE.Group();
    const [i, j] = key.split('_').map(Number);
    const origin = [(i + 0.5) * this.info.tile, (j + 0.5) * this.info.tile];
    const flat = (y, material) => new Flat(origin, y, material);
    const layers = { green: flat(Y.area, look.green), water: flat(Y.area + 0.02, look.water), pavement: flat(Y.pavement, look.pavement), asphalt: flat(Y.asphalt, look.asphalt), white: flat(Y.paint, look.white), yellow: flat(Y.paint, look.yellow), text: new Decals(origin, Y.paint + 0.005, look.text, 2) };
    for (const a of data.areas) (a.k ? layers.water : layers.green).polygon(pairs(a.p));
    yield;
    for (const [n, r] of data.roads.entries()) { this.#road(r, layers); if (n % 25 === 24) yield; }
    entry.updateSignals = addSignals(group, data.signals, origin, layers.white);
    // 機車待轉格
    for (const g of data.signals) {
      if (!g.box) continue;
      const u = [Math.cos(g.facing), Math.sin(g.facing)];
      const at = (s, d) => [g.box[0] + u[0] * s - u[1] * d, g.box[1] + u[1] * s + u[0] * d];
      layers.white.ribbon([at(-1.3, 1.35), at(1.3, 1.35)], 0.07);
      layers.white.ribbon([at(-1.3, -1.35), at(1.3, -1.35)], 0.07);
      for (const s of [-1.3, 1.3]) layers.white.ribbon([at(s, -1.42), at(s, 1.42)], 0.07);
      layers.text.add(g.box, u, 1.1, 1.1, 1);
    }
    yield;
    for (const l of Object.values(layers)) { const m = l.mesh(); if (m) group.add(m); yield; }

    const real = new Solid(origin, look.real);
    for (const [n, b] of data.buildings.entries()) {
      if (b.k === 'roof' || b.id === STATION_ID) continue;
      const { floors, height, color } = guessLook(b);
      real.prism(pairs(b.p), 0, height, color, { cell: 3.2, rows: floors });
      if (n % 20 === 19) yield;
    }
    let m = real.mesh();
    if (m) group.add(m);
    yield;
    const plain = new Solid(origin, look.plain);
    for (const [n, b] of data.filler.entries()) { plain.prism(pairs(b.p), 0, b.v * FLOOR, PALE[n % 3], { cell: 4, rows: b.v, roof: 0.9 }); if (n % 40 === 39) yield; }
    m = plain.mesh();
    if (m) group.add(m);
    yield;
    if (data.sides.length) group.add(bridgeSides(data, origin, look.concrete));
    this.object.add(group);
    entry.state = 'done';
  }

  #road(r, { pavement, asphalt, white, yellow, text }) {
    const points = pairs(r.p).map((p, k) => [...p, r.z?.[k] ?? 0]);
    const high = r.z !== undefined;
    const half = r.l * 1.5 + 0.5 + (high ? 1 : 0);
    asphalt.ribbon(points, half);
    asphalt.disc(points[0], half);
    asphalt.disc(points.at(-1), half);
    // 橋上沒有人行道；巷弄的路邊也留窄一點
    if (r.c && !high) { const w = half + (r.c === 2 ? 3 : 1.2); pavement.ribbon(points, w); pavement.disc(points[0], w); pavement.disc(points.at(-1), w); }
    if (!r.m) return;
    const cum = lengths(points);
    const edge = (r.l * LANE) / 2;
    // 雙向道路的分向線位置，正值偏左
    const divide = r.o ? null : r.f * LANE - edge;
    for (const [a, b] of r.m) {
      const stretch = cut(points, cum, a, b);
      if (r.l >= 3 || r.o) for (const side of [1, -1]) white.ribbon(shift(stretch, side * edge), 0.075);
      if (divide !== null) {
        if (r.l >= 3) for (const side of [1, -1]) yellow.ribbon(shift(stretch, divide + side * 0.12), 0.05);
        else dashes(yellow, stretch);
      }
      for (let i = 1; i < r.l; i++) {
        const at = i * LANE - edge;
        if (divide === null || Math.abs(at - divide) > 1) dashes(white, shift(stretch, at));
      }
      // 同向兩車道以上，內側車道寫「禁行機車」。依常見情況推定
      if (b - a < 45) continue;
      const along = lengths(stretch).at(-1);
      const write = (s, lane, back) => { const [p, q] = cut(stretch, lengths(stretch), s, s + 1); const d = [q[0] - p[0], q[1] - p[1]]; const n = Math.hypot(...d) || 1; const u = d.map((v) => v / n); text.add([p[0] - u[1] * lane, p[1] + u[0] * lane, p[2]], back ? u.map((v) => -v) : u, 0.95, 5, 0); };
      const own = r.o ? r.l : r.f;
      if (own >= 2) write(22, own * LANE - edge - 1.5, false);
      if (!r.o && r.l - r.f >= 2) write(along - 22, r.f * LANE - edge + 1.5, true);
    }
  }
}
export { tileKey };

// 台灣的車道虛線：線長 4 公尺，間隔 6 公尺
function dashes(flat, points) {
  const cum = lengths(points);
  for (let s = 1; s + 4 < cum.at(-1); s += 10) flat.ribbon(cut(points, cum, s, s + 4), 0.06);
}

// 橋的側面、護欄與橋墩。低處是實心引道，高處只有一公尺厚的橋面
function bridgeSides({ sides, piers }, origin, concrete) {
  const pos = [];
  const v = (p, h) => to3(p[0] - origin[0], p[1] - origin[1], h);
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const under = (h) => (h < 3.5 ? 0 : h - 1);
  const rail = (h) => h + Math.min(0.9, h);
  for (const [a, b] of sides) quad(v(a, under(a[2])), v(b, under(b[2])), v(b, rail(b[2])), v(a, rail(a[2])));
  for (const [x, y, z] of piers) {
    const c = [[0.6, 0.6], [-0.6, 0.6], [-0.6, -0.6], [0.6, -0.6]].map(([dx, dy]) => [x + dx, y + dy]);
    c.forEach((p, i) => { const q = c[(i + 1) % 4]; quad(v(p, 0), v(q, 0), v(q, z - 0.5), v(p, z - 0.5)); });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, concrete);
  m.position.set(...to3(...origin));
  m.castShadow = true;
  return m;
}

// ---------- 外觀 ----------
const PALE = [0xd5d9d9, 0xcdd2d3, 0xdcdedc].map((c) => new THREE.Color(c));
const PALETTE = [0xd9cfc0, 0xcfc8bd, 0xe3ded3, 0xc9b8a6, 0xbfc4c2, 0xd8c3b4, 0xb9aea0, 0xe6dcc6, 0xc7cdd0];
const FLOORS = { apartments: [6, 4], hotel: [9, 3], office: [5, 3], commercial: [4, 3], retail: [3, 3], hospital: [6, 2], school: [3, 2], temple: [2, 1], residential: [3, 2], terrace: [3, 2] };
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
function guessLook(b) {
  const h = hash(b.id);
  const [min, range] = FLOORS[b.k] ?? [2, 3];
  // 沒有高度資料時，用建物類型和編號推定樓層，每次載入結果都一樣
  const floors = b.v ?? (b.h ? Math.max(1, Math.round(b.h / FLOOR)) : min + (h % range));
  return { floors, height: b.h ?? floors * FLOOR + 0.4, color: new THREE.Color(PALETTE[(h >>> 8) % PALETTE.length]) };
}
// 左格是直寫的「禁行機車」，最先看到的字在最上面；右格是待轉格的機車圖示
const roadText = () => canvasTexture(256, 512, (g) => {
  g.clearRect(0, 0, 256, 512);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f0b92e';
  [...'禁行機車'].forEach((c, i) => { g.save(); g.translate(64, 64 + i * 128); g.scale(1.15, 1.1); g.font = '700 100px "Noto Sans TC", "Microsoft JhengHei", sans-serif'; g.fillText(c, 0, 4); g.restore(); });
  g.strokeStyle = g.fillStyle = '#f2f2ec';
  g.save(); g.translate(192, 256); g.scale(1, 4); g.lineWidth = 7;
  for (const x of [-34, 34]) { g.beginPath(); g.arc(x, 22, 15, 0, 7); g.stroke(); }
  g.beginPath(); g.moveTo(-34, 22); g.lineTo(-14, 0); g.lineTo(18, 0); g.lineTo(34, 22); g.moveTo(18, 0); g.lineTo(12, -24); g.lineTo(26, -28); g.stroke();
  g.fillRect(-32, -8, 30, 7);
  g.restore();
}, false);
const windowTexture = () => canvasTexture(128, 128, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 118, 128, 6); // 樓層線
  g.fillStyle = '#c8cccc'; g.fillRect(24, 28, 80, 62); // 窗框
  g.fillStyle = '#4f6470'; g.fillRect(29, 33, 33, 52); g.fillRect(66, 33, 33, 52);
  g.fillStyle = '#71899a'; g.fillRect(29, 33, 33, 16); g.fillRect(66, 33, 33, 16);
});
const floorTexture = () => canvasTexture(64, 64, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#d9dcdc'; g.fillRect(0, 58, 64, 4);
});
