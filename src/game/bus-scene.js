// 公車站牌、候車亭，以及公車上的路線顯示幕。只擺車子附近的，共用一張貼圖。
import * as THREE from 'three';
import { Obstacles } from './collision.js';
import { BOARDS } from './bus-shape.js';
import { to3 } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { finish } from './textures.js';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const [COLS, ROWS, CW, CH] = [8, 4, 128, 256];
const PLATE = { w: 0.64, h: 1.28, z: 2.1 };
const LINE = { 紅: '#c5302c', 綠: '#2c8a4b', 藍: '#2a62ae', 黃: '#d9a416', 棕: '#7d5334', 橘: '#dd7420' };
export const lineColor = (ref) => LINE[ref[0]] ?? '#3b6f9c';

function paintPlate(g, stop, routes) {
  g.fillStyle = '#f5f5f0'; g.fillRect(0, 0, CW, CH);
  g.fillStyle = '#1c5f9f'; g.fillRect(0, 0, CW, 40);
  // 公車圖示
  g.fillStyle = '#f5f8fa'; g.beginPath(); g.roundRect(10, 8, 28, 22, 4); g.fill(); g.fillRect(14, 28, 5, 5); g.fillRect(29, 28, 5, 5);
  g.fillStyle = '#1c5f9f'; g.fillRect(13, 12, 22, 8);
  g.fillStyle = '#f5f8fa'; g.font = `700 23px ${FONT}`; g.fillText('公車站', 82, 21);
  // 站名直寫，太長就分成兩行或三行
  const chars = [...stop.n.replace(/[（(]/g, '︵').replace(/[)）]/g, '︶').replace(/\s/g, '')].slice(0, 24);
  // 括號裡的字另起一行
  const mark = chars.indexOf('︵');
  const parts = mark > 1 ? [chars.slice(0, mark), chars.slice(mark)] : [chars];
  const rows = chars.length <= 12 ? 6 : 8;
  const columns = parts.flatMap((p) => { const n = Math.ceil(p.length / rows); const k = Math.ceil(p.length / n); return Array.from({ length: n }, (_, i) => p.slice(i * k, (i + 1) * k)); });
  const cols = columns.length;
  const per = Math.max(...columns.map((c) => c.length));
  const list = [...new Set(stop.r.map((i) => routes[i][0]))].sort((a, b) => a.localeCompare(b, 'zh-TW', { numeric: true }));
  const bottom = list.length ? 196 : 250;
  const step = Math.min(31, (bottom - 46) / per);
  const size = Math.min(step * 0.96, cols > 2 ? 27 : 30);
  g.fillStyle = '#1b2226';
  g.font = `700 ${size}px ${FONT}`;
  columns.forEach((list, k) => list.forEach((c, i) => g.fillText(c, CW / 2 + ((cols - 1) / 2 - k) * (size + 5), 48 + step * (i + 0.5))));
  // 經過的路線
  list.slice(0, 6).forEach((ref, i) => {
    const [x, y] = [5 + (i % 3) * 40, 201 + Math.floor(i / 3) * 26];
    g.fillStyle = lineColor(ref); g.beginPath(); g.roundRect(x, y, 38, 23, 4); g.fill();
    g.fillStyle = '#fff'; g.font = `700 17px ${FONT}`;
    const k = Math.min(1, 34 / g.measureText(ref).width);
    g.save(); g.translate(x + 19, y + 12.5); g.scale(k, 1); g.fillText(i === 5 && list.length > 6 ? '…' : ref, 0, 0); g.restore();
  });
}

export class BusScene {
  constructor(parent, renderer, stops, city, { small = false, buses = 2 } = {}) {
    Object.assign(this, { renderer, stops, city, k: small ? 0.5 : 1, reach: small ? 110 : 170, at: null, list: [], slots: new Map(), queue: [], tick: 0 });
    const canvas = (w, h) => { const c = document.createElement('canvas'); [c.width, c.height] = [w, h]; return c; };
    const texture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const pen = (c, k) => { const g = c.getContext('2d'); g.scale(k, k); g.textAlign = 'center'; g.textBaseline = 'middle'; return g; };
    this.atlas = texture(canvas(COLS * CW * this.k, ROWS * CH * this.k));
    this.atlas.anisotropy = 8;
    const pad = canvas(CW * this.k, CH * this.k);
    this.pad = { t: texture(pad), g: pen(pad, this.k) };
    Object.assign(this.pad.t, { generateMipmaps: false, minFilter: THREE.LinearFilter });
    const sheet = (n, material) => {
      const g = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 4 * size), size).setUsage(THREE.DynamicDrawUsage));
      g.setIndex(Array.from({ length: n }, (_, i) => [0, 1, 2, 0, 2, 3].map((v) => v + i * 4)).flat());
      g.setDrawRange(0, 0);
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false;
      parent.add(m);
      return m;
    };
    this.plates = sheet(COLS * ROWS * 2, finish.add(new THREE.MeshStandardMaterial({ map: this.atlas, emissiveMap: this.atlas, emissive: 0xffffff, emissiveIntensity: 0.07, roughness: 0.5 }), 0.3));
    this.plates.receiveShadow = true;
    const inst = (geometry, material, count, shadow = true) => { const m = new THREE.InstancedMesh(geometry, material, count); Object.assign(m, { count: 0, frustumCulled: false, castShadow: shadow && !small, receiveShadow: true }); parent.add(m); return m; };
    const solid = finish.trim();
    this.posts = inst(fuse([[rod([0, 0, 0], [0, 2.8, 0], 0.035, 8), 0x8d9598], [at(new THREE.BoxGeometry(0.085, PLATE.h + 0.06, PLATE.w + 0.06), 0, PLATE.z, 0), 0x1c5f9f], [at(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 14), 0, 0.04, 0), 0x777d80]]), solid, COLS * ROWS);
    // 候車亭：後面和側面玻璃、平屋頂、長椅
    const frame = [[at(roundBox(4, 0.12, 1.6, 0.04, 1), 0, 2.48, 0), 0x3f5560], [at(roundBox(2.5, 0.06, 0.4, 0.02, 1), -0.3, 0.45, 0.38), 0x9a7448]];
    for (const x of [-1.9, 1.9]) for (const z of [0.68, -0.55]) frame.push([rod([x, 0, z], [x, 2.45, z], 0.04, 8), 0x6f7c82]);
    for (const x of [-1.2, 0.6]) frame.push([at(new THREE.BoxGeometry(0.06, 0.44, 0.34), x, 0.22, 0.38), 0x6f7c82]);
    this.shelters = inst(fuse(frame), solid, 8);
    this.panes = inst(fuse([[at(new THREE.BoxGeometry(3.7, 1.75, 0.02), 0, 1.35, 0.7), 0xffffff], [at(new THREE.BoxGeometry(0.02, 1.75, 1.1), -1.9, 1.35, 0.08), 0xffffff]]), finish.window({ opacity: 0.2 }), 8, false);
    // 公車的路線顯示幕
    this.rows = buses;
    const led = canvas(512, 64 * buses);
    this.led = { t: texture(led), g: pen(led, 1), text: [] };
    this.boards = sheet(buses * BOARDS.length, new THREE.MeshBasicMaterial({ map: this.led.t, toneMapped: false }));
  }

  update(x, y, buses, all = false) {
    if (!this.at || Math.hypot(x - this.at[0], y - this.at[1]) > 15) {
      this.at = [x, y];
      this.tick++;
      const d = (s) => Math.hypot(s.x - x, s.y - y);
      this.list = this.stops.around(x, y, this.reach).sort((a, b) => d(a) - d(b)).slice(0, COLS * ROWS - 2);
      for (const s of this.list) { const slot = this.slots.get(s); if (slot) slot.used = this.tick; }
      for (const s of this.list) if (!this.slots.has(s)) this.#claim(s);
      this.#place();
      this.#shelters();
    }
    while (this.queue.length) {
      const s = this.queue.pop();
      const slot = this.slots.get(s);
      if (!slot || slot.ready) continue;
      paintPlate(this.pad.g, s, this.stops.routes);
      this.pad.t.needsUpdate = true;
      this.renderer.copyTextureToTexture(this.pad.t, this.atlas, null, new THREE.Vector2((slot.n % COLS) * CW * this.k, (ROWS - 1 - Math.floor(slot.n / COLS)) * CH * this.k));
      slot.ready = true;
      this.#place();
      if (!all) break; // 每一幀最多寫一面
    }
    this.#boards(buses);
  }

  #claim(stop) {
    let n = this.slots.size;
    if (n >= COLS * ROWS) {
      let old = null;
      for (const o of this.slots) if (o[1].used < this.tick && (!old || o[1].used < old[1].used)) old = o;
      if (!old) return;
      this.slots.delete(old[0]);
      n = old[1].n;
    }
    this.slots.set(stop, { n, used: this.tick, ready: false });
    this.queue.unshift(stop);
  }

  // 一面直立的牌子：中心、面向、寬高和貼圖範圍
  #face(mesh, i, [cx, cy, cz], facing, w, h, [u0, v0, u1, v1]) {
    const { position, normal, uv } = mesh.geometry.attributes;
    const [nx, ny] = [Math.cos(facing), Math.sin(facing)];
    // 從正面看，左手邊是 facing 轉負 90 度
    [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]].forEach(([s, t, a, b], k) => {
      position.setXYZ(i * 4 + k, ...to3(cx - ny * s * (w / 2), cy + nx * s * (w / 2), cz + (t * h) / 2));
      normal.setXYZ(i * 4 + k, ...to3(nx, ny, 0));
      uv.setXY(i * 4 + k, a, b);
    });
  }
  #flush(mesh, n) { for (const a of Object.values(mesh.geometry.attributes)) a.needsUpdate = true; mesh.geometry.setDrawRange(0, n * 6); }

  #place() {
    const pose = new THREE.Object3D();
    let [f, n] = [0, 0];
    for (const s of this.list) {
      const slot = this.slots.get(s);
      if (!slot?.ready) continue;
      const [c, r] = [slot.n % COLS, Math.floor(slot.n / COLS)];
      const uv = [c / COLS + 0.002, 1 - (r + 1) / ROWS + 0.002, (c + 1) / COLS - 0.002, 1 - r / ROWS - 0.002];
      for (const k of [1, -1]) this.#face(this.plates, f++, [s.x - Math.cos(s.a) * 0.048 * k, s.y - Math.sin(s.a) * 0.048 * k, PLATE.z], s.a + (k > 0 ? Math.PI : 0), PLATE.w, PLATE.h, uv);
      pose.position.set(...to3(s.x, s.y, 0)); pose.rotation.set(0, s.a, 0); pose.updateMatrix();
      this.posts.setMatrixAt(n++, pose.matrix);
    }
    this.#flush(this.plates, f);
    this.posts.count = n;
    this.posts.instanceMatrix.needsUpdate = true;
  }

  #shelters() {
    const pose = new THREE.Object3D();
    const walls = new Obstacles();
    const list = this.list.filter((s) => s.s).slice(0, 8);
    list.forEach((s, i) => {
      const [c, n] = [Math.cos(s.a), Math.sin(s.a)];
      const [x, y] = [s.x - c * 2.9 + n * 0.95, s.y - n * 2.9 - c * 0.95];
      pose.position.set(...to3(x, y, 0)); pose.rotation.set(0, s.a, 0); pose.updateMatrix();
      this.shelters.setMatrixAt(i, pose.matrix);
      this.panes.setMatrixAt(i, pose.matrix);
      walls.add([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [x + c * u * 1.95 - n * v * 0.7, y + n * u * 1.95 + c * v * 0.7]), { kind: 'pole' });
    });
    for (const m of [this.shelters, this.panes]) { m.count = list.length; m.instanceMatrix.needsUpdate = true; }
    this.city.set('bus', walls);
  }

  #boards(buses) {
    let f = 0;
    let fresh = false;
    buses.slice(0, this.rows).forEach((b, i) => {
      const text = b.route.join(' ');
      if (this.led.text[i] !== text) {
        this.led.text[i] = text;
        fresh = true;
        const { g } = this.led;
        g.fillStyle = '#080706'; g.fillRect(0, i * 64, 512, 64);
        g.fillStyle = '#ffa62b'; g.font = `700 46px ${FONT}`;
        const line = `${b.route[0]}　${b.route[1]}`;
        const k = Math.min(1, 490 / g.measureText(line).width);
        g.save(); g.translate(256, i * 64 + 34); g.scale(k, 1); g.fillText(line, 0, 0); g.restore();
      }
      const [c, s] = [Math.cos(b.heading), Math.sin(b.heading)];
      const v = [1 - (i + 1) / this.rows, 1 - i / this.rows];
      for (const [x, h, z, w, high, turn] of BOARDS) this.#face(this.boards, f++, [b.x + c * x + s * z, b.y + s * x - c * z, (b.z ?? 0) + h], b.heading + turn, w, high, [0, v[0], 1, v[1]]);
    });
    if (fresh) this.led.t.needsUpdate = true;
    if (f || this.boards.geometry.drawRange.count) this.#flush(this.boards, f);
  }
}
