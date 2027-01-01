// 車子附近的田：稻子、菜、鳳梨和果園的草做成一叢一叢立體的，遠處仍用 land.js 疊層的畫法。
// 一塊田的大小、長勢、有沒有收割，和 land.js 用同一段算式，兩種畫法才對得上。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { at, fuse } from './shapes.js';
import { seeded } from './textures.js';

export const LOT = [96, 27]; // 一塊田的長寬（公尺），照農地重劃區常見的大小
// 一塊一塊的田：中間是田埂，田頭是水圳。w 是全地圖的座標，隔壁分塊才接得起來。
// 每塊田的長勢、顏色都不同；有的剛插秧灌著水，有的收割了
export const DICE = 'float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }';
export const LOTS = `
      const vec2 LOT = vec2(${LOT[0].toFixed(1)}, ${LOT[1].toFixed(1)});
      w.y += dice(vec2(floor(w.x / LOT.x), 3.0)) * LOT.y;
      vec2 lot = floor(w / LOT), at_ = w - lot * LOT;
      vec2 side = min(at_, LOT - at_);
      float a_ = dice(lot + floor(run * 64.0 + 0.5) * 0.11), b_ = fract(a_ * 57.3), c_ = fract(a_ * 131.7);`;

// 種類：第幾格圖、行距、株距、寬、高、顏色
export const KINDS = {
  rice: { cell: 0, row: 0.68, gap: 0.8, wide: 1.0, tall: 0.56, color: 0x7f9a46 },
  ripe: { cell: 1, row: 0.68, gap: 0.8, wide: 1.0, tall: 0.68, color: 0xc2a856 },
  veg: { cell: 2, row: 1.1, gap: 0.55, wide: 0.66, tall: 0.36, color: 0x668a4c },
  pine: { cell: 3, row: 1.25, gap: 0.62, wide: 1.0, tall: 0.78, color: 0x8aa588 },
  fruit: { cell: 4, row: 1.0, gap: 0.9, wide: 0.9, tall: 0.36, color: 0x86a054, some: 0.6 },
  bare: { cell: 4, row: 1.1, gap: 1.0, wide: 1.0, tall: 0.46, color: 0x98994f, some: 0.5 },
  scrub: { cell: 4, row: 1.3, gap: 1.2, wide: 1.2, tall: 0.5, color: 0x8a8f52, some: 0.55 },
};
const CELLS = 5;

const sheet = () => canvasTexture(CELLS * 128, 128, (g) => {
  const random = seeded(47);
  // 透明的地方也填上葉子的顏色，遠處縮小時邊緣才不會變黑
  g.fillStyle = 'rgba(200,206,186,.02)'; g.fillRect(0, 0, CELLS * 128, 128);
  const blade = (x, top, lean, w, tone) => { g.fillStyle = `hsl(72 8% ${tone}%)`; g.beginPath(); g.moveTo(x - w, 130); g.quadraticCurveTo(x - w * 0.5 + lean * 0.25, 78, x + lean, top); g.quadraticCurveTo(x + w + lean * 0.35, 80, x + w, 130); g.fill(); };
  const inCell = (c, draw) => { g.save(); g.beginPath(); g.rect(c * 128 + 2, 0, 124, 128); g.clip(); g.translate(c * 128, 0); draw(); g.restore(); };
  // 稻子：又細又密，成熟的上面垂著稻穗
  for (const c of [0, 1]) inCell(c, () => {
    for (let i = 0; i < 58; i++) { const x = 8 + random() * 112; blade(x, 6 + random() * 50, (random() - 0.5) * 34, 1.9, 58 + random() * 40); }
    if (c) for (let i = 0; i < 24; i++) { const [x, y] = [10 + random() * 108, 8 + random() * 34]; const s = random() < 0.5 ? -1 : 1; for (let k = 0; k < 9; k++) { const t = k / 8; g.fillStyle = `hsl(44 30% ${78 + random() * 20}%)`; g.beginPath(); g.ellipse(x + s * t * 13, y + t * t * 20, 2.5, 3.2, 0, 0, 7); g.fill(); } }
  });
  // 菜：寬葉子往外張開
  inCell(2, () => { for (let i = 0; i < 15; i++) { const k = (i - 7) / 7; const [x, y] = [64 + k * 44, 30 + k * k * 46 + random() * 14]; g.fillStyle = `hsl(80 10% ${56 + random() * 38}%)`; g.beginPath(); g.moveTo(64 + k * 8, 130); g.quadraticCurveTo(x - 22, y + 26, x, y); g.quadraticCurveTo(x + 22, y + 26, 64 + k * 8 + 4, 130); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(66 + k * 8, 128); g.quadraticCurveTo(x, y + 40, x, y + 6); g.stroke(); } });
  // 鳳梨：又硬又尖的長葉，中間一顆果實
  inCell(3, () => { for (let i = 0; i < 26; i++) { const k = (i - 12.5) / 12.5; blade(64 + k * 12, 16 + k * k * 58 + random() * 16, k * 56, 4.2, 54 + random() * 38); } });
  // 雜草
  inCell(4, () => { for (let i = 0; i < 40; i++) { const x = 20 + random() * 88; blade(x, 22 + random() * 64 + Math.abs(x - 64) * 0.5, (x - 64) * 0.35 + (random() - 0.5) * 34, 2.1, 50 + random() * 46); } });
}, false);

const clump = () => fuse([0, 1, 2].map((i) => { const g = at(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), 0, 0, 0, { ry: (i / 3) * Math.PI + 0.2 }); g.attributes.normal.array.forEach((_, k, n) => { n[k] = k % 3 === 1 ? 1 : 0; }); return [g, 0xffffff]; }), { uv: true });

const spin = ([x, y], p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const chance = (i, j) => { const v = Math.sin((i % 4093) * 12.9898 + (j % 4099) * 78.233) * 43758.5453; return v - Math.floor(v); };

// 附近的每一株：對齊全地圖的格線，車子移動時位置不會跳。busy(x, y) 是馬路和房子
export function plantsNear(fields, x, y, reach, cap) {
  const out = [];
  for (const f of fields) {
    const k = KINDS[f.t];
    const [dx, dy] = [Math.max(f.box[0] - x, 0, x - f.box[1]), Math.max(f.box[2] - y, 0, y - f.box[3])];
    if (!k || dx * dx + dy * dy > reach * reach) continue;
    const [u, v] = f.u;
    const [s, t] = [x * u + y * v, -x * v + y * u];
    for (let i = Math.ceil((s - reach) / k.gap); i * k.gap < s + reach; i++) for (let j = Math.ceil((t - reach) / k.row); j * k.row < t + reach; j++) {
      const luck = chance(i, j);
      if (k.some && luck > k.some) continue;
      const loose = k.some ? 0.9 : 0.22;
      const [a, b] = [i * k.gap + (((luck * 91.7) % 1) - 0.5) * k.gap * loose, j * k.row + (((luck * 37.3) % 1) - 0.5) * k.row * loose];
      const d = (a - s) ** 2 + (b - t) ** 2;
      if (d > reach * reach) continue;
      const q = [a * u - b * v, a * v + b * u];
      if (q[0] < f.box[0] || q[0] > f.box[1] || q[1] < f.box[2] || q[1] > f.box[3] || !spin(q, f.p) || f.busy(...q, f.over)) continue;
      out.push([d, q[0], q[1], luck, f, k]);
    }
  }
  if (out.length > cap) { out.sort((a, b) => a[0] - b[0]); out.length = cap; }
  return out;
}

export class Crops {
  constructor(parent, { small = false, clock } = {}) {
    this.reach = this.full = small ? 24 : 40;
    this.cap = small ? 3000 : 9000;
    this.fields = new Map();
    const shape = clump();
    const g = new THREE.InstancedBufferGeometry();
    for (const name of ['position', 'normal', 'uv']) g.setAttribute(name, shape.attributes[name]);
    for (const [name, n] of [['plot', 4], ['home', 4], ['look', 3], ['tone', 3]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(this.cap * n), n).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    this.edge = { value: this.reach };
    this.base = { value: new THREE.Vector2() };
    this.eye = { value: new THREE.Vector2() };
    const m = new THREE.MeshLambertMaterial({ map: sheet(), alphaTest: 0.4, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { edge: this.edge, base: this.base, eye: this.eye, sway: clock });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 plot; attribute vec4 home; attribute vec3 look; attribute vec3 tone;
        uniform float edge, sway; uniform vec2 base, eye; varying vec3 vTone;
        ${DICE}`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.96 + 0.02 + home.z) / ${CELLS.toFixed(1)}, uv.y);`)
        .replace('#include <begin_vertex>', `
        vec2 run = plot.zw, local = plot.xy - home.xy, whole = base + home.xy;
        vec2 over = vec2(-run.y, run.x);
        vec2 w = vec2(dot(local, run), dot(local, over)) + vec2(dot(whole, run), dot(whole, over));
        ${LOTS}
        float grow = 1.0; vec3 hue = vec3(1.0);
        if (home.z < 3.5) {
          bool paddy = home.z < 1.5, garden = home.z > 1.5 && home.z < 2.5;
          grow = mix(paddy ? 0.55 : 0.62, 1.0, b_);
          if (paddy) { hue = mix(vec3(0.84, 1.1, 0.7), vec3(1.26, 1.1, 0.8), c_); if (a_ < 0.1) { grow = 0.3; if (home.z > 0.5) hue *= vec3(0.42, 0.86, 0.7); } else if (a_ > 0.9) grow = 0.0; }
          else if (garden) { hue = mix(vec3(0.72, 1.0, 0.86), vec3(1.35, 1.16, 0.66), c_); if (a_ > 0.82) grow = 0.0; }
          if (side.y < 0.62 || side.x < 1.6) grow = 0.0;
        }
        float away = distance(plot.xy + base, eye);
        float size = smoothstep(0.02, 0.2, grow) * (1.0 - smoothstep(edge * 0.78, edge, away));
        float turn = home.w * 6.28;
        vec2 flat_ = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xz * look.x * mix(0.34, 1.0, smoothstep(0.28, 0.75, grow));
        vec3 transformed = vec3(plot.x + flat_.x * size, -0.03 + position.y * look.y * max(grow, 0.46) * size * (0.82 + home.w * 0.34), plot.y + flat_.y * size);
        transformed.xz += position.y * position.y * 0.05 * vec2(sin(sway * 1.3 + plot.x * 0.35 + plot.y * 0.2), cos(sway * 1.1 + plot.y * 0.3)) * look.y;
        vTone = tone * hue * (home.z > 3.5 ? 0.62 + position.y * 0.62 : 0.34 + position.y * 0.86) * (0.86 + fract(home.w * 7.3) * 0.26);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTone;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); // 背面也照一樣的光
    };
    this.mesh = new THREE.Mesh(g, m);
    Object.assign(this.mesh, { frustumCulled: false, receiveShadow: true });
    parent.add(this.mesh);
  }

  // list 是 {t, p, u}；busy 是這個分塊的馬路和房子；home 是分塊中心
  set(key, list, busy, home) {
    const fields = list.filter((a) => KINDS[a.t]).map((a) => ({ ...a, busy, home, box: [0, 1].flatMap((c) => [Math.min(...a.p.map((q) => q[c])), Math.max(...a.p.map((q) => q[c]))]) }));
    if (fields.length) { this.fields.set(key, fields); this.at = null; }
  }
  drop(key) { if (this.fields.delete(key)) this.at = null; }
  setThrift(n) { this.reach = this.full * [1, 0.8, 0.6][n]; this.at = null; }

  update(x, y) {
    this.eye.value.set(x, -y);
    if (this.at && Math.hypot(x - this.at[0], y - this.at[1]) < 3) return;
    this.at = [x, y];
    const list = this.fields.size ? plantsNear([...this.fields.values()].flat(), x, y, this.reach + 3, this.cap) : [];
    const [bx, bz] = [Math.round(x), -Math.round(y)];
    this.edge.value = list.length === this.cap ? Math.sqrt(list.at(-1)[0]) - 3 : this.reach;
    this.base.value.set(bx, bz);
    this.mesh.position.set(bx, 0, bz);
    const g = this.mesh.geometry;
    const [plot, home, look, tone] = ['plot', 'home', 'look', 'tone'].map((n) => g.attributes[n]);
    const c = new THREE.Color();
    list.forEach(([, px, py, luck, f, k], i) => {
      plot.setXYZW(i, px - bx, -py - bz, f.u[0], -f.u[1]);
      home.setXYZW(i, f.home[0] - bx, -f.home[1] - bz, k.cell, luck);
      look.setXYZ(i, k.wide, k.tall, 0);
      c.set(k.color); tone.setXYZ(i, c.r, c.g, c.b);
    });
    for (const a of [plot, home, look, tone]) { a.clearUpdateRanges(); a.addUpdateRange(0, list.length * a.itemSize); a.needsUpdate = true; }
    g.instanceCount = list.length;
    this.mesh.visible = list.length > 0;
  }
}
