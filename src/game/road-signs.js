// 路名牌、方向指示牌與速限標誌的外觀。全地圖共用一張貼圖和兩個網格，只擺車子附近的牌子，繪製次數固定。
import * as THREE from 'three';
import { to3 } from './geometry.js';
import { SignPlan } from './sign-plan.js';
import { finish } from './textures.js';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const GREEN = '#0b6a4c';
const SIZE = 2048;
// 貼圖分三區：方向牌 16 格、路名 48 格、建物名稱 48 格、速限 32 格（最後一格是標誌背面）
const ZONES = {
  board: { x: 0, y: 0, w: 512, h: 256, cols: 4, rows: 4 },
  name: { x: 0, y: 1024, w: 256, h: 64, cols: 8, rows: 6 },
  plaque: { x: 0, y: 1408, w: 256, h: 64, cols: 8, rows: 6 },
  limit: { x: 0, y: 1792, w: 128, h: 128, cols: 16, rows: 2 },
};
const BACK = 31;
const MAX = 260;

const paint = {
  name(g, text, w, h) {
    g.fillStyle = GREEN; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#eef3ee'; g.lineWidth = 2.5; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#f5f8f4'; g.font = `700 42px ${FONT}`;
    const k = Math.min(1, (w - 24) / g.measureText(text).width);
    g.save(); g.translate(w / 2, h / 2 + 3); g.scale(k, 1); g.fillText(text, 0, 0); g.restore();
  },
  board(g, text, w, h) {
    g.fillStyle = GREEN; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#eef3ee'; g.lineWidth = 5; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 14); g.stroke();
    const parts = text.split('|').map((t) => t.split(':'));
    const col = (w - 36) / parts.length;
    parts.forEach(([dir, name], i) => {
      const x = 18 + col * (i + 0.5);
      g.save(); g.translate(x, 66); g.rotate({ left: -Math.PI / 2, up: 0, right: Math.PI / 2 }[dir]);
      g.fillStyle = '#f5f8f4';
      g.beginPath(); g.moveTo(0, -36); g.lineTo(27, -4); g.lineTo(9, -4); g.lineTo(9, 36); g.lineTo(-9, 36); g.lineTo(-9, -4); g.lineTo(-27, -4); g.fill();
      g.restore();
      g.fillStyle = '#f5f8f4';
      // 路名和「幾段」分兩行寫，字才夠大
      const [, road, part = ''] = name.match(/^(.*?)([一二三四五六七八九十東西南北]+段)?$/);
      const line = (t, y, size) => { g.font = `700 ${size}px ${FONT}`; const k = Math.min(1, (col - 14) / g.measureText(t).width); g.save(); g.translate(x, y); g.scale(k, 1); g.fillText(t, 0, 0); g.restore(); };
      line(road, part ? 146 : 168, 52);
      if (part) line(part, 205, 42);
    });
    g.fillStyle = 'rgba(245,248,244,.55)';
    for (let i = 1; i < parts.length; i++) g.fillRect(18 + col * i - 1.5, 34, 3, h - 68);
  },
  // 建物的真實名稱：廟是紅底金字，其他是素面的字。不仿製任何商標
  plaque(g, text, w, h) {
    const [tone, name] = [text.slice(0, text.indexOf(':')), text.slice(text.indexOf(':') + 1)];
    const [paper, ink, edge] = { temple: ['#5f1512', '#f0c65a', '#d8a83c'], plain0: ['#f3f1ea', '#23394f', '#9aa5ab'], plain1: ['#1f4f6e', '#f6f8f8', '#e8eef0'], plain2: ['#f3f1ea', '#7a2018', '#b9a79a'], plain3: ['#245a45', '#f6f8f4', '#e4eee6'], police: ['#1d3c78', '#ffffff', '#d9b24a'], fire: ['#b0221c', '#ffffff', '#f2d27a'], post: ['#0e7448', '#ffffff', '#dfeee4'], hospital: ['#f7f9f9', '#14507a', '#c5322d'], hall: ['#5b3d28', '#f5e6c0', '#c9a050'], library: ['#3f5f58', '#f7f3e4', '#c9c2a4'], market: ['#d06a1e', '#ffffff', '#ffe2a8'], led: ['#140d0b', '#ff6a30', '#2c2320'] }[tone];
    g.fillStyle = paper; g.fillRect(0, 0, w, h);
    g.strokeStyle = edge; g.lineWidth = tone === 'temple' ? 5 : 2; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = ink;
    // 太長的名稱分成兩行
    const wide = (t) => [...t].reduce((s, c) => s + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0);
    const chars = [...name];
    const gap = name.search(/[ （(]/);
    const half = gap > 1 ? gap : Math.ceil(chars.length / 2);
    const lines = wide(name) > 9 ? [chars.slice(0, half).join(''), chars.slice(half).join('').trim()] : [name];
    lines.forEach((t, i) => { g.font = `700 ${lines.length > 1 ? 25 : 40}px ${FONT}`; const k = Math.min(1, (w - 22) / g.measureText(t).width); g.save(); g.translate(w / 2, lines.length > 1 ? 20 + i * 26 : h / 2 + 3); g.scale(k, 1); g.fillText(t, 0, 0); g.restore(); });
  },
  limit(g, text, w) {
    const disc = (r, color) => { g.fillStyle = color; g.beginPath(); g.arc(w / 2, w / 2, r, 0, 7); g.fill(); };
    g.clearRect(0, 0, w, w);
    if (text === 'back') { disc(60, '#8d9497'); return; }
    disc(61, '#f4f4f0'); disc(58, '#c8201c'); disc(44, '#f4f4f0');
    g.fillStyle = '#15191b'; g.font = `700 ${text.length > 2 ? 44 : 58}px ${FONT}`; g.fillText(text, w / 2, w / 2 + 5);
  },
};

export class RoadSigns {
  constructor(net, renderer, parent, props, { small = false } = {}) {
    Object.assign(this, { renderer, props, version: -1, plan: new SignPlan(net), k: small ? 0.5 : 1, reach: small ? 210 : 300, at: null, list: [], queue: [], tick: 0 });
    const size = SIZE * this.k;
    const blank = document.createElement('canvas');
    blank.width = blank.height = size;
    this.atlas = new THREE.CanvasTexture(blank);
    this.atlas.colorSpace = THREE.SRGBColorSpace;
    this.atlas.anisotropy = 8;
    this.slots = Object.fromEntries(Object.keys(ZONES).map((k) => [k, new Map()]));
    // 先畫在小畫布上，再只把那一格送到顯示卡，開車時才不會停頓
    this.pads = Object.fromEntries(Object.entries(ZONES).map(([k, z]) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [z.w * this.k, z.h * this.k];
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      const g = c.getContext('2d');
      g.scale(this.k, this.k); g.textAlign = 'center'; g.textBaseline = 'middle';
      return [k, { g, t }];
    }));

    const geometry = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX * 4 * n), n).setUsage(THREE.DynamicDrawUsage));
    geometry.setIndex(Array.from({ length: MAX }, (_, i) => [0, 1, 2, 0, 2, 3].map((v) => v + i * 4)).flat());
    geometry.setDrawRange(0, 0);
    // 牌面會反光：車燈照到、夜裡也看得清楚
    this.face = finish.add(new THREE.MeshStandardMaterial({ map: this.atlas, emissiveMap: this.atlas, emissive: 0xffffff, emissiveIntensity: 0.06, roughness: 0.5, metalness: 0, alphaTest: 0.5 }), 0.3);
    this.faces = new THREE.Mesh(geometry, this.face);
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), finish.add(new THREE.MeshStandardMaterial({ color: 0x8b9396, roughness: 0.5, metalness: 0.45 }), 0.6), MAX * 2);
    this.bars.count = 0;
    this.faces.frustumCulled = this.bars.frustumCulled = false;
    this.bars.castShadow = !small;
    this.faces.receiveShadow = this.bars.receiveShadow = true;
    parent.add(this.faces, this.bars);
    renderer.initTexture(this.atlas);
    this.#draw('limit', 'back', BACK);
  }

  #draw(kind, text, slot) {
    const z = ZONES[kind];
    const { g, t } = this.pads[kind];
    paint[kind](g, text, z.w, z.h);
    t.needsUpdate = true;
    const [x, y] = [z.x + (slot % z.cols) * z.w, z.y + Math.floor(slot / z.cols) * z.h];
    this.renderer.copyTextureToTexture(t, this.atlas, null, new THREE.Vector2(x * this.k, (SIZE - y - z.h) * this.k));
  }

  // 這個字在貼圖的哪一格；滿了就換掉最久沒用的
  #slot(kind, text) {
    const map = this.slots[kind];
    const had = map.get(text);
    if (had) { had.used = this.tick; return had; }
    const room = ZONES[kind].cols * ZONES[kind].rows - (kind === 'limit' ? 1 : 0);
    let n = map.size;
    if (n >= room) {
      let old = null;
      for (const [t, s] of map) if (s.used < this.tick && (!old || s.used < old[1].used)) old = [t, s];
      if (!old) return null; // 附近的牌子比格子還多，遠的先不顯示
      map.delete(old[0]);
      n = old[1].n;
    }
    const slot = { n, used: this.tick, ready: false };
    map.set(text, slot);
    this.queue.push({ kind, text, slot });
    return slot;
  }

  update(x, y, all = false) {
    if (!this.at || this.version !== this.props.version || Math.hypot(x - this.at[0], y - this.at[1]) > 30) {
      this.version = this.props.version;
      this.at = [x, y];
      this.tick++;
      this.queue = this.queue.filter((q) => { if (!q.slot.ready) this.slots[q.kind].delete(q.text); return false; });
      const seen = new Set();
      this.list = [...this.plan.around(x, y, this.reach), ...this.props.plaques(x, y, this.reach * 0.6)].filter((s) => { const k = `${s.kind}${Math.round(s.x / 3)}_${Math.round(s.y / 3)}_${Math.round((s.z ?? 0) / 2)}_${Math.round(s.facing)}`; if (seen.has(k)) return false; seen.add(k); return true; })
        .map((s) => ({ s, d: Math.hypot(s.x - x, s.y - y) })).sort((a, b) => a.d - b.d).slice(0, MAX / 2).map(({ s }) => ({ s, slot: this.#slot(s.kind, s.text) })).filter((q) => q.slot);
      this.#place();
    }
    // 每一幀最多寫一面新牌子
    while (this.queue.length) {
      const q = this.queue.shift();
      this.#draw(q.kind, q.text, q.slot.n);
      q.slot.ready = true;
      if (!this.queue.length || this.queue.length % 6 === 0) this.#place();
      if (!all) break;
    }
  }

  #place() {
    const { position, normal, uv } = this.faces.geometry.attributes;
    const pose = new THREE.Object3D();
    let f = 0;
    let b = 0;
    const face = (s, cx, cy, cz, wide, high, slot, kind, back = false) => {
      const u = [Math.cos(s.facing), Math.sin(s.facing)];
      const sign = back ? -1 : 1;
      const z = ZONES[kind];
      const [px, py] = [z.x + (slot % z.cols) * z.w, z.y + Math.floor(slot / z.cols) * z.h];
      const inset = 1;
      const [u0, u1, v0, v1] = [(px + inset) / SIZE, (px + z.w - inset) / SIZE, 1 - (py + z.h - inset) / SIZE, 1 - (py + inset) / SIZE];
      // 駕駛看過去，左邊是 facing 的左手邊
      const corners = [[1, -1, u0, v0], [-1, -1, u1, v0], [-1, 1, u1, v1], [1, 1, u0, v1]];
      corners.forEach(([side, up, tu, tv], i) => {
        const d = (side * sign * wide) / 2;
        const k = f * 4 + i;
        position.setXYZ(k, ...to3(cx - u[1] * d, cy + u[0] * d, cz + (up * high) / 2));
        normal.setXYZ(k, ...to3(-u[0] * sign, -u[1] * sign, 0));
        uv.setXY(k, tu, tv);
      });
      f++;
    };
    const bar = (s, cx, cy, cz, deep, wide, high) => {
      pose.position.set(...to3(cx, cy, cz));
      pose.rotation.set(0, s.facing, 0);
      pose.scale.set(deep, high, wide);
      pose.updateMatrix();
      this.bars.setMatrixAt(b++, pose.matrix);
    };
    for (const { s, slot } of this.list) {
      if (!slot.ready) continue;
      const u = [Math.cos(s.facing), Math.sin(s.facing)];
      const at = (ahead, left) => [s.x + u[0] * ahead - u[1] * left, s.y + u[1] * ahead + u[0] * left];
      if (s.kind === 'name' || s.kind === 'plaque') {
        const high = s.wide / 4;
        bar(s, ...at(0, 0), s.z, 0.04, s.wide, high);
        face(s, ...at(-0.03, 0), s.z, s.wide, high, slot.n, s.kind);
      } else if (s.kind === 'board') {
        // 立柱在路邊，橫臂把牌子伸到最外側車道上方
        const left = 0.95 + 1.95;
        bar(s, ...at(0, 0), 3.45, 0.18, 0.18, 6.9);
        bar(s, ...at(0, left / 2 + 0.6), 6.6, 0.1, left + 1.2, 0.1);
        bar(s, ...at(0, left / 2 + 0.6), 5.5, 0.1, left + 1.2, 0.1);
        bar(s, ...at(-0.08, left), 6.05, 0.05, 4.1, 2.05);
        face(s, ...at(-0.115, left), 6.05, 4.1, 2.05, slot.n, 'board');
      } else {
        bar(s, ...at(0, 0), 1.45, 0.07, 0.07, 2.9);
        face(s, ...at(-0.05, 0), 2.55, 0.7, 0.7, slot.n, 'limit');
        face(s, ...at(0.045, 0), 2.55, 0.7, 0.7, BACK, 'limit', true);
      }
      if (f > MAX - 3) break;
    }
    for (const a of [position, normal, uv]) a.needsUpdate = true;
    this.faces.geometry.setDrawRange(0, f * 6);
    this.bars.count = b;
    this.bars.instanceMatrix.needsUpdate = true;
  }
}
